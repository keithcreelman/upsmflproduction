// may_deadline.js — the worker's door to the ONE May rookie-extension / franchise-tag deadline rule (Keith 2026-12-06).
// The rule lives in site/shared/contract_windows.js (mayDeadline); this file imports that exact file instead of keeping a second copy.
import "../../site/shared/contract_windows.js";

// Seasons before 2026 closed on other days (canon event log, e.g. 2025-05-25), so their recorded dates are left as typed.
export const MAY_RULE_FIRST_SEASON = 2026;

export function mayDeadline(season) {
  const cw = globalThis.UPS_CONTRACT_WINDOWS;
  return cw && typeof cw.mayDeadline === "function" ? cw.mayDeadline(season) : null;
}

// The rule, only for a season it governs.
export function mayRuleFor(season) {
  return Number(season) >= MAY_RULE_FIRST_SEASON ? mayDeadline(season) : null;
}
