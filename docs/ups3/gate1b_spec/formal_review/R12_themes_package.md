# R12 · Themes: formal review package (decision inventory)

UPS Desktop 2.0 (#1739), Gate 1B formal review, prepared 2026-12-18. **This package approves nothing.** No implementation, merging, deployment or canon edit is authorized. PR #1754 stays unmerged.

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

## 3. Next
T1 is presented first, in full, once Keith opens R12.
