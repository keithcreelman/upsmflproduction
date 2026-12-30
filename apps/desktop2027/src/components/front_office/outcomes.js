// Waiting and just happened, at the top of Activity & History: what was sent on this visit and how it ended, what the commissioner is holding, and the newest moves the league has recorded for this team. Nothing sent is shown to anybody but the person who sent it.
import { h } from '../../lib/dom.js';
import { mine } from '../../core/whose.js';
import { dayLabel, easternDay } from '../../data/cap_team.js';
import { timeLabel, moneyExact } from '../../format/index.js';
import { onOutcome } from '../kit/outcome_news.js';
import { pending } from '../../live/pending.js';
import { contractLog, CONTRACT_KINDS } from './contract_log_view.js';
import { notMine } from './plan_panel.js';
import { small, Tag, NameLink } from './desk.js';
import { ActionTag, actionKey } from './action_tag.js';

export const WORDS = Object.freeze({ confirmed: ['Completed', 'is-open'], not_confirmed: ['Pending', 'is-off'], not_made: ['Didn’t happen', 'is-closed'], let_go: ['Not known', 'is-off'], refused: ['Failed', 'is-closed'], held: ['Held for the commissioner', 'is-soon'] });
/** Which contract action a sent request was, from the title its window had. */
const KIND_OF = [['mym', /^MYM/], ['restructure', /^Restructure/], ['tag', /^Tag /], ['extend', /^(Extend|Extension)/], ['option', /option/i]];
let drawn = null;
const sent = new Map(), MOST = 20, NEWEST = 4;   // kept for this visit only, one list for each person
/** An action window ended. A send that is switched off sent nothing, so it isn't an outcome. */
onOutcome(({ title, outcome, message, lines, at, sendId }) => { if (!WORDS[outcome]) return; const key = mine('sent'), list = sent.get(key) ?? []; list.unshift({ title, outcome, message, lines, at, sendId }); sent.set(key, list.slice(0, MOST)); drawn?.(); });
export const sentHere = () => sent.get(mine('sent')) ?? [];
/** One send as it stands now: MFL may have shown since then how an unclear one ended. */
const ENDED = { completed: ['confirmed', 'MFL shows it now.'], not_made: ['not_made', 'MFL still showed it as it was at two later checks, so it can be sent again.'], let_go: ['let_go', 'He is on another team now, so it isn’t followed anymore. Nothing says it went through.'] };
const standsNow = (d, s) => { const end = s.outcome === 'not_confirmed' && s.sendId ? ENDED[pending.fate(d.me, s.sendId)] : null; return end ? { ...s, outcome: end[0], message: end[1] } : s; };

/** word: the state in a few words, or a label already made. */
const row = (word, tone, title, lines, side = null) => h('li', null, typeof word === 'string' ? Tag(word, tone) : word, h('div', { class: 'fo-entry' }, h('strong', null, title), lines.filter(Boolean).map((t) => h('span', { class: 'muted' }, t))), side);
/** What a person sent on this visit, newest first. A move without a clear answer is never sent again from here. */
const Sent = (s) => { const [word, tone] = WORDS[s.outcome], at = timeLabel(s.at), kind = KIND_OF.find(([, re]) => re.test(s.title))?.[0], stage = { confirmed: 'done', not_confirmed: 'sent', held: 'sent' }[s.outcome]; return row(kind && stage ? ActionTag(kind, stage, word) : word, tone, s.title, [`${s.outcome === 'refused' ? 'Refused' : 'Sent'} at ${at}. ${s.message ?? ''}`, s.outcome === 'not_confirmed' ? 'It can’t be sent again until MFL shows how it ended.' : s.outcome === 'refused' ? 'Nothing was changed on MFL.' : null],
  s.lines?.length ? h('details', { class: 'fo-how' }, h('summary', null, s.outcome === 'confirmed' ? 'Receipt' : 'Details'), s.lines.map((t) => h('p', null, t))) : null); };
/** One line that opens. It starts open when something is waiting on the owner or was sent on this visit. */
export function Outcomes(d) {
  const box = h('details', { class: 'fo-outcomes', id: 'fo-outcomes' }), fill = (first) => { const { count, waiting, body } = Listed(d); if (first ? waiting : true) box.open = waiting || box.open; box.replaceChildren(h('summary', null, h('strong', null, 'Waiting and recent'), small(` ${count}`)), ...body.filter(Boolean)); };
  drawn = () => { if (box.isConnected) fill(false); }; fill(true); return box;
}
function Listed(d) {
  const other = notMine(d), { season } = d.team, log = contractLog(d);
  const newest = (log?.rows ?? []).filter((r) => r.team === d.me && !r.void).sort((a, b) => b.at - a.at).slice(0, NEWEST);
  const here = other ? [] : sentHere().map((s) => standsNow(d, s)), unsure = here.filter((x) => x.outcome === 'not_confirmed').length;
  const count = [unsure ? `${unsure} pending` : null, here.length - unsure ? `${here.length - unsure} finished on this visit` : null, newest.length ? `${newest.length} newest on the record` : null].filter(Boolean).join(', ') || 'nothing';
  return { count, waiting: here.length > 0, body: [h('ul', { class: 'fo-list' },
    here.map(Sent),
    other ? null : row('Held for the commissioner', null, 'Not known here', ['This page can’t read what the commissioner is holding yet. It doesn’t mean nothing is held.']),
    newest.map((r) => row(actionKey(r.kind) ? ActionTag(r.kind, 'done') : 'Completed', 'is-open', h('span', null, `${CONTRACT_KINDS[r.kind] ?? 'Contract move'}: `, NameLink(d, r.player, d.nameOf(r.player))), [`${r.more?.noTime ? '' : `${dayLabel(easternDay(r.at))}. `}${r.now?.years?.length ? `${r.now.years.map((v, i) => `${moneyExact(v)} in ${season + i}`).join(', ')}.` : ''}`]))),
  !newest.length ? h('p', { class: 'muted' }, log ? `No contract move of this team is on the ${season} record.` : 'The league’s contract record isn’t available here.') : null,
  other || here.length ? null : h('p', { class: 'muted' }, 'You haven’t sent anything on this visit. What you send, refusals included, shows here until you close the page; the league’s record keeps what was applied.')] };
}
