/**
 * The shell's own tests: it dispatches each scheduled event to its cron's handler with the bindings and
 * hands the promise to waitUntil, nothing more. The loop and the close itself are tested in
 * @legalpuente/server against the in-memory fakes (R9: anything clever lives where the tests are).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '@legalpuente/server/ots';

const runOtsUpgrades = vi.hoisted(() => vi.fn<(env: unknown) => Promise<unknown>>(async () => ({})));
const closeBatch = vi.hoisted(() => vi.fn<(env: unknown, options: unknown) => Promise<unknown>>(async () => ({})));
vi.mock('@legalpuente/server/ots', () => ({ runOtsUpgrades }));
vi.mock('@legalpuente/server/close', () => ({ closeBatch, slotFor: (at: number) => new Date(at).toISOString().slice(0, 10) }));

import worker from '../src/index';

const env = {} as Env;

describe('the OTS cron shell', () => {
  beforeEach(() => {
    runOtsUpgrades.mockClear();
    closeBatch.mockClear();
  });

  it('hands each hourly event to runOtsUpgrades with the bindings', async () => {
    const waitUntil = vi.fn<(promise: Promise<unknown>) => void>();
    await worker.scheduled({ cron: '0 * * * *', scheduledTime: Date.now() }, env, { waitUntil });
    expect(runOtsUpgrades).toHaveBeenCalledTimes(1);
    expect(runOtsUpgrades).toHaveBeenCalledWith(env);
    expect(waitUntil).toHaveBeenCalledTimes(1);
    expect(closeBatch).not.toHaveBeenCalled();
  });

  it('keeps running even when one invocation rejects (waitUntil receives it)', async () => {
    runOtsUpgrades.mockRejectedValueOnce(new Error('fictional outage'));
    const waitUntil = vi.fn<(promise: Promise<unknown>) => void>();
    await worker.scheduled({ cron: '0 * * * *', scheduledTime: Date.now() }, env, { waitUntil });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(waitUntil).toHaveBeenCalledTimes(1);
    await worker.scheduled({ cron: '0 * * * *', scheduledTime: Date.now() }, env, { waitUntil });
    expect(runOtsUpgrades).toHaveBeenCalledTimes(2);
  });

  it('hands each 04:00 event to the close with the scheduled UTC date as its slot, not the loop', async () => {
    const waitUntil = vi.fn<(promise: Promise<unknown>) => void>();
    // 2026-12-03 04:00:00 UTC: matches both crons; whatever event the platform delivers per pattern, the
    // close sees exactly its own cron string.
    await worker.scheduled({ cron: '0 4 * * *', scheduledTime: Date.UTC(2026, 11, 3, 4, 0, 0) }, env, { waitUntil });
    expect(closeBatch).toHaveBeenCalledTimes(1);
    expect(closeBatch).toHaveBeenCalledWith(env, { slot: '2026-12-03' });
    expect(runOtsUpgrades).not.toHaveBeenCalled();
    expect(waitUntil).toHaveBeenCalledTimes(1);
  });

  it('derives the slot from the scheduled time, not whenever the close happens to run', async () => {
    const waitUntil = vi.fn<(promise: Promise<unknown>) => void>();
    // A retried 04:00 close delivered late the same UTC day (05:30:07) keeps its scheduled slot.
    await worker.scheduled({ cron: '0 4 * * *', scheduledTime: Date.UTC(2026, 11, 3, 5, 30, 7) }, env, { waitUntil });
    expect(closeBatch).toHaveBeenCalledWith(env, { slot: '2026-12-03' });
  });

  it('keeps closing even when one close rejects (waitUntil receives it), and the loop keeps its rhythm', async () => {
    closeBatch.mockRejectedValueOnce(new Error('fictional outage'));
    const waitUntil = vi.fn<(promise: Promise<unknown>) => void>();
    await worker.scheduled({ cron: '0 4 * * *', scheduledTime: Date.UTC(2026, 11, 25, 4) }, env, { waitUntil });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(waitUntil).toHaveBeenCalledTimes(1);
    await worker.scheduled({ cron: '0 4 * * *', scheduledTime: Date.UTC(2026, 11, 26, 4) }, env, { waitUntil });
    expect(closeBatch).toHaveBeenCalledTimes(2);
    expect(closeBatch).toHaveBeenCalledWith(env, { slot: '2026-12-26' });
  });
});
