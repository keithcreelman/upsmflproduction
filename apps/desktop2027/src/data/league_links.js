// Every address outside this site. League addresses live here, never in page code. scripts/lib/dist_manifest.mjs lists them exactly, and the build check
// refuses any other. The page asks none of them for data: a person clicks the links, and the browser shows the pictures.
import { LEAGUE } from './league_now.js';
import { SEASON } from './sim_league.js';
/** The season in every league address: the one the league data is from, so the links move to a new season when the league does. The sample build has its own. */
const leagueSeason = () => LEAGUE?.season ?? SEASON;
const page = (label, at) => Object.freeze({ label, get href() { return at(leagueSeason()); } });
export const LEAGUE_LINKS = Object.freeze({
  // Decision D2 (2026-12-16) and shell board 8: Classic MFL is the league on MFL with Lite Mode asked for. That it turns on from another site was not checked, so no page says it does.
  lite: page('Classic MFL', (season) => `https://www48.myfantasyleague.com/${season}/home/74598?ups_barebones=1`),
  // the league's home on MFL, with nothing asked for: what other pages' "Open MFL" buttons use
  classic: page('Classic MFL', (season) => `https://www48.myfantasyleague.com/${season}/home/74598`),
  site: page('Current UPS site', (season) => `https://www48.myfantasyleague.com/${season}/home/74598`),
  discord: Object.freeze({ label: 'Discord', href: 'https://discord.com/channels/1057655884475531324' }),
  mobile: Object.freeze({ label: 'Mobile 2.0', href: 'https://ups-2027-beta.pages.dev/' }),
});
/** Pages of the league's MFL site for jobs still done there. The addresses are the ones in the league's own MFL menu, read 2026-12-24. */
export const MFL_PAGES = Object.freeze({
  lineup: page('Submit lineup', (season) => `https://www48.myfantasyleague.com/${season}/lineup?L=74598`),
  addDrop: page('Add or drop players', (season) => `https://www48.myfantasyleague.com/${season}/add_drop?L=74598`),
  trades: page('Trades', (season) => `https://www48.myfantasyleague.com/${season}/home/74598?MODULE=MESSAGE6=N`),
  auction: page('Auction', (season) => `https://www48.myfantasyleague.com/${season}/options?L=74598&O=43`),
  scoring: page('Live scoring', (season) => `https://www48.myfantasyleague.com/${season}/ajax_ls?L=74598`),
  standings: page('Standings', (season) => `https://www48.myfantasyleague.com/${season}/standings?L=74598`),
  rosters: page('Rosters', (season) => `https://www48.myfantasyleague.com/${season}/options?L=74598&O=07`),
  moves: page('Transactions', (season) => `https://www48.myfantasyleague.com/${season}/options?L=74598&O=03`),
  news: page('Player news', (season) => `https://www48.myfantasyleague.com/${season}/news_articles?L=74598&P=*`),
  calendar: page('League calendar', (season) => `https://www48.myfantasyleague.com/${season}/options?L=74598&O=123`),
  board: page('Message board', (season) => `https://www48.myfantasyleague.com/${season}/options?L=74598&O=28`),
  polls: page('League polls', (season) => `https://www48.myfantasyleague.com/${season}/options?L=74598&O=69`),
  franchise: page('Franchise information', (season) => `https://www48.myfantasyleague.com/${season}/options?L=74598&O=01`),
  reports: page('All reports', (season) => `https://www48.myfantasyleague.com/${season}/all_reports?L=74598`),
});
/** MFL's news stories about one player. */
export const leaguePlayerNews = (id, season = leagueSeason()) => `https://www48.myfantasyleague.com/${season}/news_articles?L=74598&PLAYERS=${id}`;
/** A story's own address, only when it really is on espn.com. */
export const espnStory = (link) => { try { const u = new URL(link); return u.protocol === 'https:' && /(^|\.)espn\.com$/.test(u.hostname) ? u.href : null; } catch { return null; } };
/** Pages about one player, opened in a new tab. */
export const leaguePlayerPage = (season, id) => `https://www48.myfantasyleague.com/${season}/player?L=74598&P=${id}`;
export const espnPlayerPage = (id) => `https://www.espn.com/nfl/player/_/id/${id}`;
export const xProfile = (name) => `https://x.com/${name}`;
export const highlightsSearch = (player) => { const words = encodeURIComponent(`${player} NFL highlights`); return `https://www.youtube.com/results?search_query=${words}`; };
/** Pictures: ESPN's studio photo, MFL's small photo, the NFL team's logo. */
export const espnPhoto = (id) => (/^\d+$/.test(id ?? '') ? `https://a.espncdn.com/i/headshots/nfl/players/full/${id}.png` : null);
export const mflPhoto = (id) => (/^\d+$/.test(id ?? '') ? `https://www48.myfantasyleague.com/player_photos_2014/${id}_thumb.jpg` : null);
const LOGO_CODE = { WAS: 'wsh' };
export const teamLogo = (code) => { if (!code) return null; const logo = LOGO_CODE[code] ?? code.toLowerCase(); return `https://a.espncdn.com/i/teamlogos/nfl/500/${logo}.png`; };
