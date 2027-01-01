// Rule votes as the league server gives them (GET /api/hall/proposals), read strictly. This site's door doesn't pass that read yet.
// While a vote is open its counts, and anything about who has voted, are dropped here: the page never holds them. Names are never read, open or closed.
const list = (v) => { if (!Array.isArray(v)) throw Error('not a list'); return v; }, text = (v) => (typeof v === 'string' ? v : ''), num = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
/** Earlier first; one with no time goes last (or first, when the order is turned round). */
const sooner = (a, b) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a - b);
const time = (v) => { const t = typeof v === 'string' && v ? Date.parse(v) : NaN; return Number.isFinite(t) ? t : null; };
/** The three answers the server takes. */
export const CHOICES = Object.freeze([['yes', 'Yes'], ['no', 'No'], ['abstain', 'Abstain']]);
const RESULTS = Object.freeze({ passed: 'Passed', rejected: 'Didn’t pass', closed: 'Closed, no result recorded' });
function counts(p) {
  let v = null; try { v = typeof p.final_tally_json === 'string' ? JSON.parse(p.final_tally_json) : p.final_tally_json; } catch { /* no count */ }
  const c = v?.vote ?? v ?? p.tally?.vote, out = c && { yes: num(c.yes), no: num(c.no), abstain: num(c.abstain) };
  return out && Object.values(out).every((x) => x !== null) ? out : null;
}
/** -> [{ id, title, short, text, closes, open, result, counts }], open ones first, soonest to close first. Drafts and things that aren't votes are left out. */
export function readVotes(body) {
  if (!body || body.ok !== true) throw Error('no answer');
  return list(body.proposals).filter((p) => p.type === 'vote' && (p.status === 'open' || p.status in RESULTS)).map((p) => {
    const open = p.status === 'open'; if (!/^[\w-]{1,80}$/.test(String(p.id ?? '')) || !text(p.title)) throw Error('a vote that can’t be read');
    return Object.freeze({ id: String(p.id), title: p.title, short: text(p.tldr), text: text(p.body_md), closes: time(p.deadline_utc), closed: time(p.closed_at_utc), open, result: open ? null : RESULTS[p.status], counts: open ? null : counts(p) });
  }).sort((a, b) => Number(b.open) - Number(a.open) || (a.open ? sooner(a.closes, b.closes) : sooner(b.closed, a.closed)));
}
/** Why this vote can't be cast now, or null. vote.closes is the server's deadline; the server decides again. */
export function whyNotVote(vote, choice, { now, team, viewing, practice = false }) {
  if (!practice) { if (!team) return 'Sign in to vote.'; if (viewing !== team) return 'You’re looking at another team. Go back to your own to vote.'; if (!vote.open) return 'This vote is over.'; if (vote.closes === null) return 'This vote has no closing time, so it can’t be checked. Ask the commissioner.'; if (now >= vote.closes) return 'Voting has closed.'; }
  return CHOICES.some(([v]) => v === choice) ? null : 'Choose an answer.';
}
