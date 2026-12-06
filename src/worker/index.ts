// The site's only Worker code. It runs for /api/* alone (run_worker_first in wrangler.jsonc); every page
// and asset is served as a static file without it. Two Cron Triggers: once a day it deletes records past
// their retention period and reports to a heartbeat (src/worker/retention.ts), and twice a day it asks
// for a fresh build, for the contributions graph (src/worker/refresh.ts). Each runs on its own, so one
// failing can't stop the other, and each reports its runs to a heartbeat in infrared
// (src/worker/infrared.ts).
import { handleConsent, type ConsentEnv } from './consent';
import { handleContributionsHealth } from './contributions-health';
import { handleCspReport } from './csp-report';
import { reported, runId, type InfraredEnv } from './infrared';
import { handleInternalTraffic } from './internal-traffic';
import { REFRESH_CRON, refreshSite } from './refresh';
import { RETENTION_CRON, runRetention } from './retention';

/** Each Cron Trigger's heartbeat, as infrared's topology names it. */
export const HEARTBEATS = {
  [RETENTION_CRON]: 'consent-retention',
  [REFRESH_CRON]: 'github-graph',
} as const;

interface Env extends ConsentEnv, InfraredEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** The Workers Builds Deploy Hook for main (a secret; production only). */
  DEPLOY_HOOK_URL?: string;
  /** The Better Stack heartbeat for the daily clean-up (a secret; production only). */
  RETENTION_HEARTBEAT_URL?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/consent') return handleConsent(request, env);
    if (pathname === '/api/csp-report') return handleCspReport(request, env);
    if (pathname === '/api/internal-traffic') return handleInternalTraffic(request);
    if (pathname === '/api/contributions-health') return handleContributionsHealth(request, env);
    // Anything else under /api/ is the 404 page, as for any unknown path.
    return env.ASSETS.fetch(request);
  },

  async scheduled(
    controller: { cron: string; scheduledTime: number },
    env: Env,
    ctx: { waitUntil(promise: Promise<unknown>): void },
  ): Promise<void> {
    const id = runId(controller.scheduledTime);
    const db = env.CONSENT_DB;
    if (controller.cron === RETENTION_CRON && db) {
      ctx.waitUntil(
        reported(env, HEARTBEATS[RETENTION_CRON], id, () =>
          runRetention(db, env.RETENTION_HEARTBEAT_URL),
        ),
      );
    }
    const hook = env.DEPLOY_HOOK_URL;
    if (controller.cron === REFRESH_CRON && hook) {
      ctx.waitUntil(reported(env, HEARTBEATS[REFRESH_CRON], id, () => refreshSite(hook)));
    }
  },
};
