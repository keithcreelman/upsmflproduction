import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const walk = (d) => fs.readdirSync(d).flatMap((n) => { const p = path.join(d, n); return fs.statSync(p).isDirectory() ? walk(p) : [p]; });
export const srcFiles = (ext) => walk(path.join(APP, 'src')).filter((f) => f.endsWith(ext));
export const read = (f) => fs.readFileSync(f, 'utf8');
export const rel = (f) => path.relative(APP, f);
/** The generated token CSS, parsed into { base, dark, light, hc } maps of --ups-* name -> raw value. */
export async function tokenMaps() {
  const { generateTokensCss } = await import('../../scripts/lib/tokens_css.mjs');
  const T = JSON.parse(read(path.join(APP, 'tokens/ups-tokens.json')));
  const css = generateTokensCss(T);
  const blocks = {};
  const re = /(^|\n)([^\n{@][^\n{]*)\{\n([\s\S]*?)\n\}/g;
  let m;
  while ((m = re.exec(css))) { const sel = m[2].trim(); (blocks[sel] = blocks[sel] || {}); for (const l of m[3].split('\n')) { const x = /^\s*(--ups-[a-z0-9-]+):\s*(.*?);\s*$/.exec(l); if (x) blocks[sel][x[1]] = x[2]; } }
  return { css, blocks, T };
}
/** The generated player identity CSS (NFL team colors and player page sizes). */
export async function playerTokenCss() {
  const { generatePlayerTokensCss } = await import('../../scripts/lib/player_tokens_css.mjs');
  return generatePlayerTokensCss(JSON.parse(read(path.join(APP, 'tokens/player-tokens.json'))));
}
