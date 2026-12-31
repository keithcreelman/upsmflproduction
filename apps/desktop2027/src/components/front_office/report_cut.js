// What a cut would cost and why, for one contract: the contract, the rule, the steps, each season it touches and what waiting changes (R-11, approved December 31, 2026).
// Every amount is the app's own (contract_report.js). The statistics period never changes any of it. A cut itself is planned or sent only from his contract options, with the live MFL confirmation there.
import { h } from '../../lib/dom.js';
import { cutFacts, cutSteps, CUT_RULES, CUT_WORDS } from '../../data/contract_report.js';
import { openDialog } from '../dialog/dialog.js';
import { openDecision } from './decision.js';
import { cutState } from './price_state.js';
import { leagueAnswer } from '../../data/league_answers.js';
import { roomGained } from './report_columns.js';
import { small, table, usd } from './desk.js';

const plus = (v) => (v == null ? 'Not known' : v ? `${v > 0 ? '+' : '−'}${usd(Math.abs(v))}` : usd(0)), price = (v) => (v == null ? 'Not known' : v ? usd(v) : 'Free');
export function openCut(d, r, opener) {
  const Y = d.team.season, N = d.next, c = r.contract, k = cutFacts(r, d.terms(r.id), Y), steps = cutSteps(r, d.snapshot.transactions?.rows, d.index.through, Y), { cut } = r, waits = !k.ends && !d.E.cur;
  const later = waits && r.status !== 'taxi' ? d.withMoves([{ k: 'cut', id: r.id, at: 'end' }]) : null, gain = later && !d.none.items.length ? roomGained(later, d.none) : null;
  const worked = steps ? [[`75% of ${usd(c.tcv)}`, usd(steps.guarantee)], ...(steps.prior ? [[`Earned before ${Y}`, `−${usd(steps.prior)}`]] : []), [`Earned in ${Y}: ${steps.done} of ${steps.of} weeks of ${usd(c.currentSalary)}`, `−${usd(steps.now)}`], [h('b', null, k.today ? 'Penalty today' : 'Penalty today: he has earned more than the guarantee'), h('b', null, price(k.today))]] : null;
  const { snapshot, me } = d, options = () => openDecision(snapshot, me, r.id, opener, 'cut');
  const seasons = k.years.filter((y, i) => y.released || y.penalty || y.penalty === null || i === 0), body = [
    h('p', { class: 'rp-deal' }, h('b', null, r.words ?? 'Type not recorded'), `. ${c.term ? `${c.term === 1 ? 'One year' : `${c.term} years`}, ` : ''}${r.years.length === 1 ? `ends ${r.end}` : `through ${r.end}`}. Total ${c.tcv == null ? 'not known' : usd(c.tcv)}. AAV on record: ${c.aavSegments?.length ? c.aavSegments.map(usd).join(', then ') : 'not known'}.`, h('br'), r.years.map((v, i) => `${Y + i} ${usd(v)}`).join(', '), '.'),
    h('h4', null, 'The rule'), h('p', null, CUT_RULES[cut.rule] ?? cut.why ?? 'Not known.'), worked ? table('How the penalty is worked out', [['Step', 'l'], 'Amount'], worked) : h('p', null, h('b', null, price(k.today)), ' today.', cut.rule === 'guarantee' && cut.guaranteed != null ? small(` ${usd(cut.guaranteed)} is guaranteed and ${usd(cut.earned)} is earned.`) : null),
    h('h4', null, 'By season, if he is cut today'), table('What each season gains or loses', [['Season', 'l'], 'Salary removed', 'Penalty', 'Net cap'], seasons.map((y) => [String(y.season), usd(y.released), y.penalty === null ? 'Not known' : y.penalty ? `−${usd(y.penalty)}` : usd(0), h('b', null, plus(y.net))])),
    r.status === 'ir' ? h('p', { class: 'muted' }, `On injured reserve, half his ${Y} salary counts, so half comes off.`) : r.status === 'taxi' ? h('p', { class: 'muted' }, 'A taxi salary doesn’t count, so nothing comes off.') : null,
    h('h4', null, 'If you wait'), table('What the same cut costs on later dates', [['Cut him', 'l'], 'Penalty', `${N} net cap`], [['Today', price(k.today), plus(k.years.find((y) => y.season === N)?.net ?? (d.E.cur ? k.years[0]?.net : null))], ...(k.ends ? [[`After ${Y} ends`, '–', 'Contract ends, no cut needed']] : waits ? [['After Week 17', k.unsettled ? CUT_WORDS.between : price(k.end), 'No cuts until contracts roll over'], ['After contracts roll over, in March', price(k.rollover), r.status === 'taxi' ? 'His salary doesn’t count' : gain == null ? 'Not known' : plus(gain)]] : [])], { stack: true }),
    h('p', { class: 'muted' }, `${cutState(d.me, r) || (leagueAnswer(d.me, 'cutPrices') ? 'The penalty is the league’s own price.' : 'The penalty is worked out by the UPS rules. It isn’t yet the league’s own price.')} As of the last finished week, Week ${d.index.through}. ${k.chargedTo ? `A cut today is charged to ${k.chargedTo}.` : 'Which season a cut today is charged to isn’t known.'} ${CUT_WORDS.rounding}`)];
  return openDialog({ title: `If you cut ${r.name}`, size: 'large', returnFocus: opener, body: h('div', { class: 'fo-real rp-window' }, body), actions: [{ label: 'Close', reason: 'cancel' }, { label: 'Plan or make a cut', variant: 'pri', reason: 'go', onClick: () => { setTimeout(options); } }] });
}
