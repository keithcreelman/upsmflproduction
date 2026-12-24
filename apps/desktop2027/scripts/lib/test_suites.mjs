// Every part of the full test run, in one list: scripts/test_all.mjs runs it and the upload gate (validTestRecord) needs a pass from each one.
// [label, file in tests/browser, node test options]. A suite in parts: the last part runs every test the others don't name, so none can be missed.
const parts = (label, file, names) => [...names.map((n) => [`${label}, ${n}`, file, [`--test-name-pattern=${n}`]]), [`${label}, the rest`, file, [`--test-skip-pattern=${names.join('|')}`]]];
export const BROWSER_SUITES = Object.freeze([
  ...parts('behavior', 'behavior', ['^(?:Front Office|Players|Statistics)', '^(?:Research|Market)', '^(?:Game Day|Rookie Draft|Auctions)', '^(?:widths|preferences|Home)']),
  ...parts('axe', 'a11y', [' in dark$', ' in light$']), ['WebKit phone emulation', 'phone', []], ['local standings preview', 'standings_local', []], ['every page, every theme', 'pages_real', []],
  ['Game Day and League', 'game_day_league', []], ['Home, League history and UPS Center', 'home_league_center', []], ['Game Day screens', 'game_day_screens', []], ['Playoffs', 'playoffs', []], ['Rookie Draft', 'rookie_draft', []], ['Statistics', 'statistics', []], ['Players and Market', 'players_market', []], ['player page', 'player_page', []], ['connected site', 'connected', []], ['simulated transactions', 'transactions_sim', []], ['alerts', 'alerts', []], ['owner privacy', 'qa_access', []]]);
export const REQUIRED_LABELS = Object.freeze(['offline tests', 'build', ...BROWSER_SUITES.map(([label]) => `browser: ${label}`)]);
