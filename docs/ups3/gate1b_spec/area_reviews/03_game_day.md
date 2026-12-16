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
