// Every address outside this site. League addresses live here, never in page code. scripts/lib/dist_manifest.mjs lists them exactly, and the build check
// refuses any other. The page asks none of them for data: a person clicks the links, and the browser shows the pictures.
export const LEAGUE_LINKS = Object.freeze({
  classic: Object.freeze({ label: 'Classic MFL', href: 'https://www48.myfantasyleague.com/2026/home/74598' }),
  mobile: Object.freeze({ label: 'Mobile 2.0', href: 'https://ups-2027-beta.pages.dev/' }),
});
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
