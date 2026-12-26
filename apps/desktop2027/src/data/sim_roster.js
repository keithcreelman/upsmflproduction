// Invented roster for the private simulated build. Not MFL records or a league-rules calculator.
const positions = ['QB','QB','QB','RB','RB','RB','RB','WR','WR','WR','WR','WR','TE','TE','PK','PN','DL','DL','DL','LB','LB','LB','LB','DB','DB','DB','DB','RB','WR','TE'];
export const YEARS = Object.freeze([2026, 2027, 2028]);
export const SAMPLE_ROSTER_MAX = 30;
export function sampleRoster(franchiseId) {
  const offset = Number(franchiseId) % 12;
  return positions.map((pos, i) => {
    const end = i < 18 ? 2026 : i < 25 ? 2027 : 2028;
    const salary = (i < 12 ? 8 + ((i + offset) % 7) * 3 : 3 + ((i + offset) % 5)) * 1000;
    return { id: i + 1, name: 'Sample Player ' + String.fromCharCode(65 + i % 26) + (i >= 26 ? '2' : ''), pos, end, tag: i < 2, salaries: YEARS.map(y => y <= end ? salary : null), cut: null };
  });
}
export function rosterSummary(rows) {
  return { count: rows.length, expiring: rows.filter(r => r.end === YEARS[0]).length, tagCandidates: rows.filter(r => r.tag).length };
}
export function salaryCommitments(rows, year) {
  const idx = YEARS.indexOf(year);
  if (idx < 0) return null;
  const active = rows.filter(r => r.end >= year);
  if (active.some(r => !Number.isFinite(r.salaries[idx]))) return null;
  return active.reduce((sum, r) => sum + r.salaries[idx], 0);
}
export function filterRoster(rows, { query = '', pos = 'all', term = 'all' } = {}) {
  return rows.filter(r => r.name.toLowerCase().includes(query.trim().toLowerCase()) &&
    (pos === 'all' || pos === r.pos) &&
    (term === 'all' || (term === 'expiring' && r.end === YEARS[0]) || (term === 'tag' && r.tag)));
}
