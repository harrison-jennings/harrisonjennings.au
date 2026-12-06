import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { HEARTBEATS } from '../../src/worker/index';
import { report, reported, runId, signature } from '../../src/worker/infrared';
import { REFRESH_CRON } from '../../src/worker/refresh';
import { RETENTION_CRON } from '../../src/worker/retention';

const env = {
  INFRARED_REPORT_KEY: 'k'.repeat(64),
  INFRARED_REPORT_URL: 'https://infrared.example/hooks/events/site',
};
const NOW = Date.parse('2026-12-07T03:17:02.000Z');

/** Each report sent, as its parsed body and its signature header. */
function recorder(status = 202) {
  const sent: Array<{ url: string; body: Record<string, unknown>; signature: string }> = [];
  const request = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    sent.push({
      url: String(url),
      body: JSON.parse(String(init?.body)) as Record<string, unknown>,
      signature: headers.get('Infrared-Signature') ?? '',
    });
    return new Response(null, { status });
  });
  return { sent, request: request as unknown as typeof fetch };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a report to infrared', () => {
  it('is named by the minute its run was scheduled for', () => {
    expect(runId(Date.parse('2026-12-07T03:17:00.000Z'))).toBe('2026-12-07T03:17Z');
  });

  it('signs its time and body with the shared key, as infrared checks it', async () => {
    const body = '{"type":"heartbeat"}';
    const expected = createHmac('sha256', env.INFRARED_REPORT_KEY)
      .update(`1796613422.${body}`)
      .digest('hex');
    expect(await signature(env.INFRARED_REPORT_KEY, 1796613422, body)).toBe(expected);
  });

  it('sends the heartbeat, run and state, signed, to the reporting address', async () => {
    const { sent, request } = recorder();
    await report(
      env,
      { heartbeat: 'consent-retention', id: '2026-12-07T03:17Z', state: 'passed' },
      request,
      NOW,
    );
    expect(sent).toHaveLength(1);
    const [first] = sent;
    expect(first?.url).toBe(env.INFRARED_REPORT_URL);
    expect(first?.body).toEqual({
      type: 'heartbeat',
      id: '2026-12-07T03:17Z',
      heartbeat: 'consent-retention',
      state: 'passed',
    });
    const t = Math.floor(NOW / 1000);
    const mac = createHmac('sha256', env.INFRARED_REPORT_KEY)
      .update(`${t}.${JSON.stringify(first?.body)}`)
      .digest('hex');
    expect(first?.signature).toBe(`t=${t},v1=${mac}`);
  });

  it('is skipped without the key or the address (previews, local development)', async () => {
    const { request } = recorder();
    await report({}, { heartbeat: 'consent-retention', id: 'x', state: 'started' }, request);
    await report(
      { INFRARED_REPORT_KEY: 'k' },
      { heartbeat: 'consent-retention', id: 'x', state: 'started' },
      request,
    );
    expect(request).not.toHaveBeenCalled();
  });

  it('only logs when infrared refuses it or can’t be reached', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await report(
      env,
      { heartbeat: 'consent-retention', id: 'x', state: 'started' },
      recorder(401).request,
    );
    expect(error).toHaveBeenCalledWith('[infrared] the started report was refused: 401');
    const offline = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    await expect(
      report(env, { heartbeat: 'consent-retention', id: 'x', state: 'passed' }, offline),
    ).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith(
      "[infrared] the passed report couldn't be sent: Error: offline",
    );
  });
});

describe('a reported job', () => {
  it('reports started, then passed, and returns the job’s result', async () => {
    const { sent, request } = recorder();
    await expect(reported(env, 'github-graph', 'r1', async () => 42, request)).resolves.toBe(42);
    expect(sent.map((entry) => entry.body.state)).toEqual(['started', 'passed']);
    expect(sent.every((entry) => entry.body.id === 'r1')).toBe(true);
  });

  it('reports a failure with its first line, and still throws it', async () => {
    const { sent, request } = recorder();
    const job = async () => {
      throw new Error('D1 is down\nat prune');
    };
    await expect(reported(env, 'consent-retention', 'r2', job, request)).rejects.toThrow(
      'D1 is down',
    );
    expect(sent.map((entry) => entry.body.state)).toEqual(['started', 'failed']);
    expect(sent[1]?.body.errors).toEqual(['D1 is down']);
  });
});

describe('the Cron Triggers’ heartbeats', () => {
  it('are the two infrared watches, one per schedule', () => {
    expect(HEARTBEATS).toEqual({
      [RETENTION_CRON]: 'consent-retention',
      [REFRESH_CRON]: 'github-graph',
    });
  });

  it('report each run under the minute it was scheduled for', async () => {
    const { sent, request } = recorder();
    vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) =>
      String(url) === env.INFRARED_REPORT_URL
        ? request(url, init)
        : new Response(null, { status: 500 }),
    );
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const waits: Promise<unknown>[] = [];
    const ctx = { waitUntil: (p: Promise<unknown>) => void waits.push(p.catch(() => {})) };
    const db = { prepare: () => ({ bind: () => ({ run: async () => ({}) }) }) };
    const scheduledTime = Date.parse('2026-12-07T14:17:00.000Z');

    await worker.scheduled(
      { cron: RETENTION_CRON, scheduledTime },
      { ...env, CONSENT_DB: db } as never,
      ctx,
    );
    // The Deploy Hook answers 500 here, so the rebuild fails.
    await worker.scheduled(
      { cron: REFRESH_CRON, scheduledTime },
      { ...env, DEPLOY_HOOK_URL: 'https://hook.example/x' } as never,
      ctx,
    );
    await Promise.all(waits);
    expect(sent.map((entry) => [entry.body.heartbeat, entry.body.id, entry.body.state])).toEqual([
      ['consent-retention', '2026-12-07T14:17Z', 'started'],
      ['github-graph', '2026-12-07T14:17Z', 'started'],
      ['consent-retention', '2026-12-07T14:17Z', 'passed'],
      ['github-graph', '2026-12-07T14:17Z', 'failed'],
    ]);
    expect(sent[3]?.body.errors).toEqual(['the Deploy Hook answered 500']);
  });
});
