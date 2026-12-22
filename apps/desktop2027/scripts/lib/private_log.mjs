// The private deploy log (kept outside this repository) and the drop limits. One line per event, machine readable:
//   - 2026-12-21T14:03:11Z | attempt | <commit> | <digest> | ups-desktop2-test | Claude | <note>
// Only "attempt" lines count toward the daily limit (an upload that fails midway still counts). "rollback" lines do not.
// Raised from 3 to 6 by the commissioner on 2026-12-22.
export const MAX_DROPS_PER_UTC_DAY = 6;
const LINE = /^- (\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})Z \| (attempt|deployed|rollback) \| ([0-9a-f]{40}) \| ([0-9a-f]{64}|-) \| ([a-z0-9-]+) \| ([A-Za-z]+) \|(.*)$/;
export function parseLog(text) {
  return String(text || '').split('\n').filter((l) => l.startsWith('- ')).map((l) => {
    const m = LINE.exec(l); if (!m) return null;
    return { date: m[1], time: m[2], kind: m[3], commit: m[4], digest: m[5], project: m[6], operator: m[7], note: m[8].trim() };
  }).filter(Boolean);
}
export const formatLine = (nowIso, kind, commit, digest, project, operator, note) => `- ${nowIso.slice(0, 19)}Z | ${kind} | ${commit} | ${digest || '-'} | ${project} | ${operator} | ${note}`;
export const dropsOnDay = (entries, utcDate) => entries.filter((e) => e.kind === 'attempt' && e.date === utcDate).length;
/** A first deploy is one with no earlier "deployed" line for this project. */
export const hasDeployed = (entries, project) => entries.some((e) => e.kind === 'deployed' && e.project === project);
export const hasDeployedFull = (entries, project) => entries.some((e) => e.kind === 'deployed' && e.project === project && /\bfull\b/.test(e.note));
export const lastDeployedCommit = (entries) => { const d = entries.filter((e) => e.kind === 'deployed'); return d.length ? d[d.length - 1].commit : null; };
