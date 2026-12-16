# Area review 03 · Game Day

UPS Desktop 2.0 (#1739). Prepared 2026-12-16 from the existing specification. No new discovery was done. **Gate 1B is under review; this approves nothing by itself.**

- Reference: [Document 2 §3](../02_PAGE_SPECIFICATIONS.md#3-game-day), the component rows GD1 and GD2 in [Document 3A](../03A_COMPONENT_MATRICES.md), and journeys J1 (set my lineup) and J2 (follow my scores).
- Applies the lesson of the Home visual review: Game Day is where the sports personality lives. It comes from scores, margins and franchise marks, not from added panels.

---

## 1. What Game Day is supposed to accomplish

1. **Set a legal lineup**, before anything else.
2. **Follow this week's games**: how I'm doing against each opponent, and what I still need.
3. In the playoffs, **know my path and what is at stake**, including draft position.

The audit's main finding: **neither current Game Day board lets an owner set a lineup.** That is the first correction.

## 2. Navigation and tabs

| Tab | Default when | Holds |
|---|---|---|
| **My Matchups** | In season | One score bug per opponent (2 or 3 in multi-opponent weeks, which canon allows), with **my lineup editable inline** beneath |
| **Lineup** | — | This week and future weeks |
| **Scoreboard** | — | One 12-row league table |
| **Playoffs** | Weeks 15–17 | Brackets, my path, and draft stakes |

## 3. What owners see by default (My Matchups, in season)

- **Score bugs** (GD2-05, the strongest Prime Time element), one per opponent. Each shows:
  - both franchise marks;
  - the large condensed score and the margin ("+14.3");
  - the projected final, labeled as MFL's estimate;
  - players still to play.

  Clicking a bug swaps the opponent column.
- **Header line:** "Week 9 · 187.8 · 1–2 this week · All-Play 3–8 (9th) · Updated 2:41 PM". It replaces the KPI tile and the All-Play bar chart.
- **The lineup table:**
  - grouped Offense, K/P and Defense;
  - slot rules, and lock or kickoff state;
  - points, or the projection in italics;
  - the selected opponent's starters beside mine.
  - **Unlocked rows are editable inline.** A validity line reads "Valid" or names what is missing, with the next lock time.
- **Still to play** (GD2-09): grouped by kickoff, split into mine and theirs, with the net projected swing.

## 4. Deeper exploration

- **Matchup detail** (both full lineups) and the **box score by unit** open as slide-overs.
- **"What the bench left"** appears only after the week is final, never beside a live lineup.
- **Week navigation** (◀ ▶).
- **Lineup tab:** future weeks (only Mobile 2.0 can set them today).
- **Scoreboard:** team, live score, players left, projected, record this week, All-Play rank. One table replaces the game grid and the All-Play bars.
- **Player names** open the player slide-over.

## 5. Existing functionality preserved

- Multi-opponent weeks, live scoring, box scores and lineup submission. Desktop Game Day, the phone, Mobile 2.0 and MFL's own Lineup Submission all write to MFL today.
- The NFL ticker is kept, refined to show only games involving my or my opponents' starters (GD2-02).
- The "LIVE" cue on the Game Day tab.
- Mobile 2.0's future-week lineups, and the plan-only lineup planner (draft #1519, never submits). Desktop 2.0 links to these rather than building a second planner.

## 6. What is new

- **Lineup inline on the default tab**, with a validity line.
- **Save results are read back:** "Applied: MFL shows your lineup", or "Couldn't confirm: check on MFL". Never a false success (RR-11; drafts #1652 and #1653).
- One scoreboard table.
- An **offseason recap state**: last season's result and the next kickoff date.

## 7. Visual study

Pending, as with Front Office: a focused study follows once Keith has seen this package. The private canvas boards (Game Day v2 in Dark, Light and High Contrast) are the starting point. The study will show:
- a pre-kickoff lineup with one problem;
- live Sunday with three opponents;
- the final week with "what the bench left";
- the playoff path with Hawktuah Bowl stakes.

## 8. Representative workflow: Sunday morning to Sunday night

1. Home's Needs You shows "Lineup: DB slot empty · first lock 1:00 PM". Clicking it opens My Matchups with the empty slot highlighted.
2. The owner picks a bench defensive back from the slot's eligible list and saves. The result reads **Applied** after read-back.
3. During games, the score bugs update ("Updated 2:41 PM"). Still to play shows what each side has left.
4. After the final game, "What the bench left" appears in Lineup review.

## 9. Dependencies and unresolved items

| Item | Effect | Where |
|---|---|---|
| One week resolver (RR-03, RR-04) | Which week is "this week"; lock times | Existing workstreams |
| Lineup week check lets submissions through when it can't tell the week (RR-08) | Saving the lineup | #1648, #1649 |
| No lineup read-back on desktop (RR-11) | Save results | #1652 (draft); Mobile 2.0 #1653 (draft) |
| One lineup count | Validity line, and Needs You on Home | #1648–#1653; #1692 (an empty lineup says "No lineup set") |
| Desktop live-refresh freeze | Live scores | The Mobile 2.0 fix was released 12-14; desktop is separate |
| Game Day taxi tab sends no sign-in (RR-12) | Promote and demote from Game Day | Fix it, or remove it and link to Front Office |
| Two bracket sources disagree | Playoffs tab | Backend fix first |
| Per-player NFL stat lines | Box-score slide-over | Needs the nflverse weekly feed (GD2-11) |

## 10. Recommendation and decisions for Keith

**Recommendation:** approve My Matchups with the **inline lineup** as the Game Day default, with one score bug per opponent and one scoreboard table.

**Decisions, one at a time:**
1. **Inline lineup editing on My Matchups** (recommended), or keep lineup editing only on the Lineup tab. Inline puts the page's first job where the owner already is.
2. **Game Day taxi tab** (RR-12): fix its sign-in, or **remove it and link to Front Office** (recommended). Front Office already does this correctly, and a second place to move taxi players adds nothing.

**Where this package pushes back on the boards:**
- The split bars, the All-Play bar charts and the "During games" explainer panel stay removed. They restate facts or describe the page instead of showing it.
- The box score by unit becomes a slide-over: it satisfies curiosity but doesn't drive a decision.

---

## 11. Rulings and independent review · 2026-12-16

**Keith's rulings (working product direction, not implementation approval):**
1. **Inline lineup editing on My Matchups: approved.** The Lineup tab stays, for focused editing and future weeks. Both use **one** lineup editor: the same rules, validation, save and read-back. There must never be two implementations.
2. **The Game Day taxi tab is replaced by Front Office's promotion action, with contextual access.** The taxi tab's sign-in defect (RR-12) stays tracked separately until the replacement exists.
3. **Home and Front Office corrections are accepted** for the targeted refinement. Added requirement: anchoring a preview on its effective season must not hide earlier obligations relevant to the decision, and the complete resulting salary schedule must always be inspectable (recorded in [02 §13.2](02_front_office.md)).

### 11.1 Lineup editor requirements (one component)

**What the editor shows:**
- **starters by slot**, with each slot's eligible positions. The 18 slots from canon §B4: QB, RB ×2, WR ×2, TE, Flex ×2, Superflex, K, P, DL ×2, LB ×2, DB ×2, Defensive flex. Superflex, defensive flex, IDP, kickers and punters are first-class rows;
- **the bench**, with each player's eligibility;
- status flags: questionable, doubtful, Out, IR, bye;
- per-player lock state ("Locked" once his game starts) and his kickoff;
- a validity line: valid, or what is missing;
- the next lock;
- whether there are unsaved changes.

**How changes and saving work:**
- **Changes are staged, not sent.** A "1 change not saved" bar holds **Save lineup** and **Discard**.
  - Nothing is submitted per click. Auto-submit is not established behavior and is not approved.
  - Leaving the page with unsaved changes asks first.
- **Live refresh never overwrites staged changes.** Scores update around the edit, and a slot whose player locks while staged is flagged before saving.
- **Save is confirmed by reading MFL back:**
  - "Applied: MFL shows your lineup";
  - or "**Couldn't confirm**", with Check on MFL and Try again, as drafted in #1652/#1653.
  - It is never shown as success without the read-back.

**One component, two hosts:**
- **My Matchups** mounts the editor for the current week, under the scores.
- **Lineup tab** mounts the same editor with a week picker, for future weeks.
- One editor, one draft state per week. A change staged in one place appears in the other.
- The difference is layout only: the Lineup tab hides the scores and widens the bench.

### 11.2 Challenges to the review

| Question | Assessment |
|---|---|
| **Owner score once vs repeated** | **Once is better.** In a 3-opponent week the card-per-opponent layout prints the owner's score 4 times; the recommended layout prints it once, with opponent rows (score, margin, projected margin or result) beside it. Same height, so the lineup stays near the top. Study frame 0 compares both on real Week 13 and Week 14 data. **This revises Document 2 §3** ("one score bug per opponent") and Home §13.1. |
| **Keeping lineup context during taxi promotion** | **Open Front Office's own promotion sheet as an overlay on Game Day.** Don't navigate to Front Office. The staged lineup stays in memory, so it is untouched. After the result the sheet closes, and the player appears on the bench, ready to choose. The sheet is the same component and route as in Front Office; nothing new is built. The entry point is in context: **Promote ▸** beside a taxi player in the slot picker and the bench. If the promotion is only recorded for the commissioner, the sheet says so, and the player is not shown as startable. |
| **Scheduled results vs All-Play** | **One table answers both.** Each team's row carries its scheduled results ("W CBP · L GR · L BB"), its head-to-head record and its All-Play record. The second view, "By game", reuses the existing game list. Two separate tables of the same 12 teams would be the duplication this review removes. |
| **Playoffs as the default in weeks 15–17** | **No. My Matchups stays the default all season.** In the playoffs a strip above the matchup says what the game is ("UPS Championship · Round 1 · No. 5 vs No. 4") and links to the bracket, so a playoff owner sets their lineup first. Teams on a bye, and teams no longer playing, see their status and their pick stakes in the same strip, with the Playoffs tab one click away. |
| **One lineup component in two places** | See §11.1. One component and one draft state; the host decides only layout and week. |

### 11.3 Three states, one set of components

| State | Leads | Lineup editor | Below |
|---|---|---|---|
| Before kickoff | Matchup preview and validity line | Fully editable; slot picker; bench beside it | — |
| During games | Owner score once, opponent rows | Locked rows show "Locked"; unlocked rows keep **Swap**; actual points vs projections in italics | Still to play by kickoff, with the net swing |
| After games | Final results | Read-only, final points | **Lineup review, in hindsight:** labeled as using final scores, not as something knowable before kickoff; player scoring breakdown |

Freshness is "Updated 4:41 PM". Projections are labeled as MFL's estimate. A missing projection shows "—", not 0.

### 11.4 NFL ticker

Compact by default:
- only games involving my starters or my opponents' starters;
- kickoff time, or the score once started;
- "Show all games" expands it.

It sits under the page header, at one line high, below the UPS score area in importance.

### 11.5 Playoffs

Both brackets are shown compactly, with my path in one line. The Hawktuah Bowl box shows:
- the pick I own (Gride's 2027 1st);
- what each result means under the bracket rule (canon: picks 1.01–1.06 are decided on the Hawktuah side).

**Conditional outcomes stay separate from MFL's recorded draft order.** A result shows as settled only once the two bracket sources agree.

### 11.6 Visual study

The study is private, with eight frames in Dark and Light. Real data:
- Week 13 and Week 14 lineups, scores and opponents;
- the Week 15 bracket and injury designations;
- the owned pick.

Week 15 kickoffs and projections, the bench list, the live mid-game values and the promotion figures are labeled samples. The study shows:

0. owner score once vs repeated;
1. pre-kickoff editing with the slot picker;
2. taxi promotion over the lineup;
3. live with three opponents;
4. late swap during the real Week 14 games;
5. final with a hindsight review;
6. the Playoffs tab;
7. the scoreboard.

### 11.7 Status

- Game Day is **under visual review**.
- Inline editing and contextual taxi promotion are the working direction.
- D3 and the contract execution policies are unchanged.
- Players is next.
