// Traded-salary halves the commissioner has waived. MFL still shows the trade with only one side posted, so without this the
// ledger would call the other side "pending" forever. One entry per ruling, for one trade and one team: never a general rule.
// The ruling itself is in pipelines/etl/inputs/cap_adjustment_audit_log.json (audit_id); a test keeps the two in step.
export const WAIVED_SETTLEMENTS = [
  { audit_id: "A01", season: 2026, traded_at_unix: 1784746367, franchise_id: "0001", amount: 10000, waived_on: "2026-12-23" },
];

// The waiver covering this half-posted trade, or null. Every fact must match, so another trade, team or amount is never covered.
export function waivedSettlement(season, tradeUnix, partial) {
  if (!partial) return null;
  return WAIVED_SETTLEMENTS.find((w) => w.season === Number(season) && w.traded_at_unix === Number(tradeUnix)
    && w.franchise_id === String(partial.pending_fid) && w.amount === Number(partial.pending_amount)) || null;
}
