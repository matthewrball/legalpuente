#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["oi-kit==0.1.0a16", "aiohttp>=3.10,<4"]
# ///
"""
oi-kit gateway: the staff portal reaches the local model through the Open Intelligence Kit (oi-kit, the agent
runtime components behind goose). Ask, the case-file draft and every other model call in the portal speak the
OpenAI chat API to this gateway on 127.0.0.1; the gateway turns each request into oi-kit provider messages and
streams the answer from an oi-kit declarative provider for the model server on this computer
(providers/local.json: oMLX by default).

Privacy, as for the brain: binds 127.0.0.1 only, answers only the portal's origins through a loopback Host,
stores nothing and logs no request (no access log, and no oi-kit request logger is installed). Case passages
pass through memory only. The model server's key comes with each request from the portal, unless
LP_LOCAL_MODEL_KEY is set here.

Run: `pnpm oi-kit` (or `uv run services/oi-kit-gateway/gateway.py`). Port: OI_KIT_PORT (8300). Other provider
definition: OI_KIT_PROVIDER=/path/to/definition.json. More portal origins: OI_KIT_ORIGINS (comma-separated).
"""

import json
import os
import sys
import time
import uuid
from importlib.metadata import version
from pathlib import Path

from aiohttp import web
from oi_kit import (
    MessageContent,
    MessageRole,
    OiKitError,
    ProviderMessage,
    ProviderModelConfig,
    StreamChunk,
    declarative_provider_from_json,
)

HERE = Path(__file__).resolve().parent
PORT = int(os.environ.get("OI_KIT_PORT", "8300"))
DEFINITION = json.loads(Path(os.environ.get("OI_KIT_PROVIDER", HERE / "providers" / "local.json")).read_text())
ORIGINS = {
    "https://legalpuente-admin.pages.dev",
    "http://localhost:5174",
    "http://localhost:8789",
    *(o.strip().rstrip("/") for o in os.environ.get("OI_KIT_ORIGINS", "").split(",") if o.strip()),
}
LOOPBACK_HOSTS = {"127.0.0.1", "localhost", "[::1]"}
# Answers from a local reasoning model can take minutes.
TIMEOUT_MS = 10 * 60 * 1000
RUNTIME = f"oi-kit/{version('oi-kit')}"

# The provider needs a key to start; each request brings the portal's, which replaces it.
os.environ.setdefault(DEFINITION["api_key_env"], "")
provider = declarative_provider_from_json(json.dumps(DEFINITION))

# oi-kit errors as HTTP statuses the portal already explains (unreachable, wrong key, unknown model…).
STATUS = {
    "Authentication": 401,
    "AUTHENTICATION": 401,
    "RateLimited": 429,
    "RATE_LIMITED": 429,
    "ContextLengthExceeded": 400,
    "CONTEXT_LENGTH_EXCEEDED": 400,
    "OutputTokenLimitExceeded": 400,
    "OUTPUT_TOKEN_LIMIT_EXCEEDED": 400,
    "Timeout": 504,
    "TIMEOUT": 504,
    "ProviderUnavailable": 502,
    "PROVIDER_UNAVAILABLE": 502,
}


def cors(request: web.Request) -> dict[str, str]:
    headers = {"Cache-Control": "no-store", "X-Model-Runtime": RUNTIME}
    origin = request.headers.get("Origin")
    if origin:
        headers.update(
            {"Access-Control-Allow-Origin": origin, "Access-Control-Expose-Headers": "X-Model-Runtime", "Vary": "Origin"}
        )
    return headers


def error(request: web.Request, status: int, message: str) -> web.Response:
    return web.json_response({"error": {"message": message}}, status=status, headers=cors(request))


def status_of(name: str, details: str) -> int:
    if "(404)" in details:
        return 404
    return STATUS.get(name, 502)


@web.middleware
async def guard(request: web.Request, handler):
    host = (request.host or "").removesuffix(f":{PORT}")
    if host not in LOOPBACK_HOSTS:
        return web.Response(status=403, text="Forbidden host")
    origin = request.headers.get("Origin")
    if origin and origin not in ORIGINS:
        return web.Response(status=403, text="Origin not allowed")
    if request.method == "OPTIONS":
        headers = {
            **cors(request),
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Authorization, Content-Type",
            "Access-Control-Max-Age": "600",
        }
        if request.headers.get("Access-Control-Request-Private-Network") == "true":
            headers["Access-Control-Allow-Private-Network"] = "true"
        return web.Response(status=204, headers=headers)
    return await handler(request)


async def preflight(_request: web.Request) -> web.Response:
    return web.Response(status=204)  # answered by `guard`


async def models(request: web.Request) -> web.Response:
    """GET /v1/models: the provider's models (asked of the server when LP_LOCAL_MODEL_KEY is set, else as declared)."""
    try:
        names = [m.name for m in await provider.list_models()]
    except OiKitError:
        names = [m["name"] for m in DEFINITION.get("models", [])]
    data = [{"id": name, "object": "model", "owned_by": DEFINITION["name"]} for name in names]
    return web.json_response({"object": "list", "data": data}, headers=cors(request))


def to_oi_kit(raw: list) -> tuple[str, list[ProviderMessage]]:
    """OpenAI chat messages → oi-kit's system prompt and provider messages."""
    system: list[str] = []
    messages: list[ProviderMessage] = []
    for message in raw:
        if not isinstance(message, dict):
            continue
        content = message.get("content")
        if isinstance(content, list):
            content = "".join(part.get("text", "") for part in content if isinstance(part, dict))
        if not isinstance(content, str):
            continue
        role = message.get("role")
        if role == "system":
            system.append(content)
        elif role in ("user", "assistant"):
            messages.append(
                ProviderMessage(
                    role=MessageRole.USER if role == "user" else MessageRole.ASSISTANT,
                    content=[MessageContent.TEXT(text=content)],
                )
            )
    return "\n\n".join(system), messages


async def chat(request: web.Request) -> web.StreamResponse:
    """POST /v1/chat/completions, streamed as server-sent events when `stream` is true."""
    try:
        body = await request.json()
    except ValueError:
        return error(request, 400, "body must be JSON")
    model = body.get("model")
    system, messages = to_oi_kit(body.get("messages") or [])
    if not isinstance(model, str) or not model or not messages:
        return error(request, 400, "model and at least one user message are required")
    auth = request.headers.get("Authorization")
    config = ProviderModelConfig(
        model_name=model,
        temperature=body.get("temperature"),
        max_tokens=body.get("max_tokens"),
        timeout_ms=TIMEOUT_MS,
        request_headers={"Authorization": auth} if auth else None,
    )
    try:
        stream = await provider.stream(config, system, messages, [])
        chunk = await stream.next_chunk()
    except OiKitError as e:
        details = getattr(e, "details", "") or str(e)
        return error(request, status_of(type(e).__name__, details), details)
    # Errors before any text become HTTP errors, so the portal can explain them.
    if isinstance(chunk, StreamChunk.ERROR_CHUNK):
        return error(request, status_of(chunk.error.kind.name, chunk.error.message), chunk.error.message)

    completion = f"chatcmpl-{uuid.uuid4().hex}"
    created = int(time.time())

    def payload(delta: dict, finish: str | None = None) -> dict:
        return {
            "id": completion,
            "object": "chat.completion.chunk",
            "created": created,
            "model": model,
            "choices": [{"index": 0, "delta": delta, "finish_reason": finish}],
        }

    if not body.get("stream"):
        text = ""
        while chunk is not None:
            if isinstance(chunk, StreamChunk.TEXT_CHUNK):
                text += chunk.text
            elif isinstance(chunk, StreamChunk.ERROR_CHUNK):
                return error(request, status_of(chunk.error.kind.name, chunk.error.message), chunk.error.message)
            chunk = await stream.next_chunk()
        answer = {
            "id": completion,
            "object": "chat.completion",
            "created": created,
            "model": model,
            "choices": [{"index": 0, "message": {"role": "assistant", "content": text}, "finish_reason": "stop"}],
        }
        return web.json_response(answer, headers=cors(request))

    response = web.StreamResponse(headers={**cors(request), "Content-Type": "text/event-stream"})
    await response.prepare(request)

    async def send(data: dict) -> None:
        await response.write(f"data: {json.dumps(data, ensure_ascii=False)}\n\n".encode())

    try:
        await send(payload({"role": "assistant", "content": ""}))
        while chunk is not None:
            # Reasoning (ThinkingChunk) stays here: the portal shows only the answer.
            if isinstance(chunk, StreamChunk.TEXT_CHUNK) and chunk.text:
                await send(payload({"content": chunk.text}))
            elif isinstance(chunk, StreamChunk.ERROR_CHUNK):
                # A broken-off answer ends with the error alone: no "stop", no [DONE], so the portal cannot take
                # the partial text for a finished answer.
                await send({"error": {"message": chunk.error.message, "type": chunk.error.kind.name.lower()}})
                return response
            chunk = await stream.next_chunk()
        await send(payload({}, "stop"))
        await response.write(b"data: [DONE]\n\n")
    except ConnectionResetError:
        pass  # The portal stopped the answer ("Detener") or the tab closed.
    return response


def main() -> None:
    app = web.Application(middlewares=[guard], client_max_size=4 * 1024 * 1024)
    app.router.add_get("/v1/models", models)
    app.router.add_post("/v1/chat/completions", chat)
    app.router.add_route("OPTIONS", "/v1/{tail:.*}", preflight)
    print(
        f"oi-kit gateway on http://127.0.0.1:{PORT}/v1 · {RUNTIME} · provider {DEFINITION['name']} → "
        f"{DEFINITION['base_url']} (origins: {', '.join(sorted(ORIGINS))})",
        file=sys.stderr,
        flush=True,
    )
    web.run_app(app, host="127.0.0.1", port=PORT, access_log=None, print=None)


if __name__ == "__main__":
    main()
