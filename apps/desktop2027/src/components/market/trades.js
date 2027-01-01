// Trade war room: Builder, Offers, Trade block and History. This file keeps the trade being built and switches the views; each view has its own file.
import { h } from '../../lib/dom.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { playerIndex } from '../../data/player_index.js';
import { put, fromSides, sideFrom } from '../../data/trade_core.js';
import { stillHeld } from '../../data/trade_views.js';
import { liveRead } from '../kit/act.js';
import { toggles } from '../player/browse.js';
import { SECTION, viewHref, tradeAddress, readOffer, counterDraft, isOnList, isThreeOnList } from './trade_math.js';
import { blank, currentDraft, keepDraft, park } from './trade_drafts.js';
import { readShared } from './trade_sample.js';
import { Builder } from './trade_builder.js';
import { Offers } from './trade_offers.js';
import { Block } from './trade_block.js';
import { History } from './trade_history.js';
import { wordsFor } from './trade_parts.js';

const arrived = `t${Date.now()}`;   // marks an address already used, so a redraw doesn't add the player again

export function MarketTrades(snapshot, me) {
  const index = playerIndex(snapshot), others = SIM_FRANCHISES.filter((f) => f.id !== me), asked = tradeAddress(location.hash), words = wordsFor({ snapshot, index }), fresh = history.state?.used !== arrived;
  // the league may have moved since this was started: anyone or any pick no longer on that team comes out, and the page says so
  let { draft, gone } = stillHeld(snapshot, currentDraft(me) ?? blank(me, others[0].id)); keepDraft(me, draft);
  const wanted = asked.playerId ? index.byId.get(asked.playerId) : null;
  if (asked.view === 'builder' && wanted?.franchiseId && fresh) {
    const from = wanted.franchiseId, own = from === me;
    if (!own && (!draft.teams.includes(from) || draft.counterOf)) { const kept = draft.counterOf ? { players: [], picks: [], salary: 0 } : sideFrom(draft, me); draft = fromSides(me, from, { mine: draft.teams.length === 2 ? kept : { ...kept, salary: 0 }, theirs: { players: [], picks: [], salary: 0 }, who: draft.who }); }
    if (!(wanted.id in draft.gives[from].players)) draft = put(draft, from, 'players', wanted.id, own ? draft.teams[1] : me);
    keepDraft(me, draft);
  }
  if (asked.playerId && fresh) history.replaceState({ ...history.state, used: arrived }, '');
  // a plan from a link is shown by itself; it never touches this owner's draft until they say so
  let shared = readShared(location.hash, SIM_FRANCHISES.map((f) => f.id)), lost = [];
  if (shared) ({ draft: shared, gone: lost } = stillHeld(snapshot, shared));
  const leave = (mine) => { shared = null; lost = []; if (mine) draft = keepDraft(me, { ...mine, who: draft.who }); gone = []; show('builder', '#trade-mine'); };
  const host = h('div', { class: 'market-trade-content' }), aside = h('div', { class: 'mk-aside' });
  let view = asked.view;
  const show = (next, focus) => { view = next; history.replaceState({ ...history.state, used: arrived }, '', viewHref(view)); draw(focus); };
  const views = toggles('Trade views', [['builder', 'Builder'], ['offers', 'Offers'], ['block', 'Trade block'], ['history', 'History']], view, (v) => show(v));
  const set = (next, focus, { quiet = false, gone: left = [] } = {}) => { draft = keepDraft(me, next); if (quiet) return; gone = left; draw(focus); };
  function draw(focus) {
    views.set(view); aside.replaceChildren(); const x = { snapshot, index, me, words, aside };
    host.replaceChildren(...(view === 'offers' ? Offers({ ...x, onCounter, onRemake }) : view === 'block' ? Block({ ...x, wanted: fresh ? asked.playerId : null }) : view === 'history' ? History(x)
      : Builder({ ...x, others, draft, shared, leave, gone: shared ? lost : gone, set, reset: () => set(blank(me, draft.teams[1]), '#trade-partner'), onDone })));
    if (focus) { const at = host.querySelector(focus); (at?.offsetParent === null ? host.querySelector('.mk-stages [aria-pressed="true"]') : at)?.focus(); }
  }
  function onCounter(offer) {
    park(me, snapshot, draft);
    const { mine, theirs, left } = counterDraft(offer), first = fromSides(me, offer.team, { mine, theirs });
    draft = keepDraft(me, { ...first, first, left, counterOf: offer.id }); gone = []; show('builder', '#trade-counter');
  }
  /** An offer the deadline ended, as a new draft of this owner's own: never the old offer again, and only with what each team still has. */
  function onRemake(offer) {
    park(me, snapshot, draft); const { mine, theirs, left } = counterDraft(offer), held = stillHeld(snapshot, fromSides(me, offer.team, { mine, theirs, who: draft.who }));
    draft = keepDraft(me, { ...held.draft, left }); gone = held.gone; show('builder', '#trade-partner');
  }
  /** After a send: an offer that is now on the league's list is finished here, so it can't be sent twice by mistake. */
  async function onDone(reason) {
    const sent = draft, three = sent.teams.length === 3, r = await liveRead(three ? 'threeTeam' : 'myOffers', {}, { force: true }); if (r?.state !== 'ready') return;
    const on = three ? isThreeOnList(r.data.trades, sent) : isOnList(r.data.offers.map((o) => readOffer(o, index.season)), { partner: sent.teams[1], mine: sideFrom(sent, me), theirs: sideFrom(sent, sent.teams[1]) }); if (!on) return;
    keepDraft(me, blank(me, sent.teams[1])); if (reason !== 'left') location.hash = `${SECTION}/offers`;   // by address: the page may have been redrawn since the send
  }
  draw();
  return [h('div', { class: 'mk-subrow' }, views.node, aside), host];
}
