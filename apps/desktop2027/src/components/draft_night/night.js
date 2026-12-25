// The Draft Night this browser is running: one show at a time, kept while pages redraw. Reads the saved 2026 draft. A live draft comes from server.js, which is off.
import { DRAFT_BOOK } from '../../data/draft_book.js';
import { ROOMS_REPLAY } from '../../data/live_rooms_replay.js';
import { CENTER_ARTICLES } from '../../data/center_articles.js';
import { LEAGUE } from '../../data/league_now.js';
import { SIM_FRANCHISES, franchiseById } from '../../data/sim_franchises.js';
import { names } from '../../live_rooms/replay.js';
import { announce } from '../../core/announcer.js';
import { createFacts, pickWords } from './facts.js';
import { replayFeed } from './feed.js';
import { rehearsalFeed, PRACTICE_PLAYERS } from './rehearsal.js';
import { createPlayer } from './player.js';
import { createRoomFeed } from './room_feed.js';
import { SHOW_SERVER } from './server.js';

export const REPLAY = ROOMS_REPLAY?.draft?.picks?.length ? ROOMS_REPLAY : null;
export const IDS = SIM_FRANCHISES.map((f) => f.id);
const WHO = REPLAY ? names(REPLAY) : new Map();
export const YEAR = REPLAY?.season ?? null;
const cut = (s, n) => { const t = String(s ?? ''); return t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n)) + '…'; };
/** The newest UPS Center issue, for the rotation slot that is off until the commissioner turns it on. */
function feature() { const i = CENTER_ARTICLES?.issues?.[0]; return i && (i.dek || i.headline) ? { title: i.headline ?? i.kicker, text: cut(i.dek ?? i.kicker, 260) } : null; }

/** Whether this build can show a live draft. No build can. */
export const LIVE = SHOW_SERVER?.practice === true;
let live = null;
/** The live draft's feed, one for this window. null when there's no server to read. */
export const liveFeed = () => (LIVE ? (live ??= createRoomFeed({ server: SHOW_SERVER })) : null);

/** what: 'live', 'replay', or the id of a rehearsal. speak: whether this window reads picks out to a screen reader. */
export function openNight(what = 'replay', { pkg, pace, from, speak = true, start = Date.now() } = {}) {
  if (what === 'live') { const f = liveFeed(); if (!f?.ready || !DRAFT_BOOK?.teams?.[f.year]) return null; } else if (!REPLAY) return null;
  const who = what === 'live' ? names(SHOW_SERVER.league) : what === 'replay' ? WHO : new Map([...WHO, ...PRACTICE_PLAYERS]), posOf = (id) => who.get(id)?.pos ?? null;
  const feed = what === 'live' ? liveFeed() : what === 'replay' ? replayFeed(REPLAY) : rehearsalFeed(REPLAY, what, { posOf, start });
  const facts = createFacts({ year: feed.year, book: DRAFT_BOOK, history: LEAGUE?.draft?.history ?? [], champions: LEAGUE?.champions?.rows ?? [], who, nameNow: (id) => franchiseById(id)?.name ?? null });
  return createPlayer({ feed, facts, posOf, feature: feature(), pkg, pace, from, onPicks: ({ fresh, undone, view }) => {
    if (!speak) return;
    const lead = feed.kind === 'replay' ? 'Replay. ' : feed.kind === 'rehearsal' ? 'Rehearsal. ' : '';
    if (undone.length) announce('dn-undo:' + undone.join() + ':' + view.at, lead + 'Correction: ' + undone.join(', ') + ' is no longer official.');
    else announce('dn:' + feed.kind + (feed.scenario ?? '') + fresh.join() + ':' + view.at, lead + pickWords(facts, view, fresh));
  } });
}
/** The moment a pick went on the clock: right after the one before it was confirmed. label: '1.09'. */
export function momentOf(label, feed) { const i = feed.order.findIndex(([r, p]) => r + '.' + String(p).padStart(2, '0') === label); return i < 0 ? null : i === 0 ? feed.opens : feed.pickTimes[i - 1]; }
