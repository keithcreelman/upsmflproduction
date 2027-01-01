// The market actions that go past the released phone app's own: extensions inside a trade, three-team trades, and the trade block. src/live/actions.js
// owns the send switch and the review step; this file only works out what a review says and what would be sent. Nothing here can send by itself.

const K = (n) => `${Math.round(n / 100) / 10}K`, four = (x) => `0000${String(x || '')}`.slice(-4);
const yearsWord = (n) => (n === 1 ? 'one year' : 'two years');
/** kit: what actions.js shares with its own builders: { U, cfg, SENDS, now, reads, league, trading, contract, stop, say, money, nameOf, vague, extensionOf }
 *  extensionOf(snapshot, team, playerId): what this site works out for a team that isn't the owner's (src/data/trade_core.js). */
export function marketActions(kit) {
  const { phone, U, cfg, SENDS, now, reads, league, trading, contract, stop, say, money, nameOf, vague, extensionOf, overCap, loadedOk, acceptedLine } = kit, T = U.trades;
  const nameOfTeam = (S, id) => S.model.teams.find((t) => t.id === id)?.name ?? stop('Choose another team.');

  /**
   * The extensions a team makes as its last act before a trade (league_context_v1.md §A6, §C4). ext: [{ playerId, from, to, years }].
   * The owner's own player goes through the very check an extension made alone goes through (contract()), so the window, the price and every refusal are the
   * same. Another team's contract can't be asked about from here: this site's own price is shown, and the league checks it when that team answers.
   */
  async function extensions(S, fid, ext = []) {
    const requests = [], lines = [];
    for (const { playerId, from, to, years } of ext) {
      const id = String(playerId), name = nameOf(S, id), option = `ext${years}`; if (![1, 2].includes(years)) stop('Choose one or two more years.');
      let terms;
      if (from === fid) { const plan = await contract({ playerId: id, kind: 'extension', option }, (c) => { terms = { info: c.expected, status: c.status, total: c.tcv, pay: c.years, guaranteed: c.gtd }; }); if (!plan || !terms) stop(`${name} can’t be extended now.`); }
      else {
        if (!extensionOf) stop('Only your own player’s extension can go with a trade here.'); if ((await reads.load('tagLocks').catch(() => null))?.state !== 'ready') stop(`${name}’s extension can’t go with this trade now: his tag limits couldn’t be checked. Try again.`); const e = extensionOf(league(), from, id), o = e.options.find((x) => x.years === years); if (!o) stop(`${name} can’t be extended. ${e.why ?? ''}`.trim());
        terms = { total: o.total, pay: o.schedule, guaranteed: o.guaranteed, status: `EXT${years}`, average: o.average, info: [`CL ${1 + years}`, `TCV ${K(o.total)}`, `AAV ${K(o.average)}, ${K(o.next)}`, o.schedule.map((v, i) => `Y${i + 1}-${K(v)}`).join(', ')].join('| ') };
      }
      const season = Number(S.model.season), next = terms.pay[1];
      requests.push({ player_id: id, player_name: name, from_franchise_id: from, to_franchise_id: to, applies_to_acquirer: true, option_key: `${years}YR|NONE`, extension_term: `${years}YR`, loaded_indicator: 'NONE', preview_id: null,
        preview_contract_info_string: terms.info, new_contract_status: terms.status, new_contract_length: 1 + years, new_TCV: terms.total, new_aav_future: next, new_current_salary: terms.pay[0], ...(terms.average == null ? {} : { new_aav_current: terms.average }) });
      lines.push(`${from === fid ? 'You extend' : `${nameOfTeam(S, from)} extends`} ${name} ${yearsWord(years)} first: ${terms.pay.map((v, i) => `${season + i} ${money(v)}`).join(', ')}. Guaranteed ${money(terms.guaranteed)}.${from === fid ? '' : ' The league checks this against that team’s contract when they answer.'}`);
    }
    return { requests, lines };
  }
  /** One team's players and picks as the league lists them, read again for every review. */
  async function assets(S, team) {
    const r = await U.submit.trades.assets(cfg, team).catch(() => null);
    S.tr.inv[team] = r && r.ok && r.body && Array.isArray(r.body.players) ? { state: 'ok', players: r.body.players, future_picks: r.body.future_picks || [] } : stop('A team’s players and picks didn’t load. Try again.');
  }
  const wait = (S) => { const gate = T.gate(S, now()); if (!gate.ok) stop(gate.text); return gate; };

  // ---- three teams: { teams: [b, c], legs: [{ from, to, tokens: ['P_…' | 'FP_…'], cap (thousands) }], note?, ext?, accepted? } ----
  async function three_team_trade({ teams, legs = [], note = '', ext = [], accepted = null }) {
    const { S, fid } = await trading(), [b, c] = (Array.isArray(teams) ? teams : []).map(four), all = [fid, b, c];
    if (new Set(all).size !== 3 || all.some((t) => !S.model.teams.some((x) => x.id === t))) stop('Choose two other teams.');
    wait(S); for (const t of all) await assets(S, t);
    const d = { ...T.blankDraft3(), b, c, give: {}, cap: {}, note: String(note) }; let count = 0;
    for (const t of all) { d.give[t] = {}; d.cap[t] = {}; }
    for (const l of legs) { if (!all.includes(l.from) || !all.includes(l.to) || l.from === l.to) stop('Something in this trade isn’t going to one of these teams.'); for (const t of l.tokens) { d.give[l.from][t] = l.to; count++; } if (l.cap) d.cap[l.from][l.to] = Number(l.cap); }
    S.tr.d3 = d; const B = T.build3(S, fid), going = B.body.movements;
    if (all.some((t) => !going.some((m) => m.from === t && m.asset_tokens.length) || !going.some((m) => m.to === t && m.asset_tokens.length))) stop('Every team has to send a player or a pick, and get one.');
    const has = (team, t) => { const i = S.tr.inv[team]; return /^P_/.test(t) ? i.players.some((p) => `P_${p.player_id}` === t) : i.future_picks.some((p) => `FP_${four(p.original_fid)}_${p.year}_${p.round}` === t); };
    if (going.some((m) => m.asset_tokens.some((t) => !has(m.from, t))) || going.reduce((n, m) => n + m.asset_tokens.length, 0) !== count) stop('Something in this trade isn’t available from that team.');
    if (legs.some((l) => l.cap && going.find((m) => m.from === l.from && m.to === l.to)?.cap_k !== Number(l.cap))) stop('That’s more cap money than half the salary going to that team.');
    const more = await extensions(S, fid, ext); B.body.extension_requests = more.requests;
    const who = (t) => (t === fid ? 'You' : nameOfTeam(S, t)), at = (t) => (t === fid ? 'you' : nameOfTeam(S, t));
    const lines = [...going.map((m) => `${who(m.from)} ${m.from === fid ? 'send' : 'sends'} ${at(m.to)}: ${[m.summary, m.cap_k ? `${money(m.cap_k * 1000)} of cap` : ''].filter(Boolean).join(', ')}`), ...more.lines,
      'Both other teams have to accept. The league asks them in Discord. Until then you can call it off; once all three have accepted, nobody can.'];
    if (SENDS) {
      const r = await U.submit.trades.check(cfg, fid, B.movements).catch(() => null), k = r && r.ok && r.body && r.body.ok !== false && r.body.compliance;
      if (!k) stop(T.why(r, 'The league couldn’t check this trade.'));
      loadedOk(k.loaded_contracts);
      lines.push(...overCap(S, k.cap, fid, accepted));
    } else lines.push(...(accepted === null ? [] : [acceptedLine(accepted)]), 'The league’s cap and contract check hasn’t been run.');
    if (lines.some((l) => /over the .*cap by/.test(l))) lines.push('Once all three have accepted, the league asks each team over the cap for this again before the trade runs.');
    return { key: `${fid}:trades`, fid, title: `Three-team trade with ${nameOfTeam(S, b)} and ${nameOfTeam(S, c)}`, confirm: 'Send to both teams', lines, about: { touch: legs.flatMap((l) => l.tokens), deal: { kind: 'three', teams: [b, c], legs: legs.map(({ from, to, tokens }) => ({ from, to, tokens: tokens.map((t) => String(t).replace(/^P_/, '')) })) } },
      async run() {
        let r = null; try { r = await U.submit.trades.threeCreate(cfg, fid, B.body); } catch (e) { if (e && e.local) throw e; }
        const said = (r && r.body) || {}; if (r && (!r.ok || said.ok === false) && !vague(r)) return say('refused', T.why(r, 'Nothing was sent.'));
        const id = String(said.trade?.id ?? said.id ?? ''), after = await threes(fid), on = id && after?.trades.some((t) => t.id === id);
        return on ? say('confirmed', 'The league has your trade and is asking both teams.') : say('not_confirmed', 'It isn’t on your list of three-team trades yet. Look there before you send it again.');
      } };
  }
  /** This owner's three-team trades as the league has them now, or null when they can't be read. */
  async function threes(fid) { const r = await phone.answers.ask('threeTeam', {}, { force: true }).catch(() => null); return r?.state === 'ok' && r.data.franchiseId === fid ? r.data : null; }
  // ---- { id } : only the team that started it, and only while it is waiting. The league refuses anything else. ----
  async function three_team_cancel({ id }) {
    const { S, fid } = await trading(), r = await threes(fid); if (!r) stop('This can’t be done here yet: your three-team trades can’t be read safely.');
    const t = r.trades.find((x) => x.id === String(id)) ?? stop('That trade is no longer on your list.');
    if (!t.canCancel) stop('Only the team that started a three-team trade can call it off, and only while it is waiting.');
    return { key: `${fid}:trades`, fid, title: 'Call off this three-team trade', confirm: 'Call it off', lines: [`With ${t.others.map((x) => nameOfTeam(S, x)).join(' and ')}.`, 'All three teams are told. The trade stays in your history.'], about: { touch: [], deal: { kind: 'three_cancel', id: String(id) } },
      async run() {
        let x = null; try { x = await U.submit.trades.threeCancel(cfg, fid, id); } catch (e) { if (e && e.local) throw e; }
        const said = (x && x.body) || {}; if (x && (!x.ok || said.ok === false) && !vague(x)) return say('refused', T.why(x, 'Nothing changed.'));
        const after = await threes(fid), still = !after || after.unread > 0 || after.trades.some((q) => q.id === String(id) && !q.over);
        return still ? say('not_confirmed', 'The league still lists it. Check again before you try once more.') : say('confirmed', 'It’s off.');
      } };
  }

  // ---- the trade block: { players: [id], picks: [token], lookingFor, notes: { id: text }, base } ----
  // Saving replaces the whole list on MFL, so `base` (the list as it was when the owner began) has to be what MFL still has.
  async function trade_block({ players = [], picks = [], lookingFor = '', notes = {}, base = null }) {
    const { S, fid } = await trading(), mine = S.model.teams.find((t) => t.id === fid), list = [...new Set(players.map(String))], words = String(lookingFor).trim();
    const read = await reads.load('tradeBlock', {}, { force: true });
    if (read.state !== 'ready') stop('This can’t be done here yet: MFL’s trade block can’t be read safely, and saving would replace all of it.');
    const now0 = read.data.teams.find((t) => t.team === fid) ?? { players: [], picks: [], unread: 0, lookingFor: '', notes: {} };
    if (base === null || blockKey(now0) !== base) stop('Your trade block has changed on MFL since you started. Close this, look at it again, and make your changes there.');
    if (now0.unread) stop('Something on your block can’t be read here, and saving would remove it. Change it on MFL.');
    const gone = list.find((id) => !mine.players.some((p) => p.id === id)); if (gone) stop(`${nameOf(S, gone)} isn’t on your roster anymore.`);
    if (words.length > LOOKING_FOR_MOST) stop(`What you’re looking for can be ${LOOKING_FOR_MOST} characters at most. That is ${words.length}.`);
    const long = Object.entries(notes).find(([, n]) => String(n).length > NOTE_MOST); if (long) stop(`The note on ${nameOf(S, long[0])} can be ${NOTE_MOST} characters at most.`);
    const next = { players: list, picks: [...picks], lookingFor: words, notes: Object.fromEntries(Object.entries(notes).map(([k, v]) => [k, String(v).trim()]).filter(([k, v]) => v && list.includes(k))) };
    if (blockKey(next) === blockKey(now0)) stop('Nothing has changed.');
    const add = list.filter((id) => !now0.players.includes(id)), drop = now0.players.filter((id) => !list.includes(id)), name = (some) => some.map((id) => nameOf(S, id)).join(', ');
    const morePicks = next.picks.filter((p) => !now0.picks.includes(p)).length, lessPicks = now0.picks.filter((p) => !next.picks.includes(p)).length, plural = (n) => `${n} pick${n === 1 ? '' : 's'}`;
    return { key: `${fid}:block`, fid, title: 'Your trade block', confirm: 'Save my trade block',
      lines: [add.length ? `Going on: ${name(add)}` : null, drop.length ? `Coming off: ${name(drop)}` : null, morePicks ? `Going on: ${plural(morePicks)}` : null, lessPicks ? `Coming off: ${plural(lessPicks)}` : null, words !== now0.lookingFor ? (words ? `Looking for: ${words}` : 'What you’re looking for is cleared.') : null,
        JSON.stringify(next.notes) !== JSON.stringify(now0.notes) ? 'Your notes change.' : null, `After this: ${list.length} ${list.length === 1 ? 'player' : 'players'}${next.picks.length ? ` and ${plural(next.picks.length)}` : ''} on your block.`,
        lengthOnMfl(next, (id) => nameOf(S, id)) > LOOKING_FOR_MOST ? `MFL has room for ${LOOKING_FOR_MOST} characters of this and your notes together, so the end is cut off there.` : null,
        'This goes on MFL, where every owner can see it. Discord posts are off, so none goes out.'].filter(Boolean),
      run: async () => say('refused', 'The trade block can’t be saved from this site yet. Nothing was sent. Change it on MFL.') };
  }
  return { extensions, builders: { three_team_trade, three_team_cancel, trade_block } };
}
export const LOOKING_FOR_MOST = 256, NOTE_MOST = 500;
/** How long MFL's one text for a team gets: what it is looking for, then each note after the player's name. */
const lengthOnMfl = ({ lookingFor, notes }, name) => [lookingFor, ...Object.entries(notes).map(([id, n]) => `${name(id)}:: ${n}`)].filter(Boolean).join(' · ').length;
/** One team's block as a single line, to tell whether it changed. The order of the names doesn't matter. */
export const blockKey = ({ players = [], picks = [], lookingFor = '', notes = {} }) => JSON.stringify([[...players].sort(), [...picks].sort(), lookingFor, Object.entries(notes).filter(([, v]) => v).sort(([a], [b]) => a.localeCompare(b))]);
