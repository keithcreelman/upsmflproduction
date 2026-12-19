# R12 · Themes: formal review package (decision inventory)

UPS Desktop 2.0 (#1739), Gate 1B formal review, prepared 2026-12-18. **T1–T6 fully approved 2026-12-18 with ChatGPT's refinements (§4). R12 design review CLOSED (§10).** §1 is the original inventory, superseded where §4 differs. **Design approvals only.** No implementation, merging, deployment or canon edit is authorized. PR #1754 stays unmerged.

**Process:** decisions are ruled **one at a time, in order** (T1 → T6). Each is answered "Fully approve", "Partially approve" (with comments), "Discuss further", or "Defer / parking lot". ChatGPT's assessment is reconciled whenever Keith supplies it.

**Sources:**
- [Area review 10 §7](../area_reviews/10_utility_commissioner_onboarding.md).
- [Component audit §E](../03_COMPONENT_AUDIT.md), the contrast findings.
- [Page specifications](../02_PAGE_SPECIFICATIONS.md): Settings, and Franchise Appearance contrast.
- [League branding](../09_LEAGUE_BRANDING.md).
- R03 V6 and acceptance 48–49.
- R11 UT3.
- Live Mobile 2.0 (commit `6180ab9d`, `apps/mobile2027/src/styles.css` and `views.js`).

**Today** (checked 2026-12-18):
- **Desktop:**
  - the Options widget switches between Light and Dark only;
  - the choice resets each season;
  - many header rules force readable colors over MFL skins.
- **Mobile 2.0 (live):**
  - Display offers Match my phone, Light, Dark and High contrast, plus Vibrant or Plain position colors;
  - High contrast is dark-based: black background, white text.
- **Desktop 2.0 studies:**
  - every first-pass study is in Dark and Light;
  - High Contrast exists only on the Game Day boards and study R6.
- **Known contrast failures** (component audit §E):
  - Dark LIVE badge and NFL ticker label, 2.4:1;
  - High Contrast is *worse* than Dark on the same elements (2.0:1);
  - Light position colors as text, 1.35–1.95:1;
  - Light IR pink, 1.96:1;
  - Light active sub-tab, 3.09:1;
  - one unadjusted franchise yellow, 1.5:1;
  - two franchise colors only 1.09:1 apart;
  - a running-back series identical to "your players";
  - logos used as the only team identifier.
- **League branding:** the candidate brown fails on Dark (1.45:1).

## 0. Settled: preserved, not reopened
| Source | Settled |
|---|---|
| R11 UT3 | **Exactly three themes: Dark, Light, High Contrast. No further themes.** Comfortable/Compact, larger text, reduced motion, saved views, remembered preferences, reset to default |
| Doc6 / 2026-12-16 | Lite Mode is factory MFL, reached through Classic MFL; Light is a theme. Each theme is a properly designed experience |
| R03 V6 | Dark, Light and High Contrast each complete for every surface; acceptance 48–49 |
| R01 N6, N9 | Preferences remembered; the seasonal-defaults priority order |
| R10 LG10 | Identical information across devices; Mobile 2.0 preserved |
| Franchise Appearance spec | One shared contrast function: text ≥ 4.5:1 (7:1 in High Contrast), marks ≥ 3:1, a fallback for colors too close; color never the only cue |

## 1. Decision inventory
| # | Decision | Recommendation (short) |
|---|---|---|
| **T1** | What High Contrast is | **Dark-based, like Mobile 2.0.** Black background, white text, text ≥ 7:1, marks ≥ 3:1, and **never lower than Dark on any element**. Visible focus rings and thicker borders; no meaning carried by color alone. One High Contrast, not a light and a dark variant |
| T2 | "Match my device" and Mobile's Vibrant/Plain choice | **"Match my device" is the default choice; it picks Light or Dark and is not a fourth theme.** Desktop does **not** add Vibrant/Plain: one position palette per theme, each passing contrast. Mobile 2.0 keeps its option unchanged (LG10 is about information, not palette) |
| T3 | One token source | **One shared theme token set for Desktop 2.0 and Mobile 2.0**: backgrounds, text, accents, status colors, position colors, plus the shared franchise-color function. A token that fails contrast fails the build check |
| T4 | Franchise colors and league branding inside themes | Franchise and league colors are **adjusted per theme by the shared function**, never shown as extra themes. The Identity Project (#1761) must deliver artwork and colors that pass in all three. The brown that fails on Dark needs a Dark-safe variant |
| T5 | Where the choice lives and how it's remembered | Settings › Appearance and the account menu. Remembered on the device now, and on the account once verified sign-in exists. Never reset by a new season. Reset to default restores "Match my device". Classic MFL is unaffected |
| T6 | Verification and the High Contrast pass | Before approval: the High Contrast pass across the accepted foundations; the §E failures fixed; an automated token contrast report; screenshots of every surface in all three themes at 1024, 1440 and 2560, and at 320 and 375 px where shared with Mobile; checks in real Safari and on a real phone. A phone-openable preview is required (not a screenshot alone) |

**Not raised:** additional themes (excluded by UT3); franchise art rules (Doc6 D4 and D5 and the Identity Project); Lite Mode (settled).

## 2. Dependencies
- **The Identity Project (#1761):** league and franchise colors that pass in all three themes.
- **The shared franchise-color function:** Mobile 2.0's, to be reused.
- **The R03 V6 consistency pass:** P5 and P33.
- **TEST ENV:** a preview host for the High Contrast pass, plus real-Safari and phone checks.

## 3. Next (superseded)
All six were ruled together on 2026-12-18.

## 4. Rulings (Keith, 2026-12-18): all six fully approved, with ChatGPT's refinements
| # | Ruling |
|---|---|
| **T1 High Contrast** | Exactly three core themes: Light, Dark, High Contrast. High Contrast is **dark-based**. Text ≥ **7:1**; meaningful controls, icons and boundaries ≥ **3:1**. **Never less readable than Dark.** Color is never the only cue for status, urgency, ranking movement or transaction results. Visible keyboard focus, stronger boundaries, accessible interaction states. Dense tables, financial displays, charts and seasonal-event screens validated. **Identical functionality in every theme** |
| **T2 Device and position colors** | **Match My Device is the default** (picks Light or Dark); an explicit owner choice overrides it. **Vibrant and Plain position colors are offered on Desktop and Mobile, independent of theme.** Position colors standardized across surfaces. High Contrast requirements override decorative preferences. Position colors are preferences, not themes |
| **T3 Shared design system** | One authoritative UPS design system: theme colors and tokens, typography, spacing and density, buttons, controls and states, icons and status indicators, charts, tables and shared components, accessibility, league and franchise branding. Desktop, Mobile and Draft Night share standards with platform-appropriate layouts. **Required automated contrast failures prevent release**; manual validation still required. **Desktop work must not inadvertently change the approved Mobile 2.0 experience** |
| **T4 League and franchise branding** | **Identity Studio is the authority for franchise and league artwork.** Original approved logos and historical identities are preserved; approved primary, alternate and monochrome treatments used where appropriate; **original logos never auto-recolored**. Interface accents, charts and headers adapt per theme. **All twelve franchises validated in all three themes.** Branding never creates extra themes. Final artwork, adoption and publication need separate Identity Studio approval |
| **T5 Appearance settings** | Quick switch in the account menu; full preferences in Settings › Appearance; applied immediately without refresh. Theme, position-color and density persist and **never reset at a season transition**. Device-local at launch; account sync later, under identity and privacy rules, with optional device-specific preferences kept. Individual preferences separate from franchise-wide settings. Appearance reset never deletes research, watchlists or other preferences. **Account sync is not a launch blocker** |
| **T6 Visual evidence and validation** | Theme validation is part of the whole-product consistency review (P5). Coverage: three themes; desktop widths **1024, 1280, 1440, 1920, 2560**; responsive tables, navigation, dialogs, side panels; accessibility and keyboard; all twelve franchise identities; loading, empty, stale, unavailable, error, disabled and success states; regular season, playoffs, offseason, draft, auctions; real Safari, Chrome and mobile browsers; persistence and season transitions. **Two separate stages:** Stage 1 design validation (corrected studies, side-by-side themes, private phone-openable previews, real/sample/provisional data labeled, unresolved and deferred items explicit) and Stage 2 implementation validation (interactive function, real browsers and devices, automated accessibility, authentication, permissions, persistence, functional and regression tests). **Static design evidence is never proof of implementation.** A consolidated visual review index is required ([index](13_VISUAL_REVIEW_INDEX.md)) |

**Superseded recommendations:**
- **T2:** my "no Vibrant/Plain on desktop" is replaced: Vibrant and Plain are offered on both surfaces.
- **T6:** my three widths are replaced by five, and the two-stage split is added.
- **T4:** "the shared function adjusts franchise colors" is narrowed. It adapts interface accents, charts and headers, **never the logos**.

## 5. Reconciliation with earlier approvals
| Earlier approval | Effect of R12 |
|---|---|
| R03 V6 (three themes complete everywhere; acceptance 48–49) | Unchanged; T1 and T6 add the numeric thresholds and the five widths |
| R04 E3, R08 I5, R09 accessibility items | Satisfied by the same three themes; T6 adds seasonal-event validation (draft, auctions) |
| R09 RD3 Draft Night (TV readability) | Draft Night shares the design system (T3) with its own broadcast layout |
| R01 N6, N9 (remembered preferences, seasonal defaults) | T5 confirms; season transitions never reset appearance |
| R10 LG10 (identical information across devices) | T2 standardizes position colors; T3 forbids accidental Mobile changes |
| R11 UT3 (three themes only), UT8-B (Options widget retirement) | T5's account-menu switch is the widget's theme home |
| Doc 2 Franchise Appearance spec ("suggest from my art", per-theme franchise tokens) | T4 narrows: logos are never recolored; only interface treatments adapt. Identity Studio holds artwork authority |
| Doc 6 D4 (franchise art authority; hybrid working direction 2026-12-16) | **T4 answers the authority question:** Identity Studio, with original logos preserved. Storage, MFL sync and moderation remain Identity Studio details (see the Gate 1B sequence) |

## 6. Cross-check: contradictions and evidence (reported, not auto-accepted)
| # | Item | Evidence | Handling |
|---|---|---|---|
| 1 | **T1/T3 thresholds vs live Mobile 2.0 tokens** (measured 2026-12-18 from `6180ab9d` `styles.css`, each text token against its three surfaces) | High Contrast: critical red **6.99:1** on the raised surface. High Contrast + Vibrant: accent **6.53:1**, critical **6.64:1**, QB pink **6.72:1**. All are below 7:1. Light + Vibrant: TE orange **4.32:1**, below 4.5:1. Dark and Light base tokens pass 4.5:1 | **Material.** T3's "automated failures prevent release" would fail these tokens, but T3 also forbids changing Mobile 2.0 by accident. **Resolution:** the shared token set fixes them. Applying the fix to Mobile 2.0 is a **deliberate** Mobile change that needs its own approval through the Mobile 2.0 workstream (via TEST ENV). Desktop never ships the failing values. This is a token-level check; whether each token is actually used as text on that surface is not verified |
| 2 | T2 "standardize position colors" vs "don't change Mobile 2.0" | Mobile 2.0 already has Vibrant and Plain palettes | Mobile 2.0's palettes are the reference (after the item 1 fixes), so standardizing doesn't move Mobile |
| 3 | Labels | Mobile says "Match my phone"; R12 says "Match My Device" | Desktop uses "Match my device" (sentence case). Mobile's label stays unless the Mobile workstream chooses to align. Wording only |
| 4 | T3 design system vs gates | Building the design system is Gate 1C ("design system and prototype"), which is not authorized | Gate 1B records the requirement and the token thresholds. The design system itself is a Gate 1C deliverable |
| 5 | T4 vs Doc 6 D4 | D4 asked who owns art and colors | Authority is answered by T4. The remaining D4 details (storage, MFL adopt-or-ignore, moderation) move to Identity Studio. Proposed as recorded, not re-asked |
| 6 | T4 "validate all twelve franchises" vs artwork status | Most franchises have no Identity Studio artwork yet; the RD pilot is the only approved direction | Validation uses current MFL art and the ring-mark fallback until Identity Studio approves new art. Each approval triggers a revalidation |
| 7 | League brown | 1.45:1 on Dark (League branding doc) | Identity Studio supplies a Dark-safe treatment. The interface never uses the failing value |

## 7. Capability reconciliation
| Capability | Today Desktop | Mobile 2.0 | Desktop 2.0 (R12) |
|---|---|---|---|
| Themes | Light, Dark (Options widget); resets each season | Match my phone, Light, Dark, High contrast | Match my device (default), Light, Dark, High Contrast; never reset |
| Position colors | Fixed | Vibrant / Plain | Vibrant / Plain, standardized |
| Density | Partial (FO compact) | — | Comfortable / Compact |
| Accessibility | Header contrast patches over MFL skins | 12 px minimum, 44 px tap areas | Larger text, reduced motion, keyboard focus, 7:1 High Contrast |
| Franchise identity | MFL art | Team colors via the shared function | Identity Studio art; interface adapts per theme; logos untouched |
| Persistence | Per season | Device | Device now, account later |

## 8. P58 · Themes and design-system acceptance checklist
Classes: **M** = must pass before launch; **G** = gated on a named dependency; **E** = staged enhancement.

| # | Item | Class |
|---|---|---|
| T-A1 | Exactly three themes; every surface complete and functionally identical in each | M |
| T-A2 | Automated token report: text ≥ 4.5:1 (Light, Dark) and ≥ 7:1 (High Contrast); controls, icons and boundaries ≥ 3:1; High Contrast ≥ Dark for every pair; a failure blocks release | M |
| T-A3 | No status, urgency, movement or result carried by color alone (spot audit on every surface) | M |
| T-A4 | Visible keyboard focus and full keyboard operation | M |
| T-B1 | Match my device default; explicit choice overrides; Vibrant/Plain independent of theme; High Contrast overrides decorative choices | M |
| T-B2 | Position colors identical across Desktop and Mobile for the same choice | M |
| T-C1 | One design-system token source used by Desktop, Mobile and Draft Night | G (Gate 1C) |
| T-C2 | No Mobile 2.0 visual change without the Mobile workstream's approval (diff check on Mobile assets) | M |
| T-D1 | All twelve franchises validated in all three themes; logos never recolored; accents adapt | G (Identity Studio art) |
| T-E1 | Account-menu quick switch and Settings › Appearance; applied without refresh | M |
| T-E2 | Theme, position colors and density persist and survive a season transition; reset leaves other preferences intact | M |
| T-E3 | Account synchronization with optional device-specific overrides | E (identity and privacy) |
| T-F1 | Stage 1 evidence: corrected studies, side-by-side themes, five widths, all states, all seasonal phases, labeled data, private phone-openable previews | G (Gate 1B) |
| T-F2 | Stage 2 evidence: real Safari, Chrome and mobile browsers; automated accessibility; authentication, permissions, persistence; regression | G (Gate 2) |

## 9. Dependencies and routing
- **TEST ENV:**
  - the preview host for Stage 1;
  - real-browser checks;
  - the Mobile 2.0 token fixes (§6 item 1), sent to the Mobile workstream as a **deliberate** change for its own approval.
- **Identity Studio (#1761):**
  - artwork authority and treatments (primary, alternate, monochrome);
  - the Dark-safe league color;
  - the D4 storage and sync details;
  - revalidation whenever new art is approved.
- **No new workstream:** both are existing.

## 10. Status: CLOSED (2026-12-18)
All six R12 decisions are resolved. No R12 decision remains outstanding. The design system itself is built at Gate 1C. Theme validation runs inside the whole-product consistency review (P5), using the [visual review index](13_VISUAL_REVIEW_INDEX.md). The remaining Gate 1B sequence is in [12_GATE1B_REMAINING_SEQUENCE.md](12_GATE1B_REMAINING_SEQUENCE.md).

