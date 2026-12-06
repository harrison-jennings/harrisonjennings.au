// Both Cron Triggers report each run to infrared, the monitoring app that watches this site: `started`
// as the job begins, then `passed` or `failed`, so a job that stops running, or fails, opens an
// incident there. Each report is signed with an HMAC of its time and body, keyed with the Worker secret
// INFRARED_REPORT_KEY, and sent to infrared's address for this Worker, the secret INFRARED_REPORT_URL.
// Without both (local development, previews) nothing is sent. A report that can't be delivered is only
// logged, so it never changes the job's own result.

export interface InfraredEnv {
  /** The key infrared shares with this Worker (a secret; production only). */
  INFRARED_REPORT_KEY?: string;
  /** Where to send reports (a secret, so infrared's address stays out of this public repo). */
  INFRARED_REPORT_URL?: string;
}

/** What a report says about a run. */
export type RunState = 'started' | 'passed' | 'failed';

/** How long to wait for infrared before giving up on a report. */
const TIMEOUT_MS = 10_000;

/** A run's ID: the minute it was scheduled for, such as `2026-12-07T03:17Z`, the same in all its reports. */
export function runId(scheduledTime: number): string {
  return `${new Date(scheduledTime).toISOString().slice(0, 16)}Z`;
}

/** The hex HMAC-SHA256 of `<t>.<body>`, keyed with the shared key. */
export async function signature(key: string, t: number, body: string): Promise<string> {
  const encoder = new TextEncoder();
  const hmac = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', hmac, encoder.encode(`${t}.${body}`));
  return [...new Uint8Array(mac)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** An error's first line, at most 300 characters, as infrared keeps it. */
function errorLine(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return (text.split('\n')[0] ?? '').slice(0, 300);
}

/** Sends one report about a heartbeat's run. Never throws. */
export async function report(
  env: InfraredEnv,
  run: { heartbeat: string; id: string; state: RunState; error?: unknown },
  request: typeof fetch = fetch,
  now = Date.now(),
): Promise<void> {
  const key = env.INFRARED_REPORT_KEY;
  const url = env.INFRARED_REPORT_URL;
  if (!key || !url) return;
  const body = JSON.stringify({
    type: 'heartbeat',
    id: run.id,
    heartbeat: run.heartbeat,
    state: run.state,
    ...(run.error === undefined ? {} : { errors: [errorLine(run.error)] }),
  });
  const t = Math.floor(now / 1000);
  try {
    const res = await request(url, {
      method: 'POST',
      headers: {
        'Infrared-Signature': `t=${t},v1=${await signature(key, t, body)}`,
        'content-type': 'application/json',
      },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await res.body?.cancel();
    if (!res.ok) console.error(`[infrared] the ${run.state} report was refused: ${res.status}`);
  } catch (error) {
    console.error(`[infrared] the ${run.state} report couldn't be sent: ${String(error)}`);
  }
}

/**
 * Runs a job, reporting it to its heartbeat: `started`, then `passed` when it finishes or `failed`
 * with its error's first line. The job's own result, or error, is returned as it was.
 */
export async function reported<T>(
  env: InfraredEnv,
  heartbeat: string,
  id: string,
  job: () => Promise<T>,
  request: typeof fetch = fetch,
): Promise<T> {
  await report(env, { heartbeat, id, state: 'started' }, request);
  let result: T;
  try {
    result = await job();
  } catch (error) {
    await report(env, { heartbeat, id, state: 'failed', error }, request);
    throw error;
  }
  await report(env, { heartbeat, id, state: 'passed' }, request);
  return result;
}
