// A player's part of his NFL team's chances, once, for every page: targets, catches, air yards, rushes, and rushes inside the 20. The only file that divides by a team's total. Pure data.
// The rules are the reporting register's (metric governance, December 30, 2026):
//   a share is the sum of his chances over the sum of his team's, in the games he played (games.js). It is never an average of weekly percentages.
//   a team's total stands alone, by team and week (team_chances in the saved copy). It is never read from a player's line, so a game in which he had none still counts his team's.
//   his team is looked up week by week. A game with no line needs his team that week settled from the record; when it isn't, he has no share. Nobody guesses a team.
//   a game whose statistics are missing is left out of both sides.
// Unknown stays null, never 0.

/** The fewest team rushes inside the 20 a percent is shown for, about five games. Under it even a half share could be far off, so a page gives the two counts and no percent. */
export const TEAM_LEAST = 20;
export const SHARE_NOTE = 'His chances over his NFL team’s, in every game he played. A game in which he had none still counts his team’s, and after a trade each game uses the team he was on that week.';
export const NO_SHARE = 'He had a game with no statistic, and the NFL team he was on that week isn’t settled. So there is no share.';
const FIELDS = ['targets', 'receptions', 'receiving_air_yards', 'rush_att', 'rush_in20'], ZONE = 'rush_in20', PREFIX = 'share_';
/** The name a share has beside a player's sums: share_targets. */
export const shareKey = (field) => PREFIX + field;
export const isShare = (key) => key.startsWith(PREFIX);
/** What the saved copy calls a team's total on a player's own line. Only a finished season with nothing to correct is read from it, and only here. */
const OLD = { team_targets: 'targets', team_receptions: 'receptions', team_rec_air_yards: 'receiving_air_yards', team_rush_att: 'rush_att' };
export const isTeamTotal = (key) => Object.hasOwn(OLD, key);
/** The names of a position's sums, a share in the place of each team total. */
export const sumNames = (fields) => fields.map((k) => (isTeamTotal(k) ? shareKey(OLD[k]) : k));
const pair = (field, his, team) => Object.freeze({ his, team, share: team >= (field === ZONE ? TEAM_LEAST : 1) ? (100 * his) / team : null });
const known = (v) => typeof v === 'number' && Number.isFinite(v), rushes = (pos) => pos === 'QB' || pos === 'RB';
/** The saved copy leaves the zeros at the end of a line off, so a place past the end is a recorded zero, not an unknown. */
const at = (line, i) => (i < line.length ? line[i] : 0);

const kept = new WeakMap();
function filed(book) {
  if (!kept.has(book)) {
    const t = book.team_chances, z = book.red_zone, s = book.seasons?.[book.season], ok = t && t.season === book.season && t.fields.join() === FIELDS.join(), full = new Set();
    if (ok && s) for (let w = 1; w <= Math.min(t.through, s.through); w += 1) { const played = (s.games ?? []).filter((g) => g[0] === w && g.length === 5).flatMap((g) => [g[1], g[2]]); if (played.length && played.every((team) => t.weeks[team]?.[w - 1])) full.add(w); }
    kept.set(book, { weeks: ok ? t.weeks : {}, on: new Map(Object.entries(ok ? t.on : {}).map(([id, list]) => [id, new Map(list)])), full,
      zone: new Map((z?.season === book.season ? z.players : []).map(([id, weeks]) => [String(id), new Map(weeks.map((w) => [w[0], at(w, z.fields.indexOf('in20') + 1)]))])),
      past: new Map(Object.entries(ok ? t.past : {}).map(([year, rows]) => [year, new Map(rows.map((r) => [String(r[0]), r]))])), pastZone: new Map() });
  }
  return kept.get(book);
}
/** Is the box score on file that would have named him? A 0.0 with no line is read as no production only then. When his team that week isn't settled, every team that played must be on file. */
export const boxOnFile = (book, id, week) => { const f = filed(book); return Boolean(f.on.get(id)?.has(week)) || f.full.has(week); };

/**
 * His chances and his team's this season: { targets: { his, team, share }, ... }, or null when they aren't known. share: percent.
 * lines: Map(week -> { team, sums }), his box scores. weeks: the games they are for (played, and those with no statistic).
 */
export function chancesNow(book, id, pos, lines, weeks) {
  const f = filed(book), sums = new Map(), zone = f.zone.get(id), fields = FIELDS.filter((k) => (k === ZONE ? rushes(pos) : book.fields[pos]?.includes(k)));
  for (const w of weeks) {
    const line = lines.get(w) ?? null, total = f.weeks[line ? line.team : f.on.get(id)?.get(w)]?.[w - 1]; if (!total) return null;
    FIELDS.forEach((k, i) => {
      if (!fields.includes(k)) return; const his = !line ? 0 : k === ZONE ? zone?.get(w) : line.sums[k];
      const so = sums.get(k) ?? [0, 0]; sums.set(k, known(his) && known(total[i]) && so[0] !== null ? [so[0] + his, so[1] + total[i]] : [null, null]);
    });
  }
  const out = Object.fromEntries([...sums].filter(([, [his]]) => his !== null).map(([k, [his, team]]) => [k, pair(k, Math.round(his * 10) / 10, team)])); return Object.keys(out).length ? Object.freeze(out) : null;
}
/** The same for a finished season, kept as sums. fields: the names of his saved sums. saved: the sums, or null when he has no box score. */
export function chancesPast(book, season, id, pos, fields, saved) {
  const f = filed(book), row = f.past.get(String(season))?.get(id); if (!f.past.has(String(season)) || !saved || row?.length === 1) return null;
  const out = {}, has = (k) => (k === ZONE ? rushes(pos) : fields.includes(k));
  if (row) FIELDS.forEach((k, i) => { const his = row[2 + i], team = row[7 + i]; if (has(k) && known(his) && known(team)) out[k] = pair(k, his, team); });
  else {
    fields.forEach((k, i) => { if (isTeamTotal(k)) out[OLD[k]] = pair(OLD[k], at(saved, fields.indexOf(OLD[k])), at(saved, i)); });
    if (!f.pastZone.has(season)) f.pastZone.set(season, new Map((book.red_zone?.past?.[season] ?? []).map((r) => [String(r[0]), r])));
    const z = f.pastZone.get(season).get(id), sum = (k) => at(z, book.red_zone.fields.indexOf(k) + 2); if (z && has(ZONE)) out[ZONE] = pair(ZONE, sum('in20'), sum('team20'));
  }
  return Object.keys(out).length ? Object.freeze(out) : null;
}
/** The percents by name, to stand beside a player's sums. */
export const shareSums = (chances) => Object.fromEntries(Object.entries(chances ?? {}).map(([k, c]) => [shareKey(k), c.share]));
/** One week's shares from that week's line, for a game log: {} when the team's total isn't on file. */
export const weekShares = (book, id, pos, week, team, sums) => shareSums(chancesNow(book, id, pos, new Map([[week, { team, sums }]]), [week]));
