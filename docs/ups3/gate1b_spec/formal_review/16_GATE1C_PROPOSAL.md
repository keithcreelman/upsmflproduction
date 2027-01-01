# Gate 1C proposal: design system and interactive prototype (UPS Desktop 2.0, #1739)

> **Authorized 2026-12-19 (Keith), incorporating ChatGPT's independent assessment and refinements GC-A to GC-F (§14).**
> - **Authorized now:** design-system development and isolated prototype construction, phases 1–6.
> - **Waits:** phase 7 needs Identity Studio's approved deliverables.
> - **Still not authorized:** Gate 2, production changes, deployment, merging, Mobile 2.0 changes and new workstreams.

Prepared 2026-12-19, after R17 recorded Gate 1B as **Conditionally Approved — V12 Pending** ([P5 §A.22](P5_consistency_review_package.md)). **Proposal only**, for ChatGPT's independent assessment and then Keith's authorization.

**Nothing here is authorized yet:**
- Gate 1C itself;
- Gate 2;
- production changes, deployment and merging;
- Mobile 2.0 changes;
- new workstreams.

PR #1754 stays an unmerged draft.

---

## 1. Purpose
Gate 1B settled **what** Desktop 2.0 shows and how it looks, in eleven static studies. Gate 1C turns that into two reusable things that the Gate 2 build can depend on:
1. **One UPS design system** (R12-T3): a single token and component specification shared by Desktop 2.0, Mobile 2.0 and Draft Night, with platform-appropriate layouts.
2. **An interactive prototype** of the riskiest journeys (XA-10), running on simulated data and making no writes, so Keith can try them before any build starts.

Gate 1C is still design work. It produces specifications, a token source, a component reference and a prototype. It produces **no production code**: it adds no worker routes, does not touch `site/m/` and makes no league writes.

## 2. Deliverables and scope

| # | Deliverable | Contents | Acceptance (see §9) |
|---|---|---|---|
| C1 | **Token source** (one file, versioned) | Colors for the three themes; status colors; position colors (Vibrant and Plain); type scale (Barlow, Barlow Condensed); spacing and density steps; 3 px corner radius; elevation; the one 1872 px content column above 1920 px; motion. Derived tokens for franchise accents, adapting per theme without recoloring logos | GC-1, GC-2, T-C1 |
| C2 | **Formatting tokens** | Date and time ("Updated Fri Dec 18, 3:14 PM ET", "As of …", "time not recorded"); money (exact "$38,300"; compact K and M only in summaries, never with decimals or "$0K"); the win–loss en dash; countdowns; NFL team codes; contract-type and position labels (XA-7) | GC-3 |
| C3 | **Component reference** | The specifications below, each in three themes with every state (§3) | GC-4, GC-5 |
| C4 | **Automated contrast report** | Every token pair checked: text ≥ 4.5:1 in Light and Dark and ≥ 7:1 in High Contrast; controls ≥ 3:1; High Contrast never below Dark. A failure blocks approval | T-A2 |
| C5 | **Interactive prototype** | The six journeys in §5, on simulated data, in three themes at five widths, in a private, phone-openable HTTPS environment | XA-10, GC-6 |
| C6 | **Responsive and accessibility validation** | Space-based folding in the prototype header (NA6, NA15), the two-row fallback, 200% zoom, keyboard operation, screen-reader labels, reduced motion | GC-7 |
| C7 | **Mobile 2.0 alignment plan** (a plan, not a change) | A diff of today's Mobile tokens (`site/m/app.css`) against C1, listing every proposed Mobile change for the Mobile workstream's own approval (R12 §6, T-C2) | GC-8 |
| C8 | **Identity integration contract** | How Identity Studio's approved artwork plugs in: logo slots, sizes, theme variants, monochrome use, the initials fallback, privacy rules (D5) | GC-9, after V12 |
| C9 | **Gate 2 handoff pack** | A component-to-acceptance map: which NA, SA, PA, RA, LA, UA, MA, GA and XA row each component satisfies | GC-10 |

**Out of scope:**
- building Desktop 2.0 pages;
- server work;
- authentication;
- real data writes;
- changes to Mobile 2.0 assets;
- final franchise artwork, which is Identity Studio's.

## 3. Shared design-system architecture
- **Layers:**
  1. Tokens (C1, C2).
  2. Primitives: type, color, space, icons.
  3. Components (below).
  4. Patterns: page shell, tables with sticky identity columns, the Alerts panel, the viewing-as banner, review states.
  5. Platform layouts: Desktop at 1024–2560; Mobile with its own layouts using the same tokens.
- **One source, three consumers:** Desktop 2.0, Mobile 2.0 and Draft Night read the same token file. Mobile only adopts it through its own approved change (C7).
- **Versioning:** the token file is semantically versioned, and every change lists the screens it affects. A token change that alters Mobile appearance is flagged for the Mobile workstream (T-C2).
- **The components:**
  - the navigation shell: header with space-based folding, More, Alerts, Commissioner, account, footer;
  - Alerts panel;
  - viewing-as banner;
  - markers (Live / On the clock / Open / Deadline today);
  - status labels (Actual / Sample / Replay / Provisional / Not verified / Not available);
  - acquisition states (the approved eight);
  - draft statuses;
  - transaction outcomes (Applied / Not confirmed / Not changed / Held for the commissioner);
  - data tables;
  - player and franchise cells;
  - money and cap figures;
  - charts (line, bar, distribution) with the chart and table standards;
  - dialogs and side panels;
  - confirmations, including the Discord-posting confirmation;
  - empty, stale, unavailable, error, disabled, loading and success states;
  - the date and time stamp;
  - the UPS Center editorial reader (the Almanac treatment);
  - the Reports Library card;
  - preference controls (Settings › Appearance).

## 4. Desktop and Mobile 2.0 consistency safeguards
- **No change to Mobile 2.0 assets in Gate 1C.** The `site/m/` diff check (T-C2) is a Gate 1C exit check.
- Every Mobile difference from C1 is listed in C7 with a proposed change. Each one ships later only with the Mobile workstream's approval.
- Position colors are identical across surfaces for the same choice (T-B2). Terminology is identical: "Alerts", status words, outcomes.
- Mobile 2.0's approved navigation is preserved (NV1, NV1-T); Desktop navigation tokens never alter it.

## 5. Interactive prototype journeys (XA-10, refined at R17)
All six run on simulated data only. Nothing is written to MFL, D1 or Discord, and no worker route is called.

| # | Journey | Must show |
|---|---|---|
| J1 | **Draft-pick submission** | On the clock, the queue, the selection, "Selection pending" vs selected, no contract before confirmation (CP5), Not verified eligibility (CP4). No automatic pick in a live context; auto-pick only in a mock or rehearsal context (XA-21) |
| J2 | **Auction bidding** | Open vs Live, the server-enforced maximum bid ("after this player"), outbid update, Submit bid with the amount, "the commissioner can't see your pending bids" (UX1) |
| J3 | **Front Office direct execution** | One contract action from preview to confirmation to outcome (Applied / Not confirmed / Not changed / Held for the commissioner), cap effect before and after, and the blocked-action reason |
| J4 | **Alerts** | Required actions first, then optional updates below a divider; dismiss and configure; deduplication across surfaces; "No actions required" vs "No alerts"; an unavailable check never shown complete; Commissioner indicator separate |
| J5 | **Commissioner franchise viewing** | Read-only "Viewing as" banner with a reason, the header keeping the commissioner's own identity, the owner access history entry (UX3) |
| J6 | **Session-expiry recovery** | An unsent draft kept and hidden; restored only after the same owner reverifies; another account sees nothing (NV1) |

## 6. Accessibility and responsive validation
- **Automated:** the contrast report (C4); an accessibility scan of the prototype; checks that keyboard focus is visible.
- **Manual:** keyboard-only runs of J1–J6; screen-reader labels for Alerts, markers and banners; 200% zoom; reduced motion; long franchise names; large counts (12, 99+).
- **Widths:** 1024, 1280, 1440, 1920 and 2560, with the single-row header and the two-row fallback only when needed (NA13–NA15). The realistic calendar combinations C1–C9 are reused from the shell study.
- **Browsers:** Chrome, and real Safari on Mac and iPhone through the private HTTPS preview. What is not verified is stated. Full device coverage stays in Gate 2 (T-F2).

## 7. Integration with Identity Studio (V12)
- **No parallel identity system.** Identity Studio (#1761) stays the authority for artwork (R12-T4).
- Gate 1C defines the **slots and the contract (C8)**: logo-first header, account mark, franchise cells, theme variants, monochrome, initials fallback, never auto-recolored, and the privacy rules for people and names (D5).
- **V12** is its own formal review, using Identity Studio's approved package: all twelve identities, three themes, consistent use in Desktop 2.0 and the shared components, artwork authority and privacy, fallbacks.

## 8. Dependencies and coordination

| Dependency | Owner | Gate 1C impact |
|---|---|---|
| V12 approved artwork (DE1 open; engine paused to about 2026-12-23) | Identity Studio #1761 | Blocks only C8's finalization and the identity tokens. Everything else proceeds |
| Final fonts and cap-stroke wordmark (P61) | Identity Studio | Barlow stays as the fallback; the type tokens are swappable |
| Calendar event source, eligibility service, Front Office calculation | TEST ENV | Not needed: the prototype uses simulated data that follows the approved rules |
| Mobile token alignment | Mobile workstream | C7 is a plan only; the changes need their approval |
| Canon corrections (calendar, Round 6, trade deadline, Alerts help text) | TEST ENV | Labels in the prototype follow Keith's rulings; canon catches up separately |

## 9. Acceptance criteria (proposed GC rows; T-rows from R12 §8 apply)

| # | Criterion |
|---|---|
| GC-1 | One versioned token file defines every color, type, space, radius and width value used by the prototype; no hard-coded values in components |
| GC-2 | Exactly three themes. Franchise accents adapt per theme; logos are never recolored (T-A1, T4) |
| GC-3 | Formatting tokens produce the approved date, time, money, record, team-code and label formats; a test page shows each with an example |
| GC-4 | Every component exists in all three themes with every state (loading, empty, stale, unavailable, error, disabled, success) |
| GC-5 | Every component lists the acceptance rows it satisfies (C9), with no gaps against NA1–NA17 and the area checklists |
| GC-6 | J1–J6 work end to end in the prototype on simulated data with no network writes (verified by a request log) |
| GC-7 | Contrast report passes (T-A2); keyboard-only completion of J1–J6; 200% zoom keeps Alerts and Commissioner visible; folding follows space and the two-row fallback appears only when needed |
| GC-8 | `site/m/` is byte-identical before and after Gate 1C (T-C2); C7 lists every proposed Mobile change |
| GC-9 | The identity slots accept Identity Studio's package without component changes. Initials show only as the labeled fallback. Finalized after V12 |
| GC-10 | The Gate 2 handoff pack maps every component to its acceptance rows and to the disposition register IDs it closes |

## 10. Sequencing and estimated effort
Estimates are in focused working sessions, assuming one design session with bounded helpers. They are planning figures, not commitments.

| Phase | Work | Depends on V12? | Estimate |
|---|---|---|---|
| 1 | Token source and formatting tokens (C1, C2), extracted from the eleven reconciled studies; contrast report (C4) | No (identity tokens left as slots) | 2–3 sessions |
| 2 | Component reference (C3), three themes, all states | No | 4–6 sessions |
| 3 | Prototype J4, J5 and J6 (shell, Alerts, viewing-as, session expiry) | No | 3–4 sessions |
| 4 | Prototype J1, J2 and J3 (draft, auction, Front Office execution) | No | 4–6 sessions |
| 5 | Responsive and accessibility validation (C6), real Safari through the private preview | No | 2–3 sessions |
| 6 | Mobile alignment plan (C7) and Gate 2 handoff pack (C9) | No | 1–2 sessions |
| 7 | Identity integration (C8) and V12 review support | **Yes** | 1–2 sessions after Identity Studio delivers |
| **Total** | | | **About 17–26 sessions**; phases 1–6 can run before V12 |

Keith reviews at three checkpoints: after phase 2 (the system), after phase 4 (the prototype), and at exit.

## 11. Entry and exit requirements

**Entry (before Gate 1C starts):**
1. R17 recorded (done 2026-12-19).
2. Keith's formal authorization of Gate 1C, after ChatGPT's assessment of this proposal.
3. Scope confirmed: design artifacts and a simulated prototype only, private previews, no production, no Mobile changes.

**Exit (Gate 1C approval):**
1. GC-1 to GC-10 met, with evidence (screenshots and a PDF of every component and journey, the contrast report, the `site/m/` diff check).
2. V12 approved, which clears the Gate 1B condition, and C8 finalized against it.
3. Keith's formal Gate 1C approval. Gate 2 stays a separate authorization.

## 12. What proceeds without V12, and what waits

| Proceeds now (once Gate 1C is authorized) | Waits for V12 |
|---|---|
| All tokens except identity values; formatting tokens; contrast report | Identity tokens and theme variants per franchise |
| All components, with the identity slot showing the labeled fallback | Final logo-first header and account mark |
| Prototype journeys J1–J6 | Identity validation across the prototype in three themes |
| Responsive and accessibility validation | The V12 formal review and C8 finalization |
| Mobile alignment plan; Gate 2 handoff pack | Gate 1C exit |

## 13. Decision requested (after ChatGPT's assessment)
**Authorize Gate 1C as proposed:** phases 1–6 now and phase 7 after V12. The options are to authorize, to authorize with changes, or not yet.

## 14. Authorization ruling (Keith, 2026-12-19): fully approved with refinements

**GC-A · Shared design system.**
- Preserve the four approved layout patterns (CR1): **Workspace, Research, Editorial, Live Event**.
- Keep the distinctive UPS identity, and Barlow Condensed and Barlow, subject to validation.
- Standardize the components without making every destination look the same.
- Preserve every approved functional and visual requirement.

**GC-B · Interactive prototype.** The six journeys include successful, unsuccessful and unconfirmed outcomes. Existing transaction safeguards and authoritative calculation boundaries are kept.

| Journey | Required refinements |
|---|---|
| Rookie Draft | Duplicate prevention; eligibility and selection locks; unconfirmed submissions; contract application as a separate outcome |
| Auctions | Public current bid; private proxy maximum; spending power; roster reserves; outbid updates; rejected bids |
| Front Office | Financial previews; blocked-action reasons; direct execution; recovery from an unconfirmed transaction |
| Alerts | Deduplication; optional updates; unavailable checks; a separate Commissioner indicator |
| Commissioner viewing | Read-only, with a reason and audit history. Private bids, watchlists, notes and other protected information stay inaccessible |
| Session recovery | Retained private work is restored only to the reverified individual owner, never another account or a co-owner |

**GC-C · Prototype isolation.**
- Simulated data, identities and transactions only.
- No production MFL, D1, Discord or worker transaction calls.
- No live credentials and no sensitive owner data.
- Clearly distinguished from the production website.
- Isolation is verified through request logs and repository diff checks.
- Simulated authorization or success does not establish production readiness.

**GC-D · Accessibility and responsiveness.**
- Three themes at five widths.
- Tested: keyboard, screen reader, contrast, responsive tables, browser zoom, reduced motion, and folding by available space.
- Repeated where applicable after V12 artwork integration.

**GC-E · Mobile 2.0 protection.** Mobile 2.0 stays unchanged. The shared-token alignment plan is prepared, and any proposed Mobile improvement goes through the existing Mobile workstream for separate approval.

**GC-F · Acceptance and handoff.**
- Traceability from approved requirements to components, prototype evidence and the Gate 2 acceptance register.
- Each requirement is classed as one of: demonstrated in the prototype; validated within Gate 1C; awaiting implementation; TEST ENV dependency; mandatory launch blocker.
- **No implementation acceptance item is closed on simulated functionality.**

**Checkpoints.** Each is presented to ChatGPT for independent assessment before Keith's ruling:
1. **Design system:** tokens, components, three themes and the four layout patterns.
2. **Interactive prototype:** all six journeys, including failure and recovery.
3. **Gate 1C final review:** accessibility, responsive validation, Mobile alignment, Gate 2 handoff and V12 integration.

The Gate 1B decision process is not repeated. A settled decision is reopened only for material new evidence of a genuine conflict.

### 14.1 Acceptance additions (from the ruling)

| # | Criterion | Source |
|---|---|---|
| GC-11 | Every page template is one of Workspace, Research, Editorial or Live Event. Shared components keep each destination's character; no single generic look | GC-A, CR1 |
| GC-12 | Each journey shows its successful, unsuccessful and unconfirmed outcomes, including the specific refinements in the GC-B table | GC-B |
| GC-13 | Commissioner viewing never exposes private bids, watchlists, notes or other protected owner information | GC-B, UV1 |
| GC-14 | Session recovery restores retained work only to the same reverified individual owner; another account or a co-owner sees nothing | GC-B, NV1 |
| GC-15 | The prototype is visibly marked as a prototype on every screen. Request logs show no calls to MFL, D1, Discord or worker routes. The repository diff shows no change outside the Gate 1C design folders | GC-C |
| GC-16 | The GC-D validation is repeated after V12 artwork is integrated | GC-D |
| GC-17 | The traceability matrix classes every requirement into the five GC-F classes. No implementation acceptance row is marked passed on simulated evidence | GC-F |

