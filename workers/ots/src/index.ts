/**
 * The OTS cron Worker (D2c): a dumb, scheduled, zero-HTTP shell (R9). Everything clever lives in
 * @legalpuente/server's ots.ts, where it runs against the in-memory D1/R2 fakes with fictional data.
 * This bundle pulls in exactly the `ots` export: no admin routes, no auth, no HTTP surface to be attacked
 * through. The Worker has no actor, so it writes no audit rows — its per-calendar failures (ots_attempts)
 * and one heartbeat row per invocation (ots_runs) are its record.
 *
 * Upgrades run hourly. Nothing here registers or submits: no public commitment is ever created without a
 * human (D-C), so a batch stuck 'registered' waits for a staff resume.
 */
import { runOtsUpgrades } from '@legalpuente/server/ots';
import type { Env } from '@legalpuente/server/ots';

/**
 * The subset of Cloudflare's scheduled-handler types this shell uses, declared here for the same reason
 * env.ts declares its D1/R2 subset instead of pulling in @cloudflare/workers-types.
 */
interface ScheduledEvent {
  readonly cron: string;
  readonly scheduledTime: number;
}

interface ScheduledController {
  waitUntil(promise: Promise<unknown>): void;
}

export default {
  async scheduled(event: ScheduledEvent, env: Env, ctx: ScheduledController): Promise<void> {
    // The deadline keeps one invocation well inside the cron's wall-clock budget; runOtsUpgrades bounds
    // itself and records why it could not run (a misconfigured Worker is a visible ots_runs reason).
    ctx.waitUntil(runOtsUpgrades(env));
  },
};
