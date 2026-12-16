# Area review 02 · Front Office

UPS Desktop 2.0 (#1739). Started 2026-12-16 from the existing specification. No new discovery was done. **Gate 1B is under review; this approves nothing by itself.**

- Reference: [Document 2 §2](../02_PAGE_SPECIFICATIONS.md#2-front-office), the component rows FO-01 to FO-15 in [Document 3A](../03A_COMPONENT_MATRICES.md), and journey J3.
- **D3, contract execution policy, is a separate decision** (§11). Nothing here changes a route, an owner write path or any commissioner-hold behavior.

---

## 1. What Front Office is supposed to accomplish

Front Office is where an owner manages the roster as a set of contracts. It answers:
- What does each player cost this season and in the next two?
- Who is ending, and what can I do with each?
- What would an action cost and change, before I commit?
- What picks and penalties do I carry?
- What happened to the requests I sent?

## 2. Navigation and tabs

| Tab | Purpose |
|---|---|
| **Roster & Contracts** (default) | The roster as contracts |
| **Cap Plan** | This season and the next two, plus private "what if" scenarios |
| **Contract Actions** | What I can do now and by when, plus **My requests** |
| **Draft Picks** | Picks I own, by season and round, with origin |
| **Adjustments & Penalties** | Charges and credits, this season and next |
| **Activity & History** | My moves and contract history |

- Trades belong to Market. Front Office links to the Trade Builder with the player selected.
- The lineup belongs to Game Day; Front Office shows a read-only link (component FO-03).

## 3. What owners see by default

**Header (one line, not tiles):**
- cap used and room this season;
- the roster count against the limit for today's date (27 minimum; 35, then 30);
- loaded contracts ("3 of 5");
- the cap floor.

**Table:** grouped by position, with:
- player, position, NFL team;
- status, shown only when it isn't Active (IR, taxi);
- this season's points;
- contract type and years left;
- salary this season and the next two seasons;
- an **eligibility chip** that says what can be done and by when ("Extend by Sep 5", "Tag candidate", "Must go to auction").

**Clicking a row** opens the player slide-over, contract first. It keeps today's best pattern: every action listed, and each unavailable one shows the reason and the date it opens.

## 4. Deeper exploration

- **Column picker:**
  - guaranteed amount, labeled honestly (FO-11: today's figure is a signing note, not the cut cost);
  - TCV, acquisition, and position subtotals.
- **Production view** with a shared scale per position (FO-08 fix).
- **Cap Plan scenarios** (see §11.1 on scope).
- **Contract Actions:** every eligible action across the roster, grouped by kind, with deadlines.

## 5. Existing functionality preserved

From today's desktop Front Office and roster workbench:
- the roster and contract columns;
- the three salary-year columns ("the most useful columns on the page", FO-10);
- eligibility logic;
- disabled-with-reason actions;
- quick filters (All, Expiring, IR & taxi);
- the action sheets for extension, MYM, MYAC, restructure, tag, drop, IR and taxi;
- extension previews;
- the MYAC ladder for auction wins.

Every one of these is kept. **Desktop 2.0 changes how they are presented, not where they send.** Any change of destination is D3.

## 6. What is new

- **One header line** with the roster limit, loaded count and cap floor. All three are computed but not shown together today.
- **Position subtotals**, computed in the code but never shown.
- **My requests:** every contract request the owner sent, with its status. Today an owner who sends a request from desktop cannot see it again (readiness RR-07).
- **One confirm step for every action.** It states, before the owner presses it:
  - what changes;
  - the cap effect this season and the next two;
  - the deadline;
  - whether the action **applies now** or **is recorded for the commissioner**.
- **Draft Picks** shows picks by season and round with origin, and forfeited picks. Slots appear only once MFL's draft order sets them; they are never inferred from standings.

## 7. Visual study

Pending. The private canvas boards (Front Office v2 and its compact variant) are the starting point. A focused study follows once Keith has seen this package and D3. It will show:
- the header line;
- the table with chips;
- the slide-over;
- the confirm step for an action that applies now and one that is recorded for the commissioner.

## 8. Representative owner workflow

**Extending a player** (journey J3). The full flow is in [Document 2 §2.8](../02_PAGE_SPECIFICATIONS.md#28-end-to-end-owner-experience-extending-a-player): notice, compare, plan, confirm, result, follow-up. Step 4, "applies now or goes to the commissioner", is exactly what D3 decides.

## 9. Owner and commissioner: how the workflows differ

| | Owner | Commissioner |
|---|---|---|
| Own franchise | Full Front Office | The same, as an owner |
| Another franchise | No access to its actions | **Read-only "view as."** No actions from someone else's Front Office, so it is always clear who acted |
| Held requests | Sees their own, in My requests, with status | Works the league-wide queue in the Commissioner workspace (Document 2 §10). Home shows one "N held requests" chip |
| Applying a held request | — | From the queue, with its own confirm step. Never from the owner's page |

**Telling an applied action from one recorded for the commissioner.** Every result names its state in words:

| State | Example |
|---|---|
| Applied | "Extended. MFL shows his new contract" |
| Recorded for the commissioner | "Sent to the commissioner at 10:42 AM" |
| Declined | Shown with the reason |
| Not confirmed | "Don't resend. Check status" |

The state shows in the result, in My requests, and as a tag on the player row while it is pending. Color is never the only signal.

## 10. Dependencies and unresolved items

| Item | Effect on Front Office | Where it is handled |
|---|---|---|
| D3, execution policy per action | The confirm step and the result states | §11, Keith's decision |
| One cap calculation (RR-09) | Header, Cap Plan and the confirm step | #250 |
| Tag pricing (RR-05) | The tag price, calculated in three places today | #1714 and its drafts. Time-bound: the tag window opens 2027-01-08 |
| Truthful desktop outcomes (RR-06) | Today's desktop says "Extension submit failed" for a request it actually recorded (still on `main` as of 2026-12-16). The rookie option is refused and not saved (#1749 open) | Fix in today's desktop. Not a Desktop 2.0 task |
| Owner receipt view (RR-07) | My requests; Activity & History | Needs an issue and Keith's go (Worker change) |
| 2027 contract deadline in the calendar | Eligibility chips and the deadline in every action | Commissioner calendar |
| Adjustments ledger | Some penalties are attributed to "Player Unknown"; older seasons have gaps | Backend fix first |

---

## 11. Review response and decisions

### 11.1 Where this session pushes back on the existing specification

- ~~**Saved Cap Plan scenarios:** recommend session-only scenarios at launch.~~ **Withdrawn (§12.2):** today's Front Office already saves scenarios in the browser with no new storage, so that existing behavior is kept.
- **Contract Actions vs the row slide-over:** the tab must not become a second place to *start* the same action with different text. Proposed:
  - the tab lists what is possible and by when, plus My requests;
  - each "Extend" opens the **same** modal as the row;
  - there is one modal per action, used everywhere.
- **"Where your points come from" and the sparkline** (FO-15, FO-08) are analysis, not contract management. They move to Free Agent Auction › Prep and the Production view, as the audit already recommends.

### 11.2 D3 · contract execution policy (separate decision)

D3 stays open. Keith's conditions (Document 6, D3) require a per-action policy, a fallback, owner-visible states and proof against duplicates **before any routing change**.

**Current behavior below was verified against `main` on 2026-12-16 by reading the code**, not by live submission. "Owner route" means the server prices and checks the action and writes it to MFL with a read-back. **The proposed column is a recommendation for Keith, not a change.**

| Action | Desktop Front Office today | Phone app and Mobile 2.0 today | Proposed at Desktop 2.0 launch |
|---|---|---|---|
| **Extension** | Recorded for the commissioner, **shown as a failure** (RR-06) | **Applied** through the owner route | Applied through the owner route. **A material change for desktop; needs Keith's explicit approval** and a test-league proof first |
| **MYM** | **Applied** through the owner route (#1685) | **Applied** through the owner route | No change |
| **Restructure** | Recorded for the commissioner | Recorded for the commissioner | No change at launch |
| **Tag** | Recorded for the commissioner | Recorded for the commissioner | No change. The price must be fixed first (RR-05) |
| **MYAC** | Recorded for the commissioner | Recorded for the commissioner | No change |
| **Rookie option** | **Refused and not saved** | — | Recorded for the commissioner, once #1749 is released |
| **Classic MFL popup** (Lite Mode) | Same actions and routes as the phone sheet | — | **No change.** It uses the UPS server's routes and checks, unlike MFL's own pages. Making it read-only would remove working functionality. Keith decides |

**Fallback when the immediate path can't complete.** The owner sees **"Not changed"** with the reason, and nothing is recorded silently. The action is **not** quietly turned into a request for the commissioner. Converting it would change the outcome the owner chose without their knowledge. The owner can try again or choose another action.

**Pushback on the four states.** Applied, recorded for the commissioner, declined and not confirmed describe a request that was *submitted*. In practice there is a fifth, immediate result: **"Not changed"** (refused at submit, nothing saved), for example after a price change or a missed deadline. Recommend showing it as an immediate result only, not as a stored request state.

**Duplicate protection.** These are requirements, still to be proven:
- A resend after a lost or slow answer must never apply a contract twice. "Not confirmed" tells the owner not to resend and offers a status check instead.
- Each route's protection is proven in the test league (25625) before launch. The proof is a written test plan with evidence, not a dry run.
- Nothing is tested on the live league.

**Decision for Keith (D3), in order:**
1. Confirm the policy table: everything as today except the desktop extension.
2. Separately, approve or reject moving the **desktop extension** onto the owner route at launch (test-league proof first).
3. The Classic MFL popup: keep its actions (recommended) or make it read-only.

No routing, hold or containment behavior changes as a result of this document.

---

## 12. Review response · 2026-12-16 (fourth review)

**Keith accepted:**
- the six tabs as the working structure;
- one shared action component;
- five outcome states;
- D3 as a preliminary direction only (§12.5).

This section answers the four challenges ChatGPT raised. The focused visual study is done (§12.7).

### 12.1 Production in the roster: agree, with one difference

- **Where I agree:** production belongs in the default roster. **Today's Front Office already shows points, points per week and positional rank** beside the contract, and the study keeps all three as default columns. My earlier wording ("this season's points") understated that.
- **Where I differ: games played stays optional, not default.** Points per game already carries most of what it adds, and the default row is already wide: player, status, three production columns, contract, three salary years and an action.
- **Optional columns:** games played and "last 4 weeks", with column choices remembered in the browser. The sparkline stays out; its per-row scale was misleading (FO-08).
- **Data condition:** positional rank must be the same calculation as on Players and Statistics, not a Front Office copy.

### 12.2 Saved Cap Plan scenarios: I was wrong

Today's desktop Front Office already saves scenarios **in the browser only**:
- they are scoped to league, season and franchise;
- there are no network calls;
- planning never writes to MFL (Keith, 2026-08-01);
- each saved line carries a contract fingerprint, and a line whose player or contract changed is dropped with the reason when the scenario is reopened.

That needs no new storage or write path, so it is **kept as is**. No cloud sync and no sharing at launch.

### 12.3 One action component

There is one sheet per action, opened from the row, the slide-over, Contract Actions, Cap Plan and Home's Needs You. Prices, eligibility and deadlines come from the server, never from the page.

The sheet shows, before the button:
- the exact cost;
- the cap for three seasons after the action;
- loaded contracts after;
- "applies now" or "goes to the commissioner".

The roster row carries at most **one chip**, the most time-sensitive one. Everything else is in the slide-over, where each unavailable action says why and when it opens.

**Guaranteed at signing** (the contract note) and **cut cost today** (the server's drop preview) are always labeled separately. A preview, including a Cap Plan scenario, never reads as if something happened.

### 12.4 Commissioner efficiency: agree, with a guardrail

**Agree:** a read-only "view as" must not turn routine administration into a tour of unrelated pages.

**Proposal for the Commissioner review:**
- The read-only Front Office of another franchise gets one clearly marked **"Commissioner actions ▾"** menu in the player slide-over and the header.
- It lists only the commissioner tools that apply: apply or decline a held request, correct a contract, enter a cap adjustment, view the audit history.
- Each opens the commissioner tool **already filled in** with the franchise and player. It **requires a reason**, records who acted and why, and labels the change as a commissioner action everywhere it appears.

**Guardrail (my disagreement with a looser version):** no owner action buttons work in commissioner mode. There is no impersonation and no "act as this owner" path. Every commissioner write goes through a commissioner tool with its own confirmation and record. That keeps attribution unambiguous at the cost of one extra click.

### 12.5 D3 · preliminary direction (Keith, 2026-12-16)

| Action | Direction |
|---|---|
| Extension | Direct application through the validated owner route |
| MYM | Keep today's direct application |
| Restructure | Commissioner review |
| Tag | Commissioner review |
| MYAC | Commissioner review |
| Rookie option | Commissioner review, after the separate receipt fix (#1749) |
| Classic MFL popup | Keep its existing actions |

**This is a product direction, not authorization** to change routes, release PRs or change any hold. Moving the desktop extension needs evidence and an explicit go. The evidence checklist, all still **to do**:
1. deployed behavior compared with repository code;
2. identical pricing and eligibility across surfaces;
3. owner and commissioner authorization;
4. deadline enforcement;
5. fresh-state validation before writes;
6. read-back from MFL;
7. partial-write handling;
8. duplicate protection;
9. recovery from timeouts and uncertain outcomes;
10. receipt and audit visibility;
11. test-league proof.

**Existing fallbacks (verified by reading `main`, 2026-12-16):**

| Surface and action | When it falls back to a commissioner request | Status |
|---|---|---|
| Phone app and Mobile 2.0, extension and MYM | Only when the league's owner route is **switched off** (the server answers "not enabled", or it's an older server) | Released with the owner routes. Explicit |
| Desktop Front Office, MYM (#1685) | Same, **plus three cases:** (a) the options check gets **no answer at all**, before anything is sent; (b) the server says the case **needs the commissioner**; (c) the session isn't this team's owner (for example, a commissioner login) | Released. Its confirm and success text say "MYM submitted" and **don't say it went to the commissioner** |
| Desktop Front Office, extension | Always a commissioner request today (shown as "failed", RR-06) | D3 |

**Recommendation.** Nothing is removed or added silently. Keith decides:
- **Keep** the switched-off and "needs the commissioner" fallbacks. They are explicit and server-directed.
- **Fix the desktop MYM wording**, so the confirm step says "goes to the commissioner" before the button. This is a text fix to today's desktop.
- **Case (a) needs a decision.** Today, desktop turns "couldn't reach the server" into a commissioner request; the phone doesn't. I recommend matching the phone: show **"Not changed: couldn't reach the league; nothing was sent"**. That is accurate because only a read failed and no request or write was created, which is different from a timeout after sending. Keeping case (a) is a valid choice too. It is listed because it is an approved behavior that differs by device.

### 12.6 Outcome states

| State | Meaning |
|---|---|
| **Applied** | The write was made and read back from MFL |
| **Recorded for commissioner** | A request was saved |
| **Declined** | The commissioner said no, with a reason |
| **Not confirmed** | It may have been sent and the outcome is unknown. Show "don't resend" and a status check |
| **Not changed** | Definitively refused **before** anything was written or recorded |

- "Not changed" is **never** used for a timeout after sending.
- Refused submissions keep operational evidence for troubleshooting, even though they create no request. Whether every route logs refusals today is still **to verify** with the D3 evidence.

### 12.7 Visual study (private)

Six frames from 0008's validated roster, at 1280 pixels:
1. the default roster with the column picker (Dark);
2. the contract slide-over;
3. an extension that applies now, with its result states;
4. a tag recorded for the commissioner, plus My requests;
5. Cap Plan with a browser-saved scenario (Light);
6. the default roster (Light).

The tag price, cut cost, request times and the declined reason are labeled sample. They are shared privately as a page and as a PDF.
