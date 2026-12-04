/**
 * The OTS cron Worker (D2c): a dumb, scheduled, zero-HTTP shell (R9). Everything clever lives in
 * @legalpuente/server — ots.ts for the loop, close.ts for the daily close — where it runs against the
 * in-memory D1/R2 fakes with fictional data. This bundle pulls in exactly the `ots` and `close` exports:
 * no admin routes, no auth, no HTTP surface to be attacked through. The Worker has no actor, so it writes
 * no audit rows — its per-calendar failures (ots_attempts), its heartbeat rows (ots_runs) and the close's
 * registered_by identity are its record.
 *
 * Upgrades run hourly. Once a day, at 04:00 UTC, the close (close.ts) freezes the day's leaf set, signs the
 * batch record, and registers and submits its blinded stamp digest D — the D-C flip, by decision: this one
 * machine creates public commitments. It never anchors anything until the secrets are set: without
 * OTS_BATCH_SIGNING each close records one ots_runs row with reason 'batch_signing_unavailable', without
 * OTS_CALENDARS reason 'ots_unavailable', and nothing is closed. A batch left 'registered' by a close-time
 * submit outage still waits for a staff resume.
 */
import { closeBatch, slotFor } from '@legalpuente/server/close';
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

/** The daily close's cutoff (04:00 UTC) and the hourly upgrade rhythm, as the cron table spells them. */
const CLOSE_CRON = '0 4 * * *';
const UPGRADE_CRON = '0 * * * *';

export default {
  async scheduled(event: ScheduledEvent, env: Env, ctx: ScheduledController): Promise<void> {
    // Two independent dispatches, not if/else: 04:00 matches both crons, and whether the platform delivers
    // one event per matching pattern or one carrying one cron string, the close runs exactly once (one
    // close per UTC-date slot, in close.ts) and the loop runs per its hourly event.
    if (event.cron === CLOSE_CRON) {
      // The slot is the *scheduled* UTC date (a custodian claim), never whenever this actually runs.
      ctx.waitUntil(closeBatch(env, { slot: slotFor(event.scheduledTime) }));
    }
    if (event.cron === UPGRADE_CRON) {
      // The deadline keeps one invocation well inside the cron's wall-clock budget; runOtsUpgrades bounds
      // itself and records why it could not run (a misconfigured Worker is a visible ots_runs reason).
      ctx.waitUntil(runOtsUpgrades(env));
    }
  },
};
