# Area review 01 · Home

UPS Desktop 2.0 (#1739). Prepared 2026-12-16 for Keith's review. **Gate 1B is under review; this approves nothing by itself.**

> **Outcome (Keith, 2026-12-16):** the five-section **conceptual structure is accepted for continued refinement. Final visual approval is pending.** Home is an orientation and action-discovery page, not an analytics dashboard. Keith's direction and this session's response are in §11, which **supersedes** §3a and §10 where they differ. Branding is a separate workstream: Home uses the placeholder league mark and existing franchise art and waits for neither. Reference: [Document 2 §1](../02_PAGE_SPECIFICATIONS.md#1-home). The visual study is private and shared with Keith directly.

---

## 1. What Home is supposed to accomplish

In one glance, an owner learns:
1. whether anything needs them, and by when;
2. how their week (or the current league event) is going;
3. what the league is talking about, through UPS Center and UPS Wire.

Then Home sends them to the page where they act. Home summarizes; it does not repeat Game Day, Front Office or League.

## 2. Navigation and tabs

Home has **no tabs**. It is one page whose sections reorder with the season. The four-layer shell is the one approved in area review 00. The UPS Center link stays in the utility bar and footer as well.

## 3. What owners see by default

Five sections, top to bottom. The second section and the order of the last three change with the season (§3a).

| # | Section | What it holds |
|---|---|---|
| 1 | **Needs You** | Each item that needs the owner, ordered by deadline: what, by when, and a button to the page where they act. When nothing is needed, one line says so. |
| 2 | **Spotlight** | The one thing that matters most in this phase: my matchups in season; my playoff path in Weeks 15–17; the next event and what to prepare in the offseason. |
| 3 | **UPS Center and UPS Wire** | Current coverage as editorial, not a link: the latest UPS Center issue (kicker, headline, one-line summary, read time, its sections), plus two or three recent UPS Wire headlines (Trade Desk, Previews, Dispatches). |
| 4 | **My snapshot** | Three short summaries, each linking to its workspace: standings position, cap this season and next, and the next matchup or event. |
| 5 | **League pulse** | The five latest league moves (trades, signings, drops), each opening the move. |

The slogan "What can Brown do for you?" does not appear on Home by default (§6).

### 3a. What changes during the year (first draft, superseded by §11.3)

| Phase | Spotlight | Needs You typically holds | UPS Center position |
|---|---|---|---|
| **Regular season** | My 2–3 matchups this week: live scores, players left to play, projected finish | Lineup gaps before the first lock; trade offers waiting; IR or taxi moves due. ~~blind bids losing~~ (withdrawn: blind bids stay confidential; see §11) | Third, under the matchups |
| **Trade deadline week** | Offers and the time left before MFL's trade lock | Offers waiting, with the lock time | Third |
| **Playoffs (Weeks 15–17)** | My path: this week's opponent, what a win or a loss means, and what is at stake for draft position | The lineup, for teams still playing | Third. The playoff preview issue leads it |
| **Season close** | Final result, the champion, and the draft order | Usually nothing | **Second**: the season review leads |
| **Contract season** (from the tag window, 2027-01-08) | Contract decisions and deadlines, and three-season cap | Tag, extension and other contract deadlines; the status of requests sent to the commissioner | Second |
| **Rookie Draft and Expired Rookie Auction (May)** | On the clock and my picks; the auction window | My pick is due; bids in the auction | Third |
| **Free Agent Auction (late July)** | Spending power (labeled with which limit it is), nominations left, auctions I lead | Nominations due; auctions where I've been outbid | Third |
| **Cutdown** | Roster above the limit, and by when | Players to release, and by when | Third |

Phase dates come from the one league calendar (readiness RR-03, RR-04), never from a month rule.

## 4. Deeper exploration

- Every item in Needs You, Spotlight and My snapshot opens its full workspace: Game Day, Front Office, Market, League, or the event page.
- **League year strip** ⊕: collapsed to one line (current phase and next date); opens to show the year.
- **Calendar** in the utility bar: the next 30 days.
- Player and franchise names open their slide-overs.
- The **UPS Center** section opens the issue; each section name opens that section; "All coverage" opens UPS Wire.

## 5. Existing functionality preserved

From today's Home Hub:
- identity bar;
- matchups and live score;
- lineup summary;
- league pulse;
- news;
- the waivers panel, read-only;
- the draft-pick note.

**Moves to its proper page, linked from Home:**

| Item | Moves to |
|---|---|
| KPI tile rows | Each page's header |
| Standings tables, week scores, champions | League |
| Matchup analytics | Game Day |
| 2027 cap and expiring contracts | Front Office |
| "On The Block" editor | Market › Trade Block (with a warning, since it posts publicly) |
| Endpoint-health footer | Commissioner › Data Quality |

## 6. What is new

- **Needs You** gathers every action item in one list, with held contract requests and their status (applied, recorded for the commissioner, declined or not confirmed). Held status needs the owner receipt view (readiness RR-07).
- **The spotlight** follows the league calendar.
- **UPS Center and UPS Wire get an editorial home** on the front page, rising to second place when there is less live action.
- **My snapshot** gives concise summaries instead of copied workspaces.
- **Branding:** the header shows the UPS league mark. The slogan is kept for special moments: the welcome screen, the season close or championship issue, and league information. It is never a fixture on Home.

## 7. Visual study (private)

One page showing Home in three states, using the approved shell:
1. **Regular season, Week 9:** a lineup gap in Needs You, the matchups spotlight, and the UPS Center issue.
2. **Playoffs, Week 15:** my path and the stakes, with the playoff preview issue.
3. **Offseason, contract season:** deadlines in Needs You, the next event, and UPS Center in second place.

A strip shows how the order changes through the year. The 2027 cap figures are 0008's contracts on file on 2026-12-15 ($129K committed, $171K room). All other scores, records and items are labeled sample content. The study uses franchise names only, and the UPS mark is a text placeholder until a league logo is approved.

## 8. Representative owner workflow: the Sunday-morning check (in season)

1. The owner opens Home. Needs You shows one item: an empty defensive back slot, with the first lock time.
2. **Fix lineup** opens Game Day › Lineup for this week, with the empty slot highlighted. The owner fills it and saves, and the result reads **Applied** (or "not confirmed — check on MFL", never a false success).
3. Back on Home, Needs You says "Nothing needs you right now." The spotlight shows the live matchups.
4. With time to spare, the owner opens the current UPS Center issue from the editorial section.

## 9. Dependencies and unresolved items

| Item | Effect on Home | Where it is handled |
|---|---|---|
| One week and phase source (RR-03, RR-04) | Which spotlight shows; lock times | Existing workstreams |
| One lineup count (#1648–#1653) | The lineup item in Needs You. Home, Game Day and Mobile 2.0 count differently today | Existing drafts |
| One cap calculation (RR-09) | Cap in My snapshot (taxi excluded) | #250 |
| Owner receipt view (RR-07) | Held-request status in Needs You | Needs an issue |
| UPS Wire index | Feeds the editorial section. It exists today as a static article index | Integration |
| Signed-out Home | League pulse, standings and UPS Center only; no Needs You, lineup or cap (#1682) | With the authentication review |
| Commissioner | The same Home for their own team, plus one "N held requests" chip; no admin panels | Commissioner workspace review |

## 10. Recommendation and feedback needed

**Recommendation:** approve the five-section Home as the working design. Needs You leads all year, the spotlight follows the calendar, and UPS Center rises to second place out of season.

**Feedback needed from Keith (three items):**
1. **UPS Center on Home:** is the current issue plus two or three Wire headlines the right weight? Should it ever lead the page, for example the morning a new issue is published?
2. **My snapshot:** are standings position, cap (this season and next) and the next matchup or event the right three?
3. **League pulse:** keep the five latest moves on Home, or rely on UPS Wire's Trade Desk and League › Transactions?

---

## 11. Review response · 2026-12-16

Keith accepted the structure and gave direction on each section. ChatGPT reviewed the specification independently. This section records where this session agrees, where it pushes back, and what the data can and cannot support. Keith decides.

### 11.1 Needs You

**Agree:**
- Actionable, time-sensitive items only, each with its deadline and a direct link to where the owner acts.
- A compact one-line status when nothing is due. The line keeps its place, so the page doesn't jump.
- Never "Nothing needs you" unless every check actually ran.

**Correction to my own first draft:** §3a listed "blind bids losing". That was wrong and is withdrawn. In-season waivers are blind. Home never shows, ranks or hints at another owner's bid. An owner sees only their own bids ("2 bids in · processed Thu 9 PM ET") as information, not as an item.

**Each check has three states.** The collapsed line reports them honestly:

| State | Shown as |
|---|---|
| All checks ran, nothing due | "Nothing needs you · checked 10:42 AM" |
| Something due | The item, with deadline and button |
| A check could not run (stale or unavailable data) | "Couldn't check lineups · open Game Day". Never folded into "clear" |

**Item by item, against what exists:**

| Item | Can it be checked today? | Note |
|---|---|---|
| Lineup problems | Yes | Needs the one lineup count (#1648–#1653). Home, Game Day and Mobile 2.0 count differently today |
| Contract deadlines | Yes | From the one league calendar (RR-03); never a month rule |
| Pending trade offers | Yes | Owner's own offers only |
| Auction nominations due | Yes | The worker already computes nomination windows per franchise (`/api/auction/nomination-status`) |
| Outbid in an auction | Yes, with a limit | The Free Agent Auction is open proxy bidding, so "you've been outbid" is legitimate. **Never show the leader's hidden proxy maximum** |
| Draft pick due | Yes | Rookie Draft on-the-clock state |
| Roster compliance | **Partly** | The roster maximum can be checked. The two QB limits are measured once, at the September contract deadline, and no code checks them today (`league_context_v1.md`). Home must not imply a QB check it doesn't run |
| Unresolved contract requests | **Not yet** | Needs the owner receipt view (RR-07). Until then Home says nothing about request status rather than implying none exist |

### 11.2 Seasonal spotlight

**Agree:** it is season-aware. The layout and navigation stay familiar, and owners out of contention still get something meaningful.

**Pushback, on complexity:** seven bespoke spotlight designs (regular season, playoffs, contract season, Rookie Draft, Expired Rookie Auction, Free Agent Auction, cutdown) would mean seven layouts to build, test and keep correct. I recommend **three templates** that the phases fill:
1. **Matchup:** the regular season and playoffs.
2. **Live event:** the Rookie Draft, Expired Rookie Auction and Free Agent Auction. Clock or window, my picks or my auctions, and a link to the event page.
3. **Deadline checklist:** contract season and cutdown. What is due, by when, and progress.

The spotlight's **position never changes**; only its contents do. This also withdraws my first draft's idea of moving UPS Center between second and third place by season (§3a).

**Teams out of contention, grounded in league rules.** The Toilet Bowl (the Hawktuah Bowl) decides Rookie Draft picks 1.01 to 1.06, and the championship side decides 1.07 to 1.12. So an eliminated team's Week 15–16 spotlight is its bracket game and **which pick it is playing for**. That is real stakes, not a consolation screen. Once a team has no game left, the spotlight turns to its offseason: next season's cap, contracts ending and its draft picks.

### 11.3 UPS Center and UPS Wire

**Agree:**
- The current issue plus two or three Wire headlines, shown as editorial rather than a link.
- A new issue or a major story can lead the page.
- It never displaces time-sensitive work.

**Pushback:** "sensible prioritization" still has to be a **written, testable rule** that owners can predict. It should not be a judgment the page makes differently each visit. Proposed rule: the editorial section moves up to lead, directly under Needs You, only when **all** of these hold:
- a UPS Center issue was published in the last 48 hours, **or** the story is marked featured (the Wire index already has `publishedAt` and `featured` fields);
- nothing in Needs You is due within 24 hours;
- no live event is running: games in progress, a draft clock, or an auction closing within 2 hours.

Otherwise it keeps its normal place. Rules this simple can be shown in Help, and the 48-hour, 24-hour and 2-hour values are Keith's to tune.

### 11.4 My snapshot

**Agree:** compact, phase-aware, no oversized tiles, and no matchup row when the spotlight already shows it (the study's "Next week" row is removed in season).

**Proposed rows** (three or four short lines, each opening its workspace):

| In season | Offseason |
|---|---|
| Record and standing ("6–2 · 2nd in division") | Cap room, this season and next |
| All-Play record | Roster count, against the limit, using the league's own counting rule |
| Cap room this season | Contracts ending, as a count. Anything due goes to Needs You instead |
| | Draft capital: picks by round and original owner |

**Data conditions:**
- **All-Play is already computed** in at least two places (Front Office and the Rookie Draft hub). Home must reuse one calculation, not add a third (§0 rule "One calculation per number").
- **Cap and roster numbers** show only from the one cap calculation (RR-09). Until it exists, Home links to Front Office instead of showing a figure that could disagree with it.
- **Draft capital** comes only from MFL's draft data. Pick *slots* are never inferred from standings, because the bracket decides them. Before the order is set, show "Round 1 (own) · Round 1 (from Hawks)", not "1.04".

### 11.5 League pulse

**Agree:** five recent items, a broader set of event types, a link to full history, and visibility rules respected.

**What the data supports:**

| Event | Source | Note |
|---|---|---|
| Trades, adds, drops, IR, taxi | MFL transactions | Available today |
| Waiver results | MFL transactions after processing | Winning results only, after the run. Never pending or losing bids |
| Auction wins | MFL transactions | Available today |
| Rookie Draft selections | MFL draft results | Available today |
| **Completed** contract actions (extensions, restructures, tags) | UPS's own contract log | **Not in MFL's feed.** It needs a member-safe projection: completed actions only, never requests, pending items or dry runs |

**Pushback:** IR and taxi moves are frequent and low-interest. They would crowd five slots. I recommend Home shows trades, auction wins, waiver winners, draft picks and completed contract actions by default, with IR and taxi moves left to the full history. Full history already exists as MFL's transaction report. 2.0 links to League › Transactions and does not rebuild it on Home.

### 11.6 Summary for Keith and ChatGPT

| | |
|---|---|
| **Agree** | Five-section structure; Needs You rules; compact empty state; editorial weight; phase-aware snapshot; broader pulse |
| **Disagree or refine** | Seven spotlight designs → three templates; "sensible prioritization" → a written rule; IR and taxi moves out of the default pulse |
| **Unnecessary complexity avoided** | Bespoke per-phase layouts; moving sections around by season; rebuilding transaction history on Home |
| **Existing functionality reused** | Nomination-window check; All-Play; Wire `publishedAt` and `featured`; MFL transaction report |
| **Data limits** | QB limits aren't checked by code; request status needs RR-07; cap needs RR-09; contract actions need a member-safe projection; pick slots only from MFL |
| **Decision for Keith** | The editorial lead rule (§11.3), and its three time values |

**Visual review:** four desktop screenshots, 1280-pixel layout at 2× resolution, made from the unchanged study: regular season, playoffs and offseason in Dark, plus regular season in Light. They are private and shared with Keith directly. The study still shows its first-draft details (the "Next week" snapshot row, and UPS Center second in the offseason). Those are left unchanged for the independent visual review and will be revised after it.

---

## 12. Rulings · 2026-12-16 (fourth review)

| Topic | Ruling |
|---|---|
| Structure | Accepted for continued refinement. **Final visual approval is pending.** |
| Needs You | Compact when nothing is due. Unavailable and stale checks are explicit. Blind bids are never exposed |
| Spotlight | Three reusable templates, consistent placement. Hawktuah Bowl and draft position count as real stakes |
| Snapshot | Phase-specific |
| League pulse | Routine IR and taxi moves stay out of the default five but remain in full history |
| **Editorial lead rule** | **Settled for this review** (§11.3): an issue within 48 hours or featured coverage; no obligation due within 24 hours; no live games, draft clock or auction closing within 2 hours. Needs You stays first and accessible. **An unavailable check never counts as "nothing due".** |

**How the rulings are applied:**
- **Thresholds** are internal configuration defaults (48 hours, 24 hours, 2 hours). There is no commissioner settings screen at launch; values are tuned later from real use.
- **Featured coverage expires.** The Wire index's `featured` flag lets a story lead only within **7 days of its `publishedAt`**, which is also an internal default. A flag nobody clears can never pin a story to the top. After that, the story sits in its normal place like any other.
- **Shared templates, distinct events.** The live-event template shares its frame (clock or window, my items, link to the event page) but not its contents:

| Event | What its spotlight shows |
|---|---|
| **Rookie Draft** | On the clock, my picks and the time left |
| **Expired Rookie Auction** | Its own nomination window (at most one per 12-hour window, no mandatory nomination) and its 36-hour locks |
| **Free Agent Auction** | Spending power labeled with which limit it is, the mandatory nominations left today, and auctions I lead or have lost |

  Each keeps its own rules text and terms. They are never made to look like the same event.

---

## 13. Independent visual review · 2026-12-16

**Finding (Keith, with ChatGPT):** the structure holds, but Home **overcorrected**. Removing clutter also removed the sports personality of the original Prime Time Home, so it reads like an administrative portal. Targeted visual refinement is required; no wholesale redesign.

### 13.1 How personality comes back without clutter

The rule for the refinement: **personality comes from the data, not from extra panels.** Every element added back is a fact an owner reads. Decoration that only restates a fact stays out; the split bars and share-of-points bars were removed for that reason (Document 3A, GD1-06 and GD2-06).

| Restore | How | Stays out |
|---|---|---|
| **Franchise identity** | The existing MFL franchise marks (temporary art is fine) beside every team name in matchups, the bracket path and the pulse | Banners and large backdrops (privacy review, D5) |
| **Score hierarchy** | The Prime Time score bug (GD2-05, marked KEEP in the audit): large condensed score, margin ("+14.3"), projected final, players left. **One compact bug per opponent** in 2- and 3-opponent weeks (multi-opponent weeks are in canon) | The All-Play bar chart (a header line already says "All-Play 9th") |
| **Playoff stakes** | A compact **bracket path** (my game, then the next round) and a line on what is at stake (§13.2) | Two full brackets. They live in Game Day › Playoffs |
| **Editorial voice** | Story headlines lead (§13.3) | A text-only "announcement" box |
| **League pulse** | The real assets, franchise marks and time (§13.4) | Vague summaries |

### 13.2 Playoffs: UPS-specific stakes

The spotlight shows the owner's own stakes in one line each, with a link to Game Day › Playoffs:

| Owner's situation | What the spotlight shows |
|---|---|
| Still alive for the championship | The bracket path |
| In the Hawktuah Bowl | The bracket path, plus which picks are at stake under the bracket rule. Example: "Win: 1.05 · Lose: 1.06" |
| Owns another franchise's pick | "You own Hawks' 1st: their game today decides between 1.07 and 1.08" |
| No game left | Its final result, its pick, and its offseason |

**Data condition (challenge to my own wording):**
- Pick stakes come from the **canon bracket rule** (`league_context_v1.md`, draft order). That is a rule explanation, not an assignment. The final slot shows only once MFL's draft order has it, never inferred from standings.
- Pick ownership comes from MFL's pick data.

### 13.3 UPS Center and Wire

- **The lead story's headline leads**, with its section, dek and read time. The issue name becomes the kicker.
- Up to **three secondary headlines**.
- **Optional art:**
  - only images already approved for the Wire;
  - the layout must look complete without any image;
  - no new artwork per article.
- **One image to avoid:** the 2026 forecast hero carries a badge resembling the shipping company's shield. It stays out until that asset is replaced (a separate change that needs Keith's go).
- The settled editorial lead rule is unchanged.

### 13.4 League pulse

Each item shows:
- the franchise marks;
- **the actual assets**, for example: "Hawks get Player A + 2027 2nd (from L.A. Looks) · Cleon Ca$h get Player B";
- the transaction time.

The feed still shows five items by default, links to full history, and keeps routine IR and taxi moves out of the default.

### 13.5 My snapshot

- The redundant **"Next week" row is removed** in season, because the spotlight already shows the matchup.
- **Reconciling "four ending contracts" with Front Office's 18: the Home figure was wrong.** In 0008's record, **18 contracts end after 2026**. That matches Front Office's "Ending 18". Of those, **two are tag candidates** (Jacoby Brissett, CeeDee Lamb) and **one must go to auction** (Travis Etienne, on a 2026 tag). The study's "four" matches neither count, and I could not find its source.
- **Correction:** Home will say "18 contracts end after 2026 · 2 tag candidates", taking both numbers from Front Office's own counts. The phrase "four contracts" is withdrawn.

### 13.6 Status

- The structure stays accepted, and so does the editorial rule.
- **Targeted visual refinement is required**, especially the spotlight and editorial presentation. It is recorded here and comes back as one focused revision.
- It does not hold up Game Day.

## 14. Targeted refinement v2 (2026-12-17)

**Stage:** this is a revised visual study only. It is not approved, implemented or released. The private study was updated in place, and the frames and PDF are in Keith's private research folder. Navigation is out of scope here, and nothing was written to MFL, production or D1.

**What the frames use:** real MFL scores, projections, seeds, records, kickoffs, injury flags, pick ownership, transactions and trades; UPS Center issues from the Wire index; and 0008's contracts. Each frame carries a badge saying what is real. Sample: frame 3's offseason date and which Week 15 lineup is submitted.

**Frames:**
- H1: regular season, Week 13 at Sun 8:10 PM, Dark.
- H2: playoffs, Week 15, Dark.
- H3: offseason, Dark.
- H4: trade-deadline night, Light.
- Plus a 375px phone render of the study page.

| Correction (§13 and Approval Register Revision 2) | Where | Status |
|---|---|---|
| Franchise identity beside every team: matchups, bracket path, pulse | H1–H4 | Done, with temporary lettered marks. MFL's franchise art includes owners' names and photos, so it stays out until the privacy decision (D5) |
| Score hierarchy: your score once, each opponent beneath it with score, margin, projected final, players left and Leading/Trailing | H1 | Done (Game Day Option B) |
| Compact bracket path plus UPS-specific stakes: own pick at stake, "You own Gride's 1st", where your own 1st goes | H2 | Done. The stakes follow the bracket rule, with a note that the pick is set only once MFL's draft order records it |
| Editorial: the lead story's headline leads, with section, dek and read time; the issue name as kicker; up to 3 secondary headlines; complete without an image; no 2026 forecast hero | H1–H4 | Done, with real issue section headlines |
| Pulse: marks, actual assets (picks with original team), time, 5 items, routine IR/taxi excluded | H1, H2, H4 | Done |
| Snapshot: no in-season "Next week" row | H1, H2 | Done |
| "18 contracts end after 2026 · 2 tag candidates" replaces "four contracts" | H2, H3 | Done |
| 2027 cap $129K committed, $171K room | H1–H4 | Done |
| No "Extend" on contracts ending in 2026 | H3 | Done: the Needs You item offers tag or auction only |

**Gaps:**
- The season-close issue isn't written yet, so H3 holds the latest real issue in that slot.
- In H4, the issue's lead subhead names an owner, so a section headline stands in.
