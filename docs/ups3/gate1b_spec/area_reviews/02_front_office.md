# Area review 02 · Front Office (in preparation)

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

- **Saved Cap Plan scenarios ⊕:** saving them needs new storage and a new write path for a planning convenience. **Recommend session-only scenarios at launch** (nothing stored, nothing written), with saving considered later if owners ask for it.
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
