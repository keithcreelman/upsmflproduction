// A franchise's own color, read from its artwork once the picture is here. No color is chosen by hand: a team whose artwork has none, or has no artwork, keeps the
// plain rule. It is only ever a rule or an edge beside the team's name and mark, never text and never the one thing that tells two teams apart.
const SIZE = 32, BINS = 24, known = new Map(), classes = new Map(); let sheet = null;   // picture address -> color or null
function strongest(img) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE; const at = canvas.getContext('2d', { willReadFrequently: true }); at.drawImage(img, 0, 0, SIZE, SIZE);
  const { data } = at.getImageData(0, 0, SIZE, SIZE), bins = Array.from({ length: BINS }, () => [0, 0, 0, 0]); let seen = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = data.slice(i, i + 4); if (a < 128) continue; seen += 1;
    const top = Math.max(r, g, b), low = Math.min(r, g, b), range = top - low; if (range < 48) continue;   // black, white and gray are in every mark
    const hue = top === r ? ((g - b) / range + 6) % 6 : top === g ? (b - r) / range + 2 : (r - g) / range + 4, bin = bins[Math.floor((hue / 6) * BINS) % BINS], w = range / 255; bin[0] += w; bin[1] += r * w; bin[2] += g * w; bin[3] += b * w;
  }
  const best = bins.reduce((a, b) => (b[0] > a[0] ? b : a)); return best[0] < seen * 0.04 ? null : `rgb(${best.slice(1).map((v) => Math.round(v / best[0])).join(' ')})`;
}
/** One rule per color, in a sheet of the page's own: the site's security policy allows no inline style. */
const classFor = (color) => { if (!classes.has(color)) { classes.set(color, `is-team-${classes.size + 1}`); if (!sheet) { sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; } sheet.replaceSync([...classes].map(([c, name]) => `.${name}{--team:${c}}`).join('')); } return classes.get(color); };
/** Puts the color on `node` as --team, from the franchise mark inside it. */
export function withTeamColor(node) {
  const img = node.querySelector('.u-ident.is-art img'); if (!img) return node;
  const read = () => { if (!known.has(img.src)) { try { known.set(img.src, strongest(img)); } catch { known.set(img.src, null); } } const color = known.get(img.src); if (color) node.classList.add(classFor(color)); };
  if (known.has(img.src) || (img.complete && img.naturalWidth)) read(); else img.addEventListener('load', read, { once: true }); return node;
}
