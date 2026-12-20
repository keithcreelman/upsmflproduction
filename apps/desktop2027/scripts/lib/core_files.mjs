// Writes the core (non-stamped) files of a full build: JavaScript, app.css, self-hosted fonts and index.html. Used by build.mjs and by the tests
// (which build into a temporary folder). Reads only files under apps/desktop2027; writes only into `dist`.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { assembleCss } from './app_css.mjs';
import { CSS_ORDER } from './dist_config.mjs';
import { walkFiles } from './finalize.mjs';

export function writeCoreFiles(root, dist) {
  const out = (rel, data) => { const p = join(dist, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); };
  const srcDir = join(root, 'src');
  // 1) JavaScript: every src/**/*.js except the classic boot script, copied unchanged under js/. The boot script sits at the root.
  for (const f of walkFiles(srcDir).filter((x) => x.endsWith('.js')).sort()) {
    const r = relative(srcDir, f).split(sep).join('/');
    if (r === 'boot.js') out('boot.js', readFileSync(f)); else out(`js/${r}`, readFileSync(f));
  }
  // 2) CSS: tokens (generated from the one token file) + fonts + base + components, in a fixed order (also used by the deploy check).
  for (const f of CSS_ORDER) if (!existsSync(join(srcDir, f))) throw new Error(`build: missing CSS file ${f}`);
  out('app.css', assembleCss((rel) => readFileSync(join(root, rel), 'utf8')));
  // 3) Fonts (self-hosted woff2 only). No identity manifest and no artwork: artwork may not ship before the artwork review passes.
  for (const f of readdirSync(join(root, 'fonts/woff2')).filter((n) => n.endsWith('.woff2') || n === 'OFL.txt')) out(`fonts/woff2/${f}`, readFileSync(join(root, 'fonts/woff2', f)));
  // 4) The page shell. Every generated page (phases, build, releases) carries the build ID, so those are made after the digest (finalizeDist).
  out('index.html', readFileSync(join(srcDir, 'index.html')));
}
