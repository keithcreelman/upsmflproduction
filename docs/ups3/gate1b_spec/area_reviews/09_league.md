# Area review 09 · League

UPS Desktop 2.0 (#1739). First pass, 2026-12-17. Reference: [Document 2 §9](../02_PAGE_SPECIFICATIONS.md#9-league). Gate 1B is under review. Gate 1C, Gate 2, implementation, merging and deployment are not authorized. #1754 stays unmerged.

## 1. What it is supposed to accomplish
League is the shared record everyone sees the same way: standings, scores, franchises, transactions, history and the calendar. It answers "where does everyone stand", "who is this franchise", "what happened" and "when is the next date". It holds no owner actions. Every action links to the page where it is made.

## 2. What exists today (reuse, don't rebuild)
| Today | What it has | Desktop 2.0 |
|---|---|---|
| Desktop standings (`site/standings/mfl_hpm_standings_v2.html`) | Full League, Divisions, Playoff Picture, Forecast, Weekly, Trends, Playoff Bracket, Historical Finishes, 3-Year Eras, Best ever / Worst ever | Standings tab (Overall, Divisions, All-Play, Weekly, Trends, Bracket). Historical views move to History |
| Standings history data (2010–2026 seasons, All-Play by week, head-to-head 2012 and 2020–2025, champions) | Facts already in the repo | History, Franchises |
| Mobile 2.0 League view (`site/m/views/league.js`) | Seeds table, bracket, divisions, weekly, team detail, salary summary, Tale of the Tape; help panels ("How seeding works", "Why this order", "Magic numbers") | Same data and help text, reused as contextual help |
| Reports (`site/reports/`) | Contracts report, historical reports | History › Contracts, Season by Season |
| Rookie Draft and auction history | Pick history 2012–2026, draft-day trades, auction results | History › Drafts, Auctions (shared with the seasonal pages) |

## 3. Proposed structure
| Tab | Default content | Notes |
|---|---|---|
| **Standings** (default) | Overall table: record, division record, All-Play, points for and against, lineup efficiency. Division leaders. Playoff picture ⊕ collapsed | The official tiebreak order comes from the rules and is shown in "How seeding works". Every franchise name opens the franchise slide-over |
| **Scores & Schedule** | Every week, every matchup | Same data as Game Day; no second scoring display |
| **Franchises** | One page per franchise: 2026 summary, roster and contracts (Front Office components, read-only), cap outlook, picks (original vs current), season by season, trades and transactions, identity | Records are **franchise slot** records (a franchise can change hands); the caveat is shown. Head-to-head "vs you" needs sign-in |
| **Transactions** | Every move, filterable by type, team and week, including contract moves | Moves made directly in MFL are missing from the contract log today (a data gap, not a design item) |
| **History** | Champions · Records · Rivalries & Head-to-Head · Drafts · Auctions · Trades · Contracts · Season by Season | Each sub-tab holds only its own content. Team names as they were that year. No owner names |
| **Calendar** | Every league date from the one deadline source; subscribe link | 2027 dates are not configured yet; the tab says so instead of guessing |

## 4. Visual study (private)
Five frames, real 2026 standings from MFL's public export (read 2026-12-17) and the repo's existing history data. Franchise names only; no writes. Frames: Standings (Dark), Franchise page (Light), History and Calendar (Dark), plus the utility and commissioner frames reviewed in [area review 10](10_utility_commissioner_onboarding.md).

## 5. Challenges and gaps
- **Forecast:** stale since week 11. The playoff picture shows server-computed clinch and elimination only, and the forecast stays collapsed until Keith decides whether to keep it.
- **Head-to-head coverage:** 2012 and 2020–2025 only. The gap is stated inline and never filled with estimates.
- **Historical seeds:** a backend fix comes first (#1329).
- **Scoring eras:** cross-era records are split or normalized. The existing "3-Year Eras" view is the starting point; normalization methods belong to Advanced Analytics.
- **Owner names:** the history data files contain owner names. The pages show franchise names only; the data-file question stays with its own workstream.
- **Records:** "Best ever" and "Worst ever" are kept as facts. Any composite ranking needs approval.

## 6. Open questions (for the formal review, one at a time)
1. Keep the playoff forecast (with "estimate" and its update time), or remove it until it can be kept current?
2. Franchise pages: should "season by season" show the franchise name used that year (recommended), or the current name with the old one beside it?
3. Transactions: show contract moves only when a source exists (recommended), or mark MFL-direct moves as "contract details unavailable"?
