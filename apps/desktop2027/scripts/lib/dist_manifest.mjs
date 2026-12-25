// What a built folder may contain, and how its digest is made. Shared by the build and by deploy_private.mjs, which re-derives
// everything from the files and trusts nothing in the manifest.
import { createHash } from 'node:crypto';
export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
/** Files that carry the build ID, so they cannot be part of the digest the ID is made from. They are still listed in MANIFEST.sha256. */
export const isStamped = (p) => p === 'build.json' || p === 'build-info.js' || p === 'MANIFEST.sha256' || p === 'phases/index.html' || p === 'build/index.html' || p.startsWith('releases/');
/** The artifact digest: SHA-256 over the sorted "hash  path" lines of every non-stamped file. */
export function digestOf(files) {
  const lines = files.filter((f) => !isStamped(f.path)).slice().sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)).map((f) => `${f.sha256}  ${f.path}`);
  return sha256(lines.join('\n') + '\n');
}
/** The exact set of paths a full build may contain. Anything else (an image, a map, a .env, a second site) is refused. */
export const FULL_ALLOWED = Object.freeze([
  /^index\.html$/, /^boot\.js$/, /^app\.css$/, /^build-info\.js$/, /^build\.json$/, /^MANIFEST\.sha256$/, /^_headers$/, /^robots\.txt$/,
  /^phases\/index\.html$/, /^build\/index\.html$/, /^releases\/index\.html$/, /^releases\/[a-z0-9.-]+\/(index\.html|release\.json)$/,
  /^fonts\/woff2\/[A-Za-z0-9_.-]+\.woff2$/, /^fonts\/woff2\/OFL\.txt$/, /^js\/[A-Za-z0-9_/-]+\.js$/,
]);
/** The content-free placeholder: one page, the headers, the robots file and its stamp. */
export const PLACEHOLDER_ALLOWED = Object.freeze([/^index\.html$/, /^build\.json$/, /^MANIFEST\.sha256$/, /^_headers$/, /^robots\.txt$/]);
export const isAllowed = (rel, kind) => (kind === 'placeholder' ? PLACEHOLDER_ALLOWED : FULL_ALLOWED).some((re) => re.test(rel));
/** Parses MANIFEST.sha256 ("hash  path" lines) into [{sha256, path}], or throws on a malformed line. */
export function parseManifest(text) {
  return text.split('\n').filter(Boolean).map((l) => { const m = /^([0-9a-f]{64}) {2}(\S.*)$/.exec(l); if (!m) throw new Error(`malformed manifest line: ${l.slice(0, 80)}`); return { sha256: m[1], path: m[2] }; });
}
// Links a person clicks (the two league sites, the MFL pages for jobs still done there and five pages about a player) and the three kinds of picture. The page asks them for no data, and only the
// signed-in private build may show the pictures (HOSTED_CSP). Exactly these, in exactly this file.
export const CLICKABLE_LINKS = Object.freeze({ 'js/data/league_links.js': Object.freeze(['https://www48.myfantasyleague.com/${season}/home/74598', 'https://ups-2027-beta.pages.dev/',
  'https://www48.myfantasyleague.com/${season}/lineup?L=74598', 'https://www48.myfantasyleague.com/${season}/add_drop?L=74598', 'https://www48.myfantasyleague.com/${season}/home/74598?MODULE=MESSAGE6=N', 'https://www48.myfantasyleague.com/${season}/options?L=74598&O=43', 'https://www48.myfantasyleague.com/${season}/ajax_ls?L=74598', 'https://www48.myfantasyleague.com/${season}/standings?L=74598', 'https://www48.myfantasyleague.com/${season}/options?L=74598&O=07', 'https://www48.myfantasyleague.com/${season}/options?L=74598&O=03', 'https://www48.myfantasyleague.com/${season}/news_articles?L=74598&P=*', 'https://www48.myfantasyleague.com/${season}/options?L=74598&O=123', 'https://www48.myfantasyleague.com/${season}/options?L=74598&O=28', 'https://www48.myfantasyleague.com/${season}/options?L=74598&O=69', 'https://www48.myfantasyleague.com/${season}/options?L=74598&O=01', 'https://www48.myfantasyleague.com/${season}/all_reports?L=74598',
  'https://www48.myfantasyleague.com/${season}/news_articles?L=74598&PLAYERS=${id}',
  'https://www48.myfantasyleague.com/${season}/player?L=74598&P=${id}', 'https://www.espn.com/nfl/player/_/id/${id}', 'https://x.com/${name}', 'https://www.youtube.com/results?search_query=${words}',
  'https://a.espncdn.com/i/headshots/nfl/players/full/${id}.png', 'https://www48.myfantasyleague.com/player_photos_2014/${id}_thumb.jpg', 'https://a.espncdn.com/i/teamlogos/nfl/500/${logo}.png',
  'https://www48.myfantasyleague.com/${season}/home/74598?ups_barebones=1', 'https://discord.com/channels/1057655884475531324']) });
