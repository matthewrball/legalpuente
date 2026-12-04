/**
 * The shell's own tests: it dispatches the scheduled event to runOtsUpgrades with the bindings and
 * hands the promise to waitUntil, nothing more. The loop itself is tested in @legalpuente/server
 * against the in-memory fakes (R9: anything clever lives where the tests are).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '@legalpuente/server/ots';

const runOtsUpgrades = vi.hoisted(() => vi.fn<(env: unknown) => Promise<unknown>>(async () => ({})));
vi.mock('@legalpuente/server/ots', () => ({ runOtsUpgrades }));

import worker from '../src/index';

const env = {} as Env;

describe('the OTS cron shell', () => {
  beforeEach(() => runOtsUpgrades.mockClear());

  it('hands each scheduled event to runOtsUpgrades with the bindings', async () => {
    const waitUntil = vi.fn<(promise: Promise<unknown>) => void>();
    await worker.scheduled({ cron: '0 * * * *', scheduledTime: Date.now() }, env, { waitUntil });
    expect(runOtsUpgrades).toHaveBeenCalledTimes(1);
    expect(runOtsUpgrades).toHaveBeenCalledWith(env);
    expect(waitUntil).toHaveBeenCalledTimes(1);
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
});
