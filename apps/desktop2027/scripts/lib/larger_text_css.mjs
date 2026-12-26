// "Larger text" (R12 T5, settings board 7): [data-ups-text="larger"] raises every size words are set in, from the same token file, so the two can't drift apart.
// Reading sizes grow the most; the biggest display sizes are large already and stay. Kept apart from tokens_css.mjs, whose output must stay equal to the reviewed file.
const kebab = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
export const READING = 1.15, HEADINGS = 1.1, LARGE_FROM = 34;
const half = (n) => Math.round(n * 2) / 2;
/** css: the generated token CSS. -> the names to raise and by how much, read from its :root block. */
export function largerSizes(css) {
  const root = css.slice(css.indexOf(':root {'), css.indexOf('\n}', css.indexOf(':root {'))), out = [];
  for (const [, name, size] of root.matchAll(/^\s*(--ups-(?:size|display|header|pos-chip-font|fold)[a-z0-9-]*):\s*([0-9.]+)px;/gm)) {
    if (/^--ups-(?:header|fold)/.test(name) && !/-(?:text|mark)$/.test(name)) continue;   // heights and gaps are not text
    const by = /^--ups-display|-mark$/.test(name) ? HEADINGS : READING, n = Number(size); if (n >= LARGE_FROM) continue;
    out.push([name, half(n * by)]);
  }
  return out;
}
export function generateLargerTextCss(css, player) {
  const more = Object.entries({ ...player.size, ...player.office }).filter(([k, v]) => /^(hero-?line|heroLine|sectionTitle|number|barName|barNameSmall|cardName|barFigure|barFigureSmall)$/.test(k) && /^[\d.]+px$/.test(v)).map(([k, v]) => [`--ups-${k in player.size ? 'player' : 'office'}-${kebab(k)}`, half(parseFloat(v) * HEADINGS)]);
  for (const k of ['pageTitleSmall', 'menuTitle']) more.push([`--ups-shell-${kebab(k)}`, half(parseFloat(player.shell[k]) * HEADINGS)]);
  return `/* Larger text: made from the tokens by scripts/lib/larger_text_css.mjs */\n[data-ups-text="larger"] {\n${[...largerSizes(css), ...more].map(([k, v]) => `  ${k}: ${v}px;`).join('\n')}\n}\n`;
}
