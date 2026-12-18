# Parking lot P4 · UPS Bot as an on-demand website assistant (investigation)

**Status:** investigation only (Keith, N10, 2026-12-17). It is evaluated as an **informational** assistant, not one that executes transactions. There is no competing bot and no implementation. The findings feed R11 (Utility, Settings, Help and Commissioner). **Correction 2026-12-18:** this inventory missed the built but switched-off Commissioner Desk (draft #1478) and the AI workstream's shared-core plan; Option B below is restated in [P4a](P4a_ai_workstream_integration.md). **UT10 was ruled 2026-12-18** (R11 §3a; P4a §10): AI for verified members only, coordinated rollout, a $10 monthly owner pilot cap, one shared engine. §6 questions 1–3 are answered.

**Source:** a read-only code inventory on 2026-12-17, worktree at commit 8e85e9fc. Nothing was run and no data was queried.

## 1. What exists today
**Interactive commands and buttons (Discord):**
- **Rule-vote commands:** `/rules` ping and status are informational. Start, close and nudge are commissioner commands.
- **Vote buttons:** Vote, Abstain and Comment.
- **"Explain it to me":** an LLM answer about one rule proposal, grounded in the league rules document (`docs/league_context_v1.md`). This is the **only question-answering feature today**.
- **LLM entertainment replies:** `/therapy`, roast replies and Wire "Challenge this".
- **Rule-proposal Discuss and Surface** (behind feature flags).
- **Deep-cut suggestions** (into a review queue).
- **Trade-offer status buttons:** one of these, the 3-way trade accept, executes a trade.

**Automated posts:**
- auction narration and reports;
- adds, drops and IR;
- contract submissions and deadline reminders;
- Rookie Draft picks;
- lineup and trade DMs;
- rule-vote verdicts.

**Not available:**
- There is no general "ask anything" command.
- Nothing answers questions about website navigation, upcoming deadlines on request, or a franchise's own eligibility, cap or roster.

## 2. Architecture
- Discord interactions arrive at the Cloudflare Worker, which verifies Discord's signature.
- The LLM calls already exist; the explain feature uses a small, fast model.
- The **whole rules document is bundled into each worker deploy** and cached in the prompt. Answers are capped at about 500 tokens.
- **Identity:** an owner is identified by their Discord account, mapped to a franchise. The website has no Discord identity; its owner actions use MFL sign-in.

## 3. Assessment against Keith's topics
| Topic | Today | Gap |
|---|---|---|
| League rules, terminology | Covered from the rules document, but only inside a proposal | No general question entry |
| Contract eligibility | No | Eligibility reasons exist only in page code, not as data the assistant can read |
| Upcoming deadlines | Sent as reminders | Not answered on request; 2027 dates are not configured (RR-03) |
| Roster and cap requirements | Rules only | No live franchise data; the one cap calculation is RR-09 |
| Auction and waiver procedures | Rules only | — |
| Why an action is unavailable | No | Needs the same server-side reasons the page shows |
| Website navigation and links | No | No page index exists yet |

**Accuracy concerns (handed to Test Env as operational items):**
- The rules are frozen into each deploy, so answers are only as current as the last deploy.
- Some rules are also written directly into the assistant's instructions, where they could drift from the rules document.
- The bundled rules document includes sections not yet reviewed.

## 4. Challenge
A chat assistant is the most expensive and least predictable way to answer most of these questions:
- **"Why is this unavailable?"** should be answered by the action itself: a disabled button with its reason, from the server's own check. N10 already says design problems are fixed before adding instructions. A bot repeating the reason is a second source that can disagree with the first.
- **"Where is X?"** is answered by search using MFL terms and the "Where did everything go?" guide (N10, approved). Both are deterministic and cost nothing per question.
- **"What is the rule on X?"** already has a deterministic answer: Mobile 2.0's rules search runs on `rules_data.js`, which is generated from the rules document by CI. It has 13 topics, 185 rules, 10 quick questions and citations.
- **Owners who visit rarely** are helped most by Needs You and the Calendar. Those tell them what to do without them having to ask.

Where a conversational assistant would add real value: questions that combine a rule with the owner's own situation, for example "Can I still extend Lamb, and what would it cost?". It is also the riskiest case. A wrong cap or eligibility answer would be trusted.

## 5. Options
| Option | For | Against |
|---|---|---|
| **A. No assistant; strong search, inline reasons, rules search** (reuse Mobile's rules search on desktop) | Deterministic; no per-question cost; one source of truth | Can't answer combined, situation-specific questions |
| **B. "Ask about the rules"** (A, plus the existing explain function, answering from the rules document only, with citations, labeled as an assistant answer) | Reuses what exists; no franchise data; low risk | Rules only; needs a cost cap and freshness control; must not read unreviewed sections |
| **C. Grounded assistant over the rules plus the owner's live data** | Covers every topic Keith listed | Needs website identity (the authentication review), the one cap calculation and the eligibility reasons as data, a page index, a read budget and answer controls. Highest risk of confident wrong answers |
| **D. Link to Discord** | Nothing to build | No general question command exists; owners leave the site, and the bot has no idea where they were |

**Recommendation, for R11:**
- Design **A** as the baseline; most of it is already approved under N10.
- Evaluate **B** as the first assistant step.
- Treat **C** as a later stage that depends on authentication, RR-09 and server-side eligibility reasons.
- Neither B nor C may execute transactions.

## 6. Open questions for R11
1. Should the assistant be available signed out (rules only), or only to signed-in owners?
2. Should commissioner questions ("who hasn't submitted a lineup?") be in scope, behind the commissioner entry and verified authorization?
3. What monthly spend ceiling is acceptable for LLM answers, if B is pursued?

**Not determined:** which commands are registered in Discord right now, live feature-flag values, live LLM spend, and whether "UPS Bot" is one Discord application or several.
