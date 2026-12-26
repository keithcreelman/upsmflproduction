// The commissioner settles a contract MFL never confirmed, the way the Commissioner Dashboard does: read the list, then give his word on each.
import { ADMIN_KEY, callWorker } from "./worker_harness.mjs";
const KEY = `L=74598&APIKEY=${ADMIN_KEY}`;
/** Everything sent so far happened this much earlier: the kept rows move back, the clock stays. */
export const longAgo = (env, ms) => {
  const db = env.UPS_MFL_DB.raw, back = (iso) => new Date(Date.parse(iso) - ms).toISOString();
  for (const r of db.prepare("SELECT key, value, updated_at FROM ups_settings WHERE key LIKE 'contract_send:%'").all()) {
    let v; try { v = JSON.parse(r.value); } catch { continue; } for (const k of ["sent_at_utc", "asked_at_utc", "answered_at_utc"]) if (v[k]) v[k] = back(v[k]);
    db.prepare("UPDATE ups_settings SET value = ?, updated_at = ? WHERE key = ?").run(JSON.stringify(v), back(r.updated_at), r.key);
  }
};
export const openContracts = (env, q = KEY, server) => callWorker(env, "GET", `/admin/salary-adjustments/unresolved?only=contracts&${q}`, { server });
export const sayOf = (env, item, outcome, more, q = KEY, server) => callWorker(env, "POST", `/admin/contract-incidents/resolve?${q}`, { body: { id: item.charge_id, outcome, reason: "Checked on MFL", seen: item.seen, ...more }, server });
/** Eleven minutes after the send, past the time MFL may still apply it. The outcome is what MFL shows unless named. → the answers. */
export const settle = async (env, outcome) => {
  longAgo(env, 660000); const out = [];
  for (const item of (await openContracts(env)).json.items) out.push(await sayOf(env, item, outcome || (item.shows === "asked" ? "landed" : "not_landed")));
  return out;
};
