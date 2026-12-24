// The team name a live answer may show for a past season: only one this build's own history already shows for that season (draft_book.js, which is made from
// the ownership register). A name still waiting for the commissioner is held out of that history, so it can't come in through a live answer either. Pure.
import { DRAFT_BOOK } from './draft_book.js';
export const HELD_TEAM = 'Former name under review';
/** Letters, digits and marks only, one space between words: MFL keeps emoji in some names and the built history doesn't. */
export const plainTeamName = (v) => String(v ?? '').replace(/[^\x20-\x7e\u00c0-\u024f]/g, '').replace(/\s+/g, ' ').trim();
const same = (v) => plainTeamName(v).toLowerCase();
/**
 * -> the built name; the neutral words when the live name can't be matched to one; or null when neither has a name.
 * With a team number, that team's name that season. Without one, the live name has to be one of that season's names.
 */
export function pastTeamName({ season, franchiseId, name }, book = DRAFT_BOOK) {
  const names = book?.teams?.[season] ?? {}, id = String(franchiseId ?? '').trim();
  const built = /^\d{1,4}$/.test(id) ? names[id.padStart(4, '0')]?.[0] : Object.values(names).find(([n]) => same(name) && same(n) === same(name))?.[0];
  return built ?? (String(name ?? '').trim() ? HELD_TEAM : null);
}
