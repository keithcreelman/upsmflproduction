// The league data every page reads. It starts as the copy the page was built with; a connected build replaces it with an updated one
// (src/live/overlay.js). Import it as `LEAGUE as LOCAL_STANDINGS` or `LEAGUE`: the name follows the newest data by itself.
// null in the sample build. A page must read it when it draws, never keep it.
import { LOCAL_STANDINGS as BUILT } from './standings_local.js';
export let LEAGUE = BUILT;
export const BUILT_LEAGUE = BUILT;
export function setLeague(next) { if (next && BUILT) LEAGUE = next; }
