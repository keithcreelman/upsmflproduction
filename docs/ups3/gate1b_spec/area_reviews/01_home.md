# Area review 01 · Home

UPS Desktop 2.0 (#1739). Prepared 2026-12-16 for Keith's review. **Gate 1B is under review; this approves nothing by itself.** Reference: [Document 2 §1](../02_PAGE_SPECIFICATIONS.md#1-home). The visual study is private and shared with Keith directly.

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

### 3a. What changes during the year

| Phase | Spotlight | Needs You typically holds | UPS Center position |
|---|---|---|---|
| **Regular season** | My 2–3 matchups this week: live scores, players left to play, projected finish | Lineup gaps before the first lock; blind bids losing; trade offers waiting; IR or taxi moves due | Third, under the matchups |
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
