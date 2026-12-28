// Waiting and just happened, at the top of Contract Actions: a tag that is chosen and not locked, what was sent on this visit and how it ended, what the
// commissioner is holding, and the newest moves the league has recorded for this team. Nothing sent is shown to anybody but the person who sent it.
import { h } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { mine } from '../../core/whose.js';
import { dayLabel, easternDay } from '../../data/cap_team.js';
import { tagChoices } from '../../data/tag_choice.js';
import { timeLabel, moneyExact, plural } from '../../format/index.js';
import { sectionHref } from '../kit/kit.js';
import { onOutcome } from '../kit/outcome_news.js';
import { contractLog, CONTRACT_KINDS } from './contract_log_view.js';
import { notMine } from './plan_panel.js';
import { small, Tag, Go, NameLink } from './desk.js';
import { ActionTag, actionKey } from './action_tag.js';

export const WORDS = Object.freeze({ confirmed: ['Applied', 'is-open'], not_confirmed: ['Not confirmed', 'is-off'], refused: ['Not changed', 'is-closed'], held: ['Held for the commissioner', 'is-soon'] });
/** Which contract action a sent request was, from the title its window had. */
const KIND_OF = [['mym', /^MYM/], ['restructure', /^Restructure/], ['tag', /^Tag /], ['extend', /^(Extend|Extension)/], ['option', /option/i]];
let drawn = null;
const sent = new Map(), MOST = 20, NEWEST = 4;   // kept for this visit only, one list for each person
/** An action window ended. A send that is switched off sent nothing, so it isn't an outcome. */
onOutcome(({ title, outcome, message, lines, at }) => { if (!WORDS[outcome]) return; const key = mine('sent'), list = sent.get(key) ?? []; list.unshift({ title, outcome, message, lines, at }); sent.set(key, list.slice(0, MOST)); drawn?.(); });
export const sentHere = () => sent.get(mine('sent')) ?? [];

/** word: the state in a few words, or a label already made. */
const row = (word, tone, title, lines, side = null) => h('li', null, typeof word === 'string' ? Tag(word, tone) : word, h('div', { class: 'fo-entry' }, h('strong', null, title), lines.filter(Boolean).map((t) => h('span', { class: 'muted' }, t))), side);
/** What a person sent on this visit, newest first. A move without a clear answer is never sent again from here. */
const Sent = (s) => { const [word, tone] = WORDS[s.outcome], at = timeLabel(s.at), kind = KIND_OF.find(([, re]) => re.test(s.title))?.[0], stage = { confirmed: 'done', not_confirmed: 'sent', held: 'sent' }[s.outcome]; return row(kind && stage ? ActionTag(kind, stage, word) : word, tone, s.title, [`${s.outcome === 'refused' ? 'Refused' : 'Sent'} at ${at}. ${s.message ?? ''}`, s.outcome === 'not_confirmed' ? 'Look on MFL before you do it again.' : s.outcome === 'refused' ? 'Nothing was changed on MFL.' : null],
  s.lines?.length ? h('details', { class: 'fo-how' }, h('summary', null, s.outcome === 'confirmed' ? 'Receipt' : 'Details'), s.lines.map((t) => h('p', null, t))) : null); };
/** One line that opens. It starts open when something is waiting on the owner or was sent on this visit. */
export function Outcomes(d) {
  const box = h('details', { class: 'fo-outcomes', id: 'fo-outcomes' }), fill = (first) => { const { count, waiting, body } = Listed(d); if (first ? waiting : true) box.open = waiting || box.open; box.replaceChildren(h('summary', null, h('strong', null, 'Waiting and recent'), small(` ${count}`)), ...body.filter(Boolean)); };
  drawn = () => { if (box.isConnected) fill(false); }; fill(true); return box;
}
function Listed(d) {
  const other = notMine(d), { season } = d.team, activity = sectionHref('front-office', 'Activity & History'), taggable = d.team.rows.filter((r) => r.actions.some((a) => a.key === 'tag'));
  const chosen = other ? [] : Object.entries(tagChoices(store, d.me, season + 1).settle(taggable, d.team.rows.filter((r) => r.tagLimit?.state === 'check')).chosen), by = d.D.cal.tagDeadline, log = contractLog(d);
  const newest = (log?.rows ?? []).filter((r) => r.team === d.me && !r.void).sort((a, b) => b.at - a.at).slice(0, NEWEST);
  const here = other ? [] : sentHere(), unsure = here.filter((x) => x.outcome === 'not_confirmed').length;
  const count = [chosen.length ? `${plural(chosen.length, 'tag')} chosen, not locked` : null, unsure ? `${unsure} not confirmed` : null, here.length - unsure ? `${here.length - unsure} finished on this visit` : null, newest.length ? `${newest.length} newest on the record` : null].filter(Boolean).join(', ') || 'nothing';
  return { count, waiting: chosen.length + here.length > 0, body: [h('ul', { class: 'fo-list' },
    chosen.map(([side, r]) => row('Chosen, not locked', 'is-soon', h('span', null, ActionTag('tag', 'can'), ' ', NameLink(d, r.id, r.name), `, ${side}`), [`Private to you, on this device. Nothing is on MFL.${by ? ` The last day to lock it is ${dayLabel(by)}.` : ''}`, 'It won’t lock by itself yet.'], Go('Change or lock', `${sectionHref('front-office', 'Contract Actions')}/tags`))),
    here.map(Sent),
    other ? null : row('Held for the commissioner', null, 'Not known here', ['This page can’t read what the commissioner is holding yet. It doesn’t mean nothing is held.']),
    newest.map((r) => row(actionKey(r.kind) ? ActionTag(r.kind, 'done') : 'Applied', 'is-open', h('span', null, `${CONTRACT_KINDS[r.kind] ?? 'Contract move'}: `, NameLink(d, r.player, d.nameOf(r.player))), [`${r.more?.noTime ? '' : `${dayLabel(easternDay(r.at))}. `}${r.now?.years?.length ? `${r.now.years.map((v, i) => `${moneyExact(v)} in ${season + i}`).join(', ')}.` : ''}`], Go('Record', activity)))),
  !newest.length ? h('p', { class: 'muted' }, log ? `No contract move of this team is on the ${season} record.` : 'The league’s contract record isn’t available here.') : null,
  other || here.length ? null : h('p', { class: 'muted' }, 'You haven’t sent anything on this visit. What you send, refusals included, shows here until you close the page; the league’s record keeps what was applied.'), h('p', null, Go('Activity & History', activity))] };
}
