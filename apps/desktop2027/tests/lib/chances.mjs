// Team totals for a made-up copy of the statistics, so a test's 0.0 weeks and shares have what the real copy has: every NFL team's own total, a place a week.
/** each(team, week) -> [targets, catches, air yards, rushes, rushes inside the 20], or null for a box score that isn't on file. on: { id: [[week, team]] }. */
export function withChances(book, { teams = ['AAA', 'BBB'], each = () => [30, 20, 200, 25, 3], on = {}, past = {} } = {}) {
  const s = book.seasons[book.season]; if (!s) return book;
  const weeks = Array.from({ length: s.through }, (_, i) => i + 1);
  s.games ??= weeks.map((w) => [w, teams[0], teams[1], 20, 10]);
  return { ...book, team_chances: { season: book.season, through: s.through, fields: ['targets', 'receptions', 'receiving_air_yards', 'rush_att', 'rush_in20'], weeks: Object.fromEntries(teams.map((t) => [t, weeks.map((w) => each(t, w))])), on, past: { ...Object.fromEntries(Object.keys(book.seasons).filter((y) => Number(y) !== book.season).map((y) => [y, []])), ...past } } };
}
