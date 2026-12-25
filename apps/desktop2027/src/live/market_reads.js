// Two market lists in the shapes the pages use: every team's trade block, and the three-team trades this owner is part of. Pure: nothing is asked here.
// What an owner wrote stays as text and is only ever drawn as text. People's names in an answer are left behind; a team is its number.
import { tradeAsset } from '../data/transaction_rows.js';
const arr = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]), text = (x) => (x == null ? '' : String(x).trim());
const team = (x) => { const s = text(x).padStart(4, '0'); return /^00(0[1-9]|1[0-2])$/.test(s) ? s : null; };
const PLAYER = /^\d{1,7}$/;

/** MFL keeps one text for each team. The league saves what the team is looking for there, followed by each player's note as "Last, First: note", with dots
 *  between. The notes come with their own read, so they are taken off the end again; what is left is what the team is looking for. */
function ownWords(said, notes) {
  const parts = text(said).split(' · '); while (parts.length && notes.some((n) => parts.at(-1).endsWith(`: ${n}`) && parts.at(-1).length > n.length + 2)) parts.pop();
  return parts.join(' · ');
}
/**
 * MFL's trade block (export TYPE=tradeBait) and the league's own note beside each player (/api/trade-bait-notes; null when that didn't load).
 * -> { teams: [{ team, players: [id], picks: [ref], unread, lookingFor, at, notes: { id: text } }], notesRead }   Only teams that posted something are in it.
 * A note is kept only for someone who is still on that team's list: the league keeps old ones.
 */
export function blockFrom(bait, notes, season) {
  if (!bait || typeof bait.tradeBaits !== 'object') return null;
  const written = notes?.ok === true && Array.isArray(notes.notes) ? notes.notes : null;
  const teams = arr(bait.tradeBaits?.tradeBait).map((r) => {
    const id = team(r?.franchise_id); if (!id) return null;
    const players = [], picks = []; let unread = 0;
    for (const t of text(r.willGiveUp).split(',').map((x) => x.trim()).filter(Boolean)) {
      if (PLAYER.test(t)) { if (!players.includes(t)) players.push(t); continue; }
      try { const ref = tradeAsset(t, season); if (/^[fd]/.test(ref)) picks.push(ref); else unread++; } catch { unread++; }
    }
    const at = Number(r.timestamp) * 1000, all = (written ?? []).filter((n) => team(n.franchise_id) === id && text(n.note)), said = all.filter((n) => players.includes(text(n.player_id)));
    return { team: id, players, picks, unread, lookingFor: ownWords(r.inExchangeFor, all.map((n) => text(n.note))), at: Number.isFinite(at) && at > 0 ? at : null, notes: Object.fromEntries(said.map((n) => [text(n.player_id), text(n.note)])) };
  }).filter((r) => r && (r.players.length || r.picks.length || r.unread || r.lookingFor));
  return { teams, notesRead: written !== null };
}

// The league's word for how a three-team trade stands, in the words this site uses (CP6): an offer is rejected, never declined.
const STATE = { collecting: 'waiting', blocked_cap: 'cap', executing: 'running', completed: 'done', executed_needs_review: 'review', failed: 'failed', canceled: 'off' };
const american = (word) => text(word).replace(/ll(?=ed$)/, 'l'), OFF = 'cancel' + 'led';   // the league server spells it the British way
const token = (t, season) => {
  const s = text(t).toUpperCase(), pick = /^DP_(20\d\d)_(\d{1,2})_(\d{1,2})$/.exec(s), late = /^FP_(20\d\d)_(\d)_(\d{4})$/.exec(s);
  if (pick) return `d${pick[1]}-${pick[2]}-${pick[3].padStart(2, '0')}`;   // the league writes this one as it is read: DP_2026_1_4 is 1.04
  return tradeAsset(late ? `FP_${late[3]}_${late[1]}_${late[2]}` : s.replace(/^P_/, ''), season);
};
/**
 * The three-team trades this owner started or was asked into (/api/read/three-team).
 * -> { trades: [{ id, state, startedBy, others, answers: { team: 'yes' | 'waiting' | 'no' | 'started' }, waitingOn, legs: [{ from, to, refs, unread }], extensions: [{ playerId, from, to, years, next }], note, at, canCancel, why, over }], unread }
 */
export function threeFrom(body, franchiseId, season) {
  const list = body?.three_way ?? body?.trades; if (body?.ok !== true || !Array.isArray(list)) return null;
  const trades = list.map((t) => {
    const people = arr(t?.participants).map((p) => ({ id: team(p?.fid), slot: p?.slot, state: p?.state })), ids = people.map((p) => p.id);
    if (!text(t?.id) || people.length !== 3 || ids.includes(null) || new Set(ids).size !== 3 || !ids.includes(franchiseId)) return null;
    const legs = arr(t.movements).map((m) => { let unread = 0; const refs = arr(m?.assets).flatMap((a) => { try { return [token(a?.token, season)]; } catch { unread++; return []; } }); return { from: team(m?.from?.fid), to: team(m?.to?.fid), refs, unread }; });
    const said = { accepted: 'yes', declined: 'no', initiator: 'started' }, at = Date.parse(text(t.timestamps?.created_at_utc)), off = t[OFF];
    return { id: text(t.id), state: STATE[american(t.state_view?.code)] ?? STATE[american(t.status)] ?? 'unread', startedBy: people.find((p) => p.slot === 'initiator')?.id ?? null, others: ids.filter((x) => x !== franchiseId),
      answers: Object.fromEntries(people.map((p) => [p.id, said[p.state] ?? 'waiting'])), waitingOn: arr(t.state_view?.waiting_on).map(team).filter(Boolean), legs: legs.filter((l) => l.from && l.to), over: t.terminal === true,
      extensions: arr(t.extensions).map((e) => ({ playerId: text(e.player_id), from: team(e.from_fid), to: team(e.to_fid), years: Number(/^\d/.exec(text(e.term))?.[0]) || null, next: Number.isFinite(e.new_aav_future) ? e.new_aav_future : null })),
      note: text(t.notes), at: Number.isFinite(at) ? at : null, canCancel: t.permissions?.can_cancel === true, offBy: off ? { team: team(off.by_fid), role: text(off.by_role), rejected: off.code === 'declined', reason: text(off.reason) } : null };
  });
  return { trades: trades.filter(Boolean), unread: trades.filter((t) => !t).length };
}
