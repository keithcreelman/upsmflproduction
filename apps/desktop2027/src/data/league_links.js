// Every address outside this site. League addresses live here, never in page code. scripts/lib/dist_manifest.mjs lists them exactly, and the build check
// refuses any other. The page asks none of them for data: a person clicks the links, and the browser shows the pictures.
import { LIVE_CONFIG } from '../live/config.js';
import { LEAGUE } from './league_now.js';
import { SEASON } from './sim_league.js';
/** Where the league lives on MFL: the host here and the league number in src/live/config.js, each written once. When the league moves to its next season's address, change
 *  those two, and the two lists that let the host through (scripts/lib/dist_manifest.mjs for links, dist_config.mjs for pictures). The tests fail if they differ. */
export const MFL = 'https://www48.myfantasyleague.com';
const LEAGUE_ID = LIVE_CONFIG.leagueId;
/** The season in every league address: the one the league data is from, so the links move to a new season when the league does. The sample build has its own. */
const leagueSeason = () => LEAGUE?.season ?? SEASON;
/** A league page: href is this season's address, at(season) another season's. */
const page = (label, at) => Object.freeze({ label, at, get href() { return at(leagueSeason()); } });
export const LEAGUE_LINKS = Object.freeze({
  // Decision D2 (2026-12-16) and shell board 8: Classic MFL is the league on MFL with Lite Mode asked for. That it turns on from another site was not checked, so no page says it does.
  lite: page('Classic MFL', (season) => `${MFL}/${season}/home/${LEAGUE_ID}?ups_barebones=1`),
  // the league's home on MFL, with nothing asked for: what other pages' "Open MFL" buttons use
  classic: page('Classic MFL', (season) => `${MFL}/${season}/home/${LEAGUE_ID}`),
  site: page('Current UPS site', (season) => `${MFL}/${season}/home/${LEAGUE_ID}`),
  discord: Object.freeze({ label: 'Discord', href: 'https://discord.com/channels/1057655884475531324' }),
  mobile: Object.freeze({ label: 'Mobile 2.0', href: 'https://ups-2027-beta.pages.dev/' }),
});
/** Pages of the league's MFL site for jobs still done there. The addresses are the ones in the league's own MFL menu, read 2026-12-24. */
export const MFL_PAGES = Object.freeze({
  lineup: page('Submit lineup', (season) => `${MFL}/${season}/lineup?L=${LEAGUE_ID}`),
  addDrop: page('Add or drop players', (season) => `${MFL}/${season}/add_drop?L=${LEAGUE_ID}`),
  trades: page('Trades', (season) => `${MFL}/${season}/home/${LEAGUE_ID}?MODULE=MESSAGE6=N`),
  auction: page('Auction', (season) => `${MFL}/${season}/options?L=${LEAGUE_ID}&O=43`),
  scoring: page('Live scoring', (season) => `${MFL}/${season}/ajax_ls?L=${LEAGUE_ID}`),
  standings: page('Standings', (season) => `${MFL}/${season}/standings?L=${LEAGUE_ID}`),
  rosters: page('Rosters', (season) => `${MFL}/${season}/options?L=${LEAGUE_ID}&O=07`),
  moves: page('Transactions', (season) => `${MFL}/${season}/options?L=${LEAGUE_ID}&O=03`),
  news: page('Player news', (season) => `${MFL}/${season}/news_articles?L=${LEAGUE_ID}&P=*`),
  calendar: page('League calendar', (season) => `${MFL}/${season}/options?L=${LEAGUE_ID}&O=123`),
  signIn: page('MFL’s sign-in page', (season) => `${MFL}/${season}/login?L=${LEAGUE_ID}`),   // its Forgot Password form is at the bottom of the same page
  board: page('Message board', (season) => `${MFL}/${season}/options?L=${LEAGUE_ID}&O=28`),
  polls: page('League polls', (season) => `${MFL}/${season}/options?L=${LEAGUE_ID}&O=69`),
  franchise: page('Franchise information', (season) => `${MFL}/${season}/options?L=${LEAGUE_ID}&O=01`),
  reports: page('All reports', (season) => `${MFL}/${season}/all_reports?L=${LEAGUE_ID}`),
});
/** MFL's news stories about one player. */
export const leaguePlayerNews = (id, season = leagueSeason()) => `${MFL}/${season}/news_articles?L=${LEAGUE_ID}&PLAYERS=${id}`;
/** A story's own address, only when it really is on espn.com. */
export const espnStory = (link) => { try { const u = new URL(link); return u.protocol === 'https:' && /(^|\.)espn\.com$/.test(u.hostname) ? u.href : null; } catch { return null; } };
/** Pages about one player, opened in a new tab. */
export const leaguePlayerPage = (season, id) => `${MFL}/${season}/player?L=${LEAGUE_ID}&P=${id}`;
export const espnPlayerPage = (id) => `https://www.espn.com/nfl/player/_/id/${id}`;
export const xProfile = (name) => `https://x.com/${name}`;
export const highlightsSearch = (player) => { const words = encodeURIComponent(`${player} NFL highlights`); return `https://www.youtube.com/results?search_query=${words}`; };
/** Pictures: ESPN's studio photo, MFL's small photo, the NFL team's logo. */
export const espnPhoto = (id) => (/^\d+$/.test(id ?? '') ? `https://a.espncdn.com/i/headshots/nfl/players/full/${id}.png` : null);
export const mflPhoto = (id) => (/^\d+$/.test(id ?? '') ? `${MFL}/player_photos_2014/${id}_thumb.jpg` : null);
const LOGO_CODE = { WAS: 'wsh' };
export const teamLogo = (code) => { if (!code) return null; const logo = LOGO_CODE[code] ?? code.toLowerCase(); return `https://a.espncdn.com/i/teamlogos/nfl/500/${logo}.png`; };
