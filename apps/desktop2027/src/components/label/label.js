// Status labels: one component for every approved label family (XA-1, PA7, RA8, CP4, CP6, CP7, C2-Q3, C2-Q4).
// Text is always present and color is never the only cue: the border style (solid, dashed, dotted, double) is the second cue (T-A3).
// Props: Label({ family, value, text? })   `text` overrides the default words only where a caller adds a reason; the words below are the approved ones.
// Families and their exact value sets are in LABELS; tests/labels.test.mjs checks them against the approved lists and the banned words.
import { h } from '../../lib/dom.js';

export const LABELS = Object.freeze({
  // XA-1: six data states (plus Withheld, C2-Q4: a protected value is never sent, so it is never "Not available")
  data: { actual: ['ds-actual', 'Actual'], sample: ['ds-sample', 'Sample'], replay: ['ds-replay', 'Replay'], provisional: ['ds-provisional', 'Provisional'], notVerified: ['ds-notverified', 'Not verified'], notAvailable: ['ds-notavailable', 'Not available'], withheld: ['ds-withheld', 'Withheld'] },
  // PA7: acquisition states, exactly eight
  acquisition: { bid: ['aq-bid', 'Bid'], add: ['aq-add', 'Add'], locked: ['aq-locked', 'Locked'], restricted: ['aq-restricted', 'Restricted'], rostered: ['aq-rostered', 'On a UPS roster'], mayEnter: ['aq-mayenter', 'May enter auction'], pool: ['aq-pool', 'In auction pool'], notVerified: ['ds-notverified', 'Not verified'] },
  // RA8: draft statuses, exactly six
  draft: { available: ['dr-available', 'Available'], selected: ['dr-selected', 'Selected'], pending: ['dr-pending', 'Selection pending'], rostered: ['aq-rostered', 'On a UPS roster'], restricted: ['aq-restricted', 'Restricted'], notVerified: ['ds-notverified', 'Not verified'] },
  // CP7: outcomes. "Held for the commissioner" only for authorized exceptions (GC-18); Declined is Front Office only.
  outcome: { applied: ['oc-applied', 'Applied'], notConfirmed: ['oc-notconfirmed', 'Not confirmed'], notChanged: ['oc-notchanged', 'Not changed'], held: ['oc-held', 'Held for the commissioner'], declined: ['oc-declined', 'Declined'] },
  // C2-Q3: auction position (where the owner stands) and submission status (what happened to the submission): exactly eight
  auctionPosition: { leading: ['au-leading', 'Leading'], outbid: ['au-outbid', 'Outbid'], won: ['au-won', 'Won'], notWon: ['au-notwon', 'Not won'] },
  auctionSubmission: { nominated: ['sb-nominated', 'Nominated'], placed: ['sb-placed', 'Bid placed'], notConfirmed: ['sb-notconfirmed', 'Not confirmed'], notChanged: ['sb-notchanged', 'Not changed'] },
  // Time pressure (R02 §12.2): words carry the level; at most three visual treatments
  urgency: { normal: ['', 'Due'], approaching: ['todo', 'Due soon'], urgent: ['urg', 'Due now'] },
});
export const BANNED_WORDS = Object.freeze(['unavailable', 'N/A', 'Recorded for commissioner', 'lot', 'Pending verification']);
export function labelText(family, value) {
  const f = LABELS[family]; const e = f && f[value];
  if (!e) throw new Error(`Label: unknown ${family}/${value}`);
  return e[1];
}
export function Label({ family, value, text, glyph }) {
  const f = LABELS[family]; const e = f && f[value];
  if (!e) throw new Error(`Label: unknown ${family}/${value}`);
  return h('span', { class: `ulab ${e[0]}`.trim() }, glyph ? h('span', { class: 'gl', 'aria-hidden': 'true' }, glyph) : null, text || e[1]);
}
