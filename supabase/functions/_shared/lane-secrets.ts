// The AI lane's key and accounts, read from Supabase Vault (supabase/004_ai_lane.sql, bidly_lane_get: service_role only).
// Used by the functions ask and analysis-lane. Kept in memory for 10 minutes; never logged and never put in an answer.
// NUDGE_AI_KEY, NUDGE_AI_ACCOUNT and AI_ACCOUNTS as function secrets, when set, are used instead.
export interface LaneSecrets { key: string; account: string; accounts: string[] }
export interface LaneReader { get(): Promise<LaneSecrets | null>; forget(): void }

const LANE_KEEP_MS = 600_000;
const laneList = (s: unknown): string[] => String(s || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);

export function laneReader(env: (name: string) => string | undefined, fetchFn: typeof fetch, now: () => number): LaneReader {
  let kept: LaneSecrets | null = null, at = 0;
  // the project's own server keys: the new sb_secret_ ones first (apikey only), then the older service_role one
  function serverKeys(): Array<Record<string, string>> {
    const out: Array<Record<string, string>> = [];
    try {
      const o = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}');
      const k = o.default || Object.values(o)[0];
      if (typeof k === 'string' && k) out.push({ apikey: k });
    } catch (_e) { /* not there */ }
    const old = env('SUPABASE_SERVICE_ROLE_KEY');
    if (old) out.push({ apikey: old, Authorization: 'Bearer ' + old });
    return out;
  }
  async function get(): Promise<LaneSecrets | null> {
    if (env('NUDGE_AI_KEY')) return { key: env('NUDGE_AI_KEY')!, account: laneList(env('NUDGE_AI_ACCOUNT'))[0] || '', accounts: laneList(env('AI_ACCOUNTS')) };
    if (kept && now() - at < LANE_KEEP_MS) return kept;
    for (const h of serverKeys()) {
      try {
        const r = await fetchFn(env('SUPABASE_URL') + '/rest/v1/rpc/bidly_lane_get', { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(8000) });
        if (r.status !== 200) continue;
        const v = await r.json();
        if (!v || typeof v.key !== 'string' || !v.key) return null;
        kept = { key: v.key, account: laneList(v.account)[0] || '', accounts: laneList(env('AI_ACCOUNTS') || v.accounts) }; at = now();
        return kept;
      } catch (_e) { /* the next key, or nothing */ }
    }
    return null;
  }
  return { get, forget() { kept = null; } };
}
