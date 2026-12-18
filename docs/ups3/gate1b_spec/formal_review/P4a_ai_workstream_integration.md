# P4a · UPS AI workstream and Desktop 2.0 integration (for UT10)

**Status:** fact-finding for R11 UT10, 2026-12-18; **UT10 ruled the same day (§10 reconciles this file with the ruling).** Nothing was built, run or enabled. No new session or workstream was created.

**Why this exists:** Keith asked to find the existing AI and bot workstream before UT10 is finalized. P4 inventoried the Discord bot. It missed the Commissioner Desk, which is built but switched off. This file corrects that gap and sets out how Desktop 2.0 should connect to the existing work.

**Sources checked on 2026-12-18:**
- PRs and issues: #1478, #1483, #1484 and #1490; #1486, #1487, #1355, #1637 and #1503 (the AI/History/Valuation row).
- `origin/main` (no desk code is on `main`, and no AI file has changed since 2026-11-21).
- The AI workstream's private planning documents, read but not reproduced here.
- P4.

**Not verified:**
- Live Discord command registration, live feature-flag values and live model spend.
- The AI session's transcript after 2026-11-22. Its recent turns could not be read; its last activity was 2026-12-17.

## 1. Who owns it
- **Workstream:** "AI/History/Valuation" in #1503. The owner is the **AI Strategy** session.
- **Started:** 2026-11-19, as an independent audit of every AI integration, then a platform plan.
- **One index row:** #1503 lists "Commissioner desk #1478, League Record #1484/#1486, contract history #1355, historical evidence".
- **Desktop 2.0 creates no second workstream.** UT10 becomes a consumer of this one.

## 2. Original objectives (Keith, 2026-11-19)
- **Project A:** seven fixes to the existing AI features. **Parked.** The details are held privately by the AI workstream; they are not repeated here.
- **Project B:** one UPS intelligence platform. It covers:
  - rules then and now;
  - contracts and cap;
  - multi-step trade and pick lineage;
  - player, franchise and owner history;
  - analysis across datasets;
  - commissioner decision support.
- The Commissioner Desk is **phase 1 of that platform**, not a separate product. The design must be able to grow without starting over.
- **Directions approved in principle:**
  - the League Record is the shared foundation;
  - the AI core is a set of modules inside the existing Worker, with permissions set per surface;
  - a read-only desk for the commissioner only comes first.

## 3. What exists today

### 3.1 Live in Discord (P4 §1 has the full list)
- **Rule-vote "Explain it to me", Discuss and impact analysis.** A small model answers from the whole rules document, which is bundled at deploy time.
- **Rule-drafting agent (commissioner).** A tool loop that can read league data while a proposal is drafted.
- **Rule integrator.** After a vote, it researches what the change affects and opens a changelog PR. It never edits the rules document.
- **Entertainment:**
  - roast replies and the trade roast bot (the roast bot runs on Keith's Mac);
  - Wire "Challenge this";
  - `/therapy`.
- **Content:** the Wire writer uses fact tokens and drafts only, for human review. The UPS Center builder is deterministic and uses no model.

### 3.2 Built, not live: the Commissioner Desk (draft PR #1478)
- **Status:** head `44805bec`, never merged, switched off. The switches are off, there is no desk key and every spending cap is 0.
- **What it is:** a page, for the commissioner only, inside Commissioner Settings (a Desk tab that appears only when the desk reports itself enabled). Keith asks a league question and gets an **answer card**:
  - every number comes from a tool, never from the model's typing;
  - every fact carries an evidence grade, a date and a citation;
  - a plain "I can't tell you that, here is what's missing" when the data can't support an answer.
- **It never** posts, messages, writes or changes anything.
- **Core parts:**
  - 14 read-only tools over existing Worker routes and calculators: rules, cap, drop-penalty quotes, standings, past finishes, calendar and coverage;
  - authorization in code;
  - an independent validator;
  - a bounded tool loop;
  - a budget gate with a cost ledger and a check on every outgoing request;
  - an offline test harness: 240 scenarios plus a development bank and a sealed held-out bank.
- **Evidence:**
  - four paid runs on development questions. The fourth answered 10 of 10: 6 correct, 3 partial, 0 incorrect, 1 technical failure;
  - recorded spend was **$0.8673 of a $2.00 limit** (2026-11-20);
  - Keith **accepted Phase 1 at `44805bec`**.
- **Not authorized:** further paid runs, the merge, migrations, secrets or flags.
- **Housekeeping:** its migrations are numbered 0180 and 0181. `main` has since reached 0183, so they must be renumbered at merge.

### 3.3 League Record (Phase 2 groundwork, local and read-only)
- **#1484:** the trade and pick-lineage pilot (accepted), plus extraction of the 2010–2025 archive.
- **#1490:** weekly results rebuilt from MFL's original weekly exports.
- **#1486:** the pre-live evidence register. **#1487:** rules by season. **#1355:** contract history.
- **#1637:** trade valuation and lineage (tabled).
- **#1483:** the canon correction for Ext1/Ext2. Draft, waiting for Keith's merge go.

## 4. Capabilities: existing and proposed

| Audience | Existing | Proposed by the AI plan (phase) |
|---|---|---|
| **Owners** | Discord: Explain a rule proposal; entertainment replies; automatic posts | Rules Q&A (phase 4); cap planner; trade research using UPS economics; onboarding for new owners; "Explain this number" (often no model needed). The plan puts **Discord first, then mobile after the beta**. A desktop website surface is not in the plan yet |
| **Commissioner** | Discord: start, close and nudge rule votes; the drafting agent; the integrator | The Desk (phase 1, built, off); then precedent search, draft rulings, transaction audits, rule-change impact, data-conflict explanations and a weekly brief (phases 2–5) |
| **League content** | Wire writer; UPS Center | A league historian working from the record (phase 5) |

**Excluded by the AI plan's own design:**
- transactions carried out on their own;
- rulings published without Keith;
- generic fantasy advice;
- replacing menus with chat.

## 5. Data sources and privacy safeguards
- **Sources:**
  - Worker read routes and calculators;
  - the rules payload generated from canon (`rules.json` and the desk's copy);
  - the League Record, once it is built;
  - the decision register (private) for rulings.
- **Data classes:**
  - P0 public;
  - P1 private to one owner;
  - P2 commissioner;
  - P3 secrets, never in the model's input, the logs or an answer.
- **Tools enforce the class,** and the validator checks the output again.
- **Fairness rule:** owner-facing analysis never uses commissioner (P2) data. This matters because the commissioner is also an owner.
- **No write tools in the core.** A proposal goes to an existing flow that a person approves.
- **Retrieved text is data,** never instructions.
- **Never feed a website assistant:**
  - the Discord chat archive;
  - the private material used by the entertainment features;
  - the public repo's private material.

## 6. How Desktop 2.0 should integrate (recommendation)
1. **Desktop 2.0 builds no assistant of its own.** It does not call a model, hold a key, keep a ledger or write a prompt. It is a **surface** (an adapter) of the shared AI core, and the AI workstream owns the core, its tests and its spend.
2. **Commissioner:** the Desk sits in the Commissioner workspace (UT5) as a tab beside Commissioner Settings.
   - Desktop 2.0 supplies:
     - the slot and the navigation entry;
     - the answer-card styling for the existing card format;
     - the off, error and decline states.
   - It turns on only when the AI workstream's own gates pass, each with Keith's separate go.
   - P4 §6 question 2 (commissioner questions) is therefore **already answered by the Desk's scope**, not reopened in UT10.
3. **Owners, Option A (deterministic): Desktop 2.0's own work.** It covers search, inline reasons, the rules search reused from Mobile, and "Where did everything go?".
   - Inline reasons should use the **same provenance layer** as the AI plan's "Explain this number", so that one number has one explanation.
4. **Owners, Option B ("ask about the rules"): an owner or public adapter of the shared core,** limited to the rules tools and public (P0) data.
   - It is **not** an extension of the Discord explainer. The AI plan rejected extending the explainer in favor of the shared core. P4 Option B is corrected accordingly.
   - Timing follows the AI workstream's phase 4, so Keith must decide whether the website comes before, with or after Discord.
5. **Option C (live franchise data)** stays after these:
   - the League Record;
   - website sign-in (handled by TEST ENV);
   - one cap calculation (RR-09);
   - eligibility reasons available as data.
6. **Shared interfaces to register in #1503 (through the Backlogs writer):**
   - the answer-card format;
   - fact tokens and provenance;
   - one rules-payload generator;
   - the owner registry (P54 is the same registry as the League Record's);
   - the budget gate and ledger;
   - data classes and the fairness rule.

## 7. Conflicts and overlaps with UT10

| # | Item | Finding | Proposed handling |
|---|---|---|---|
| 1 | P4 missed the Desk | P4 says explain is the only question feature. True for live features, but the Desk is built and has the full grounding and validation design | P4 is corrected by this file. UT10 options are restated on the Desk core |
| 2 | P4 Option B mechanism | P4 reused the Discord explainer. The AI plan rejected that | B = owner adapter of the shared core, rules tools only |
| 3 | Commissioner scope (P4 §6 Q2) | Already the Desk's scope and accepted as Phase 1 | Not a UT10 question. UT5 hosts the tab |
| 4 | Advice versus facts | The AI plan lists "cap planner", "trade research" and an eval category "advice requiring UPS economics". R07 P10 ("facts yes, management advice no") applies to UPS Bot planning | **Material.** Calculations and facts are compatible. "Advice" is not. Owner-facing answers follow P10; the AI workstream's eval category needs restating as facts and calculations. Routed to the AI workstream; not decided here |
| 5 | Surface order | The AI plan: Discord, then mobile. Desktop 2.0 would add a website surface | Keith decides the order (decision below) |
| 6 | Owner identity | P54 and LG5 need one verified ownership source; the AI plan's League Record needs an owner registry | Same work. One registry, owned by the League Record / TEST ENV path; Desktop 2.0 consumes it |
| 7 | Rule freshness | The bot's and the Desk's rules copies are bundled at deploy; the Ext1 canon correction (#1483) is pending | One generator, a canon version shown on every answer, and freshness raised as a launch check |
| 8 | Spend ceiling (P4 §6 Q3) | The Desk already has the gate, ledger, per-question caps and the $2 test limit | Reuse them; UT10 asks only for an owner-surface monthly ceiling |
| 9 | Entertainment features | Roast, Challenge and `/therapy` use private context | Discord only; never on Desktop 2.0 |
| 10 | Parked Project A fixes | Held privately | Not described in public; they stay with the AI workstream and TEST ENV |

## 8. Dependencies, operating costs and open decisions
- **Costs (the plan's estimates; real spend is measured only for the test runs):**
  - a Desk answer costs about $0.03–0.04 warm and $0.12 at worst;
  - deep research is capped at $0.50 per question;
  - an owner answer is about $0.03, $0.08 at worst;
  - about 100 Desk questions a month is roughly $5–20;
  - deterministic Option A costs nothing per question;
  - the live Discord AI features have **no measured spend** and some have no cap.
- **Dependencies:**
  - the League Record (owner registry, pick lineage, rules by date);
  - contract authority (v8, open);
  - website sign-in (TEST ENV);
  - RR-09 (one cap calculation);
  - eligibility reasons as data;
  - #1483;
  - the Cloudflare plan;
  - the held-out test bank kept off the builder's machine (Keith's runbook).
- **Decisions already open in the AI workstream (not re-asked here):**
  - further paid evaluation runs;
  - the Desk merge, migrations, secrets and flags;
  - Phase 2 data rulings: the legacy slot correction, quiet windows, netting slot tokens, the export for the coverage gap, whether weekly results may be read for attribution, and go or no-go on a D1 design;
  - owner-registry rulings;
  - the #1483 merge.

## 9. Decision this creates for UT10
UT10 is restated:
- A is Desktop 2.0's deterministic baseline;
- B and C are **surfaces of the shared AI core**;
- the commissioner is served by the Desk inside the Commissioner workspace.

Keith still needs to rule on two questions:
- Should the website owner surface come before, with or after Discord?
- What is the monthly spend ceiling for the owner surface?

Signed-out access (P4 §6 Q1) remains a UT10 question.

## 10. Reconciliation with the UT10 ruling (Keith, 2026-12-18)
**Supersedes §6 and §9 where they differ.**

| Topic | Before (P4, P4a, the AI plan) | Now (UT10) |
|---|---|---|
| Who gets AI answers | P4 asked about signed-out access; Option B was "public, rules only" | **Verified league members only** on every surface. Signed-out visitors get deterministic search and Rules & Help only |
| Surface order | The AI plan: Discord, then mobile; the website not planned | **Coordinated rollout** across Desktop, Mobile and Discord; each launches when its own validation passes |
| Engine | P4 Option B reused the Discord explainer | **One shared engine** (the AI Strategy core, Desk #1478). No Desktop assistant. The Desk keeps its own approval and release |
| Owner budget | Unset; the plan estimated about $0.03–0.08 per answer | **$10 a month, one hard cap across all three surfaces.** No automatic increases. Alerts at 50/75/90%. Paid answers suspend at exhaustion while non-AI features keep working. **No paid testing, activation or recurring spend authorized** |
| Measurement | The Desk has a ledger; existing Discord features log only to the console | **Separate spend lines:** owner pilot, Desk, existing Discord. The commissioner sees aggregates, never owner questions. 30-day review after any authorized pilot |
| Launch | — | **Not a Desktop 2.0 launch prerequisite** |

**Facts, not advice: what changes in the AI plan (owned by the AI Strategy workstream):**
1. **Cap planner:** kept as an owner-specified calculation ("my cap if I extend X and cut Y"). It never proposes X or Y.
2. **Trade research:**
   - cap commitments, pick ownership and contract length are kept as facts;
   - the **"competitive window" label is removed** or replaced by the facts behind it;
   - model valuations, if ever shown, are labeled as model estimates and never framed as a verdict. #1637 stays tabled.
3. **Onboarding with an owner's own roster:** kept, with facts only.
4. **Evaluation bank:** "advice requiring UPS economics" becomes "calculations requiring UPS economics". A new set checks that requests for advice ("should I extend him?") get the facts and calculations, never a recommendation. The P10 rule against singling out "attractive" players applies.
5. **Personalized answers** on private franchise data stay gated. They need:
   - verified authorization;
   - the League Record;
   - authoritative calculations;
   - privacy safeguards.
   The fairness rule (no commissioner data in owner answers) is unchanged.

**Dependencies this ruling adds:**
- **Separate measurement of the existing Discord AI features** needs durable per-call logging. That is one of the parked Project A items, so unparking that single item needs Keith's go.
- **"Verified member"** needs one definition per surface:
  - Discord: account-to-franchise mapping;
  - website: the TEST ENV authentication review;
  - Mobile: #1475.
- **Fair use:** recommended as an equal monthly share per franchise, with no rollover and no pooling that lets one owner use another's share. This is a design detail for the AI workstream.
- **Reusing answers** is allowed only when the canon version and the data as-of both match. Otherwise the answer is regenerated or suspended.

**Shared, never separately built:**
- the owner registry and historical ownership (P54);
- the League Record;
- authoritative financial calculations (RR-09);
- rules generation and versioning;
- eligibility explanations;
- provenance and freshness;
- privacy, authorization and cost controls.

