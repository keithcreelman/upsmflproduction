// Every address outside this site. League addresses live here, never in page code. scripts/lib/dist_manifest.mjs lists them exactly, and the build check
// refuses any other. The page asks none of them for data: a person clicks the links, and the browser shows the pictures.
export const LEAGUE_LINKS = Object.freeze({
  // Decision D2 (2026-12-16) and shell board 8: Classic MFL opens MFL's own pages, with Lite Mode turned on. The league site with the UPS pages on it is its own link.
  classic: Object.freeze({ label: 'Classic MFL', href: 'https://www48.myfantasyleague.com/2026/home/74598?ups_barebones=1' }),
  site: Object.freeze({ label: 'Current UPS site', href: 'https://www48.myfantasyleague.com/2026/home/74598' }),
  discord: Object.freeze({ label: 'Discord', href: 'https://discord.com/channels/1057655884475531324' }),
  mobile: Object.freeze({ label: 'Mobile 2.0', href: 'https://ups-2027-beta.pages.dev/' }),
});
/** Pages of the league's MFL site for jobs still done there. The addresses are the ones in the league's own MFL menu, read 2026-12-24. */
export const MFL_PAGES = Object.freeze({
  lineup: Object.freeze({ label: 'Submit lineup', href: 'https://www48.myfantasyleague.com/2026/lineup?L=74598' }),
  addDrop: Object.freeze({ label: 'Add or drop players', href: 'https://www48.myfantasyleague.com/2026/add_drop?L=74598' }),
  trades: Object.freeze({ label: 'Trades', href: 'https://www48.myfantasyleague.com/2026/home/74598?MODULE=MESSAGE6=N' }),
  auction: Object.freeze({ label: 'Auction', href: 'https://www48.myfantasyleague.com/2026/options?L=74598&O=43' }),
  scoring: Object.freeze({ label: 'Live scoring', href: 'https://www48.myfantasyleague.com/2026/ajax_ls?L=74598' }),
  standings: Object.freeze({ label: 'Standings', href: 'https://www48.myfantasyleague.com/2026/standings?L=74598' }),
  rosters: Object.freeze({ label: 'Rosters', href: 'https://www48.myfantasyleague.com/2026/options?L=74598&O=07' }),
  moves: Object.freeze({ label: 'Transactions', href: 'https://www48.myfantasyleague.com/2026/options?L=74598&O=03' }),
  news: Object.freeze({ label: 'Player news', href: 'https://www48.myfantasyleague.com/2026/news_articles?L=74598&P=*' }),
  calendar: Object.freeze({ label: 'League calendar', href: 'https://www48.myfantasyleague.com/2026/options?L=74598&O=123' }),
  board: Object.freeze({ label: 'Message board', href: 'https://www48.myfantasyleague.com/2026/options?L=74598&O=28' }),
  polls: Object.freeze({ label: 'League polls', href: 'https://www48.myfantasyleague.com/2026/options?L=74598&O=69' }),
  franchise: Object.freeze({ label: 'Franchise information', href: 'https://www48.myfantasyleague.com/2026/options?L=74598&O=01' }),
  reports: Object.freeze({ label: 'All reports', href: 'https://www48.myfantasyleague.com/2026/all_reports?L=74598' }),
});
/** MFL's news stories about one player. */
export const leaguePlayerNews = (id) => `https://www48.myfantasyleague.com/2026/news_articles?L=74598&PLAYERS=${id}`;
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
