// Generates the player identity CSS variables from tokens/player-tokens.json: 32 NFL teams' header colors and the sizes only player pages and the Front Office use.
// Kept apart from ups-tokens.json, whose CSS must stay equal to the reviewed v0.1.5 file. An element gets a team's colors from data-nfl="NE".
const kebab = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const NAMES = ['from', 'to', 'text', 'muted', 'stripe', 'ring', 'avatar'];
const vars = (o, names = NAMES) => names.filter((n) => o[n]).map((n) => `--ups-nfl-${n}: ${o[n]};`).join(' ');
export function generatePlayerTokensCss(T) {
  const out = [`/* UPS player identity tokens v${T.version} — GENERATED from tokens/player-tokens.json by scripts/lib/player_tokens_css.mjs. Do not edit by hand. */`];
  out.push(`:root {\n${[...Object.entries(T.size).map(([k, v]) => `--ups-player-${kebab(k)}: ${v};`), ...Object.entries(T.office).map(([k, v]) => `--ups-office-${kebab(k)}: ${v};`), ...Object.entries(T.shell).map(([k, v]) => `--ups-shell-${kebab(k)}: ${v};`), '--ups-office-rail: 0px;', '--ups-office-top: 0px;', '--ups-shell-top: 0px;', '--ups-shell-room: 600px;', `--ups-player-glow: ${T.glow};`, `--ups-injury-bg: ${T.injury.bg};`, `--ups-injury-fg: ${T.injury.fg};`, `--ups-injury-out-bg: ${T.injury.outBg};`].map((l) => `  ${l}`).join('\n')}\n}`);
  // the four scoring categories: two blues above the starting line, two grays under it. Neither end is red: a poor week isn't an error.
  const split = (c) => Object.entries(c).map(([k, v]) => `--ups-split-${k}: ${v};`).join(' ');
  out.push(`:root { ${split(T.split.light)} }`, `.ups-theme-dark { ${split(T.split.dark)} }`, `@media (prefers-color-scheme: dark) { :root:not([class*="ups-theme-"]) { ${split(T.split.dark)} } }`, `.ups-theme-hc { ${split(T.split.highContrast)} }`);
  // how much an opponent gives up: teal for the generous two fifths, orange for the stingy two, no color for the middle. Neither is a contract color or an error's red.
  const matchup = (c) => Object.entries(c).map(([k, v]) => `--ups-matchup-${k}: ${v};`).join(' ');
  out.push(`:root { ${matchup(T.matchup.light)} }`, `.ups-theme-dark { ${matchup(T.matchup.dark)} }`, `@media (prefers-color-scheme: dark) { :root:not([class*="ups-theme-"]) { ${matchup(T.matchup.dark)} } }`, `.ups-theme-hc { ${matchup(T.matchup.highContrast)} }`);
  const teams = [['', T.none], ...Object.entries(T.teams)];
  const rule = (scope, code, colors) => `${scope}[data-nfl${code ? `="${code}"` : ''}] { ${vars(colors)} }`;
  for (const [code, c] of teams) out.push(rule('', code, c.light));
  for (const [code, c] of teams) out.push(rule('.ups-theme-dark ', code, c.dark));
  out.push(`@media (prefers-color-scheme: dark) {\n${teams.map(([code, c]) => `  ${rule(':root:not([class*="ups-theme-"]) ', code, c.dark)}`).join('\n')}\n}`);
  // High contrast: white on black everywhere; the team stays in the stripe and the name of the team in words
  out.push(`.ups-theme-hc [data-nfl][data-nfl] { ${vars(T.highContrast)} }`);
  return out.join('\n') + '\n';
}
