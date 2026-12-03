// acquisition_index.js — the worker's door to the ONE acquisition builder (#1533).
//
// Desktop Front Office, mobile and the worker must agree on how a player was
// acquired, when, and whether his §C3 MYM clock is still running. That logic
// lives once, in site/shared/contract_windows.js (buildAcquisitionIndex /
// inSeasonMymWindow); this file imports that exact file instead of keeping a
// second copy that could drift. The shared file is a browser IIFE that
// attaches itself to `window`, or to `globalThis` where there is no window
// (here and in node tests).
import "../../site/shared/contract_windows.js";

const CW = () => globalThis.UPS_CONTRACT_WINDOWS || null;
const digits = (v) => String(v == null ? "" : v).replace(/\D/g, "");
const pad4 = (v) => { const d = digits(v); return d ? d.padStart(4, "0").slice(-4) : ""; };

// MFL TYPE=transactions export → { ok, byKey }. ok:false when the export (or
// the shared module) is unreadable — callers fail closed on that.
export function buildAcquisitionIndex(txData) {
  const cw = CW();
  if (!cw || typeof cw.buildAcquisitionIndex !== "function") return { ok: false, byKey: {} };
  try { return cw.buildAcquisitionIndex(txData); } catch (_) { return { ok: false, byKey: {} }; }
}

// The CURRENT holder's latest acquisition: a row, null (none in the export),
// or undefined when the index itself is unreadable.
// A player named by an acquisition row whose timestamp couldn't be read gets { kind: "unreadable" }: his history is unknown, never "none"
// (Codex #1567 round 3). Every caller refuses on it.
export function acquisitionFor(index, fid, pid) {
  if (!index || !index.ok) return undefined;
  if (index.unreadable && index.unreadable[digits(pid)]) return { kind: "unreadable", fid: pad4(fid), pid: digits(pid) };
  return index.byKey[pad4(fid) + ":" + digits(pid)] || null;
}
