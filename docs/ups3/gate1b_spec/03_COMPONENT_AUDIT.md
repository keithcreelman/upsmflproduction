# Document 3 · Component and visualization audit

Part of the UPS Desktop 2.0 Gate 1B specification (#1739). Row-by-row evidence is in [`03A_COMPONENT_MATRICES.md`](03A_COMPONENT_MATRICES.md); you do not need it to review this document.

**Status:** audit of the 30 Gate 1B study boards (14 original, 16 revision 2), done 2026-12-15 by reading the rendered boards and their generators. No board was changed.

---

## Summary

**302 components** were audited. Each got one disposition:

| Disposition | Meaning | Count |
|---|---|---|
| **KEEP** | Right component, right place | 87 |
| **REFINE** | Right idea; needs a fix (data, labeling, contrast, density) | 88 |
| **MOVE** | Useful, but belongs on another page or tab | 56 |
| **MERGE** | Duplicates another component; combine them | 33 |
| **COLLAPSE** | Keep, but closed by default (⊕) | 23 |
| **REMOVE** | Not a product component | 15 |

**No capability is removed.** All 15 removals are one of: a designer's note shown as a panel, "Actual/Computed" data badges that a quiet source line replaces, an internal engineering note, a decorative bar that encodes nothing, or the revision-1 placeholder that revision-2 tabs replaced. Each is redirected to the decision record, the design specification or a Methods page.

| Board group | Boards | Components | Keep | Refine | Move | Merge | Collapse | Remove |
|---|---|---|---|---|---|---|---|---|
| Home, Front Office, Player, Market, Trade Room, Main | 10 | 139 | 48 | 40 | 34 | 2 | 5 | 10 |
| Game Day (incl. Light and High Contrast), Statistics, History | 8 | 76 | 20 | 17 | 17 | 8 | 9 | 5 |
| Free Agent Auction, Rookie Draft | 12 | 87 | 19 | 31 | 5 | 23 | 9 | 0 |
| **Total** | **30** | **302** | **87** | **88** | **56** | **33** | **23** | **15** |

### The ten findings that matter most

1. **Game Day does not let an owner set a lineup**, which is the page's first job. The original board is a post-week review; revision 2 hides "Lineup" behind a button with no bench, status or validity check.
2. **Wrong numbers on pages owners act on.** Home shows 2027 committed as $137K (it counts taxi); the correct figure is $129K and $171K room, which only Front Office revision 2 shows. Home Offseason offers "Extend" on four contracts that can only be tagged or go to auction.
3. **Market misleads on timing and value.** The window chip said "Blind bids open" on a Tuesday (by rule, Tuesday is first-come adds; blind bids open Thursday). "Last 4 PPG" averages only games played, so one-game players rank first.
4. **Revision 2 dropped things owners need.** Free Agent Auction lost the **Nominate** action (mandatory and fined when missed) and its tabs; also the contract-type column, "Just won", "Your picks", Rookie Draft rounds 3–6 and the pick ownership grid. These come back; they are not new builds.
5. **Repeated numbers are the main "AI dashboard" tell.** My score appears 9 times on one Game Day board; Bijan's "$14K → $56K" appears in 6 places; every event board opens with a row of KPI tiles that repeat the body.
6. **Pages hold other pages' content.** Home Playoffs carries Game Day analytics, League standings and Front Office cap panels. Player revision 2 shows every tab on Overview. History's Champions view holds five other tabs.
7. **Two Statistics visuals must not ship as fact.** The position drop-off chart uses rank 1 minus rank 12, which overstates tight-end scarcity about twice; single-week records are wrong for WR, K and DB.
8. **Banners are not publishable.** Nine of twelve print an owner's name; at least one appears to include a real person; one has a profane slogan. Ring marks stay; banners wait for Franchise Appearance and a privacy review.
9. **Theme contrast fails in places.** High Contrast is worse than Dark for the LIVE badge (2.0:1). Light theme position colors as text fall to 1.35–1.95:1; one franchise yellow is 1.5:1 on white. See §E.
10. **The plain components are the best ones:** the spending-power ledger, outbid list, open-auctions table, pick clock, pick ownership grid, bracket and trade tables, disabled actions with a reason and date, and position chips with labels.

---

## A. Where things move

| From (board) | Component | To |
|---|---|---|
| Home Playoffs | Positional comparison chart, team sparklines, matchup narrative | Game Day › My Matchups ⊕ |
| Home Playoffs | Standings, week results, recent champions | League › Standings, Scores, History |
| Home (both) | 2027 cap panel, biggest expiring contracts | Front Office › Cap Plan, Contract Actions |
| Home | "On The Block" editor | Market › Trade Block (with a warning that it posts publicly) |
| Home | Endpoint-health footer | Commissioner › Data Quality |
| Front Office | Sidebar (action sheet, cap bars, positional analysis) | Action sheet becomes a slide-over; analysis moves to Free Agent Auction › Prep |
| Front Office revision 2 | 2027 offseason decision sheet | Contract Actions, shown when the window is open |
| Player revision 2 | Game log, career, peers, timeline on Overview | Their own tabs |
| Game Day | Game grid + All-Play bars | **Merge** into one Scoreboard table |
| Statistics original | Leaders, compare vs leader, scarcity, records | Statistics tabs (Leaders, Compare, Charts); scarcity held as a proposal |
| History revision 2 | All-Play, rivalries, eras, coverage on Champions | Records, Rivalries, Methods; coverage to "About this data" |
| Auction and Draft boards | Draft history beside live prep | Past Drafts, or ⊕ per pick |
| Auction and Draft boards | Shortlist and queue | Shortlist lives in Players; the draft queue stays |
| Any board | Lifecycle strip | Home only (collapsible); elsewhere the Calendar slide-over |
| Any board | Design notes, the max-bid decision chip, the draft hub inventory | Decision record; not on owner pages |

---

## B. Visualization audit

Every chart on the 30 boards was checked for: purpose, metric and exact calculation, source, coverage, limitations, the decision it supports, why a chart beats a table, default visibility, and validation status. Full entries are in the appendix. The verdicts:

### Earn a default place (shown on arrival)

| Visualization | Page | Why a chart | Status |
|---|---|---|---|
| Live score bug (current, projected margin) | Game Day | It is the page's one hero figure | Live scores reconcile; projection labeled an estimate |
| Still to play, grouped by kickoff | Game Day | Grouping by time is the decision (late swaps) | Live; needs the bench added |
| Player weekly points chart | Player page | A real pattern over time | Validated |
| Brackets | Game Day › Playoffs, League | A bracket beats a table for paths | UPS bracket validated; Toilet Bowl seed mapping unverified |
| Spending-power ledger (a table, not a chart) | Free Agent Auction › Prep | Explains the max bid line by line | Formula is under decision (Appendix A of Document 6) |
| Pick ownership grid | Rookie Draft › Prep | Shows 12 teams × 6 rounds at once | Validated from MFL; no projected slots |
| Spend by team (thin bars, numbers primary) | Free Agent Auction › Results | Scan aid | Validated |

### Opt-in (⊕ or on Charts), with fixes

| Visualization | Page | Fix required |
|---|---|---|
| Weekly heat map | Statistics | Off by default; thresholds (top N per position) need a ruling |
| Scatter (opportunity vs points) | Statistics › Charts | Axis values, medians not midpoints, distinct colors, full population |
| Positional comparison (both teams) | Game Day ⊕ | Draw the league average; trailing side not gray |
| Champion vs best All-Play team | History › Champions | Zero-based axis (revision 2 fixed it); toggle on the table |
| Scoring by era | History › Records ⊕ | Label 2026 as partial |
| "What the bench left" | Game Day, final weeks only | Never beside the live lineup |
| Budgets now (room, max legal bid, open spots) | Auction Room ⊕ | Replaces the committed-money chart, which answered the wrong question |
| Market share by position | Auction › Comparables | Several seasons side by side, or one sentence |

### Replace with a table or a number

Split score bars (no meaning), All-Play bars, team sparklines on separate scales, per-row roster sparklines (a 5-point defender looks like a WR2), points per $1K bars (look like a grade), compare-vs-leader bars, unit box-score logos, NFL ticker as a second game column.

### Not shown until approved or corrected

| Visualization | Reason |
|---|---|
| Position drop-off (rank 1 − rank 12) | Invalid method; replacement level is only a proposal |
| Single-week records | Wrong for WR, K and DB |
| xFP rows and values | Not approved for display |
| Draft or auction grades | Method not approved |
| Slot-history tables across scoring eras | Compare only within an era, or split by era |
| Consensus rank for IDP | Often a single source; the superflex caveat was backward |

---

## C. Visual patterns

Counted on the rendered boards:

| Pattern | Typical count | Verdict |
|---|---|---|
| Bordered rounded panels with an uppercase title | 7–11 per page; Home Playoffs 10 panels and 27 inner boxes; Market 46 bordered boxes | **Overused.** Everything has equal weight, so nothing leads. |
| KPI tile rows | Every event board; Player six tiles | **Replace** with one inline stat line. |
| Numerals ≥ 28 px | 4–7 per page, including "EXPIRING 18" at 56 px and "Not available" at 32 px | **Limit to two per page**, for the page's primary figure. |
| Sparklines | 35 per Front Office table, each on its own scale | **Remove** unless on a shared scale with a reference. |
| Progress and share bars | Cap bars, butterfly bars, per-$1K bars | **Keep only** where the bar is the comparison (cap used vs cap). |
| Badges and chips | Up to 14 per page | **Keep** decision chips ("Must go to auction") and status (Live, Estimate, Proposed, Unverified). **Remove** ACTUAL / COMPUTED. |
| Condensed uppercase headings and letter-spaced labels | 17–21 per page on Home and Front Office | **Reduce** to page and section titles; labels in sentence case. |
| Repeated KPIs | Same figure in 3–9 places | **One home per number**; other pages link to it. |
| Decorative hero treatments (logo watermark, color wash, "VS" in 40 px) | Home, Player, Front Office | **Game Day only**, once. |
| Auto-written "insight" sentences | Most pages | Keep only when templated from data and sourced; no editorializing. |
| Design notes shown as panels | Main, Home, Player | **Remove** from product pages. |

### Visual rules for the refinement round

**Keith, 2026-12-16:** use this audit as the basis for targeted refinements, but do not replace excessive complexity with a bland, overly restrictive design. Prime Time's player profile and franchise-specific matchup presentation work well and stay. The rules below are **design principles**, applied with judgment. Repetition is acceptable when it gives useful context; unnecessary duplication is what goes.

1. **A clear lead element per page (principle, not a hard limit)** (Home: Needs You · Front Office: roster table · Game Day: live score and lineup · Player: header and weekly chart · Market: status strip and pool · Trade: the builder · Auction: my bids and Nominate · Draft: the clock or pick grid). Everything else is secondary, separated by spacing and a hairline, not cards.
2. **Bordered panels only for things you act on or move** (a bid group, an action sheet, a trade side), not for read-only text.
3. **Few large numerals**: large type is for the figures that matter most on the page, not for every number. A strong secondary treatment is fine where it earns its place.
4. **A chart only when shape over time or a comparison is the point**, with shared scales and a labeled reference line. No chart of fewer than four values.
5. **Uppercase condensed type for page and section titles only.** Labels in sentence case. At most one letter-spaced eyebrow per page.
6. **Badges only for non-plain data** (Estimate, Proposed, Unverified, Not available, Replay, Live) and for decision chips.
7. **Franchise color is identity, not data:** stripes and rings, always with a name or abbreviation. Data colors come from one neutral ramp plus status colors.
8. **No design notes in the product.** Rationale goes in the decision record; data status goes in an "About this data" footer.
9. **Every theme token passes 4.5:1 for text and 3:1 for marks**, in Light, Dark and High Contrast, before a board is shown.

---

## D. Revision-2 regressions to restore (not new builds)

| Area | Restore |
|---|---|
| Free Agent Auction | **Nominate** action and "Nominations left today"; tabs between Prep, Room, Results, Comparables and the Expired Rookie Auction; contract-type column; "Just won"; full candidate lists (capped at 18 today) |
| Rookie Draft | Pick ownership grid (December to May landing); "Your picks" view; rounds 3–6 in results; open taxi spots |
| Game Day | Freshness line ("Updated 2:41 PM"); Playoffs tab |
| Expired Rookie Auction | Has no board at all; needs one |

---

## E. Theme contrast findings

| Theme | Failure | Ratio | Fix |
|---|---|---|---|
| Dark | LIVE badge and NFL ticker label, white on pink | 2.4:1 | Darker ground |
| High Contrast | Same elements | 2.0:1 (worse than Dark) | High Contrast must never be below Dark |
| Light | Position colors as text on white (RB, TE, WR, K/P) | 1.35–1.95:1 | Darker position tokens per theme |
| Light | IR text pink | 1.96:1 | Theme token |
| Light | Active sub-tab | 3.09:1 | Use the theme's accent ink |
| Light | Team-color bars not adjusted (one yellow) | 1.5:1 | Per-theme franchise tokens (Franchise Appearance contrast rules) |
| All | Two franchise colors on the player chart | 1.09:1 apart | Second team uses its secondary color |
| All | Running backs and "your players" in the same green on the scatter | 1.08:1 | Distinct series colors |
| All | All-Play rows and box-score columns identify teams by logo only | — | Always pair with a name or abbreviation |
