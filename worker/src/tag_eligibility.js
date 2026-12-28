// tag_eligibility.js — may this team tag this player for this season, on MFL's contracts as they stand now?
//
// The pages offer tags from a list built once after the season (build_tag_tracking.py). A player can be extended after
// that, so the server asks MFL again when a tag is sent instead of trusting the list (Keith 2026-12-28).
//
// Canon §C8, nothing added:
//   • candidates come from the PRIOR season's ending roster: one year left, on that team;
//   • tagged last season = not again;
//   • an extension that already gave him a contract for this season = not a candidate (an extension by any team in an
//     EARLIER season does not matter, Keith 2026-12-27);
//   • tagged by another team this season = not again.
// One tag per side and the tag deadline are checked where they always were. Anything unreadable is a refusal.

const s = (v) => (v == null ? "" : String(v).trim());
const digits = (v) => s(v).replace(/\D/g, "");
const fid4 = (v) => digits(v).padStart(4, "0");
const isTag = (row) => /tag/i.test(s(row && row.contract_status));
const isExt = (row) => /(^|-)ext\d?($|-)/i.test(s(row && row.contract_status));
const dollars = (row) => (s(row && row.salary) === "" ? null : Number(row.salary));

/** The player's roster row in { [franchise]: rows }, with the team it is on. null = on no roster. */
export function rosterRowOf(byFranchise, playerId) {
  const want = digits(playerId);
  for (const [fid, rows] of Object.entries(byFranchise || {})) {
    const row = (rows || []).find((r) => digits(r.player_id) === want);
    if (row) return { ...row, franchise_id: fid4(fid) };
  }
  return null;
}

/**
 * Has he a contract for this season already? A row with a year left is not enough: MFL can keep last season's expired
 * contract on a player at "1" (Javonte Williams, May 2026, then properly tagged), and the tag's first step puts him back
 * on the roster with it. A NEW contract runs past this season, has a different salary, or is an extension that last
 * season's row wasn't.
 */
export function hasNewContract(now, prior) {
  const years = Number(now && now.contract_year);
  if (!now || isTag(now) || !(years >= 1)) return false;
  return years > 1 || dollars(now) !== dollars(prior) || (isExt(now) && !isExt(prior));
}

const no = (rule, reason, final = false) => ({ ok: false, rule, reason, final });

/** now / prior: { [franchise]: rows } from MFL's rosters export for this season and the one before; null = unreadable. */
export function tagEligibility({ season, franchiseId, playerId, now, prior }) {
  const readable = (m) => !!m && Object.values(m).some((rows) => rows && rows.length);
  if (!readable(now) || !readable(prior)) {
    return no("tag_eligibility_unreadable", "MFL's contracts couldn't be read, so this tag can't be confirmed. Nothing was changed. Try again in a moment.", true);
  }
  const last = Number(season) - 1;
  const was = rosterRowOf(prior, playerId), is = rosterRowOf(now, playerId), me = fid4(franchiseId);
  if (!was || was.franchise_id !== me) return no("tag_not_on_final_roster", `He was not on this team's roster at the end of ${last}, so this team can't tag him (§C8).`);
  if (Number(was.contract_year) !== 1) return no("tag_not_expiring", `His contract did not run out after ${last}, so he can't be tagged for ${season} (§C8).`);
  if (isTag(was)) return no("tag_two_in_a_row", `He was tagged for ${last}, so he can't be tagged for ${season} (§C8).`);
  if (is && isTag(is) && is.franchise_id !== me) return no("tag_held_elsewhere", `Another team has already tagged him for ${season} (§C8).`);
  if (hasNewContract(is, was)) return no("tag_has_new_contract", `He already has a contract for ${season}, so he can't be tagged (§C8).`);
  return { ok: true, rule: "", reason: "", final: false };
}
