# 09 · UPS identity: assets that exist, gaps, and questions to settle before visual design

Part of the UPS Desktop 2.0 Gate 1A discovery (#1739). Read with [`00_EXECUTIVE_SUMMARY.md`](00_EXECUTIVE_SUMMARY.md).

**Why this exists.** Keith rejected Ledger partly because it had no UPS identity:
- "Plain does not mean professional."
- He named branding, franchise logos, NFL logos, headshots, franchise colors, championship imagery, matchup visuals, position identifiers, meaningful visualizations and event treatments.

Gate 1B will design with these. This inventory records what exists, what it is fit for, and what must be settled first. **No visual direction is proposed here.**

---

## 1. Asset inventory

| Asset | Where it is | Coverage | Fit today | Rights / source notes |
|---|---|---|---|---|
| **Franchise icons** | MFL `fflnetdynamic<year>/74598_franchise_icon00NN.png` (`icon_url` in `/roster-workbench`) | 12 franchises; some seasons | **Poor in tables.** Wide banner images (observed in Standings and Home); Mobile 2.0 hides them for this reason. | Owner-supplied art hosted by MFL. Who owns each image, and whether owners would supply square marks, is open. |
| **Division logos** | `site/standings/div_logos/74598_division0[0-3]_logo.png` | 4 divisions | Unused outside standings | League-made (assumed; confirm) |
| **NFL team colors** | Mobile 2.0 `scripts/team_colors.mjs` → `team-colors.css` | 32 teams; contrast-adjusted per skin (4.5:1; 7:1 high contrast) | **Ready to inherit** | From ESPN's public team data; colors are facts, not marks |
| **NFL team logos** | ESPN CDN, used only in the Mobile 2.0 player-card hero (ruling 2026-11-29) | 32 | Ready technically | **Trademark question:** NFL marks on a private league site. Hot-linking another site's CDN is a dependency risk. |
| **Helmet art** | None verified | — | — | Standing rule: "verified team art only" |
| **Player headshots** | Chain: ESPN CDN → MFL photo → neutral position circle (Mobile 2.0 `lib/photo.js`) | Most active players | Ready to inherit | Third-party hosted. Same dependency and rights question as logos. |
| **Position colors** | Mobile 2.0 tokens; "Vibrant" vs "Plain" (Vibrant changes position colors only, ruling 12-04) | All positions incl. IDP/K/P | Ready to inherit | UPS-made |
| **Skins** | Mobile 2.0: Light, Dark, High contrast, Match my phone | — | Ready to inherit | UPS-made |
| **Championship data** | `site/champions_panels.json`, D1 Hall of Champions | 2010–2025 | Data only; the poster is the only treatment | Corrections pending (#1329) |
| **Champion poster art** | Desktop home hero (observed, with a TEST stamp in the test league) | Per season | Strong personality; wastes the first viewport | Source and rights of the art not traced |
| **Event names with personality** | Hawktuah Bowl (toilet bracket, locked); championship rename **open** (canon §3) | — | Copy asset | League-made |
| **UPS voice** | Rookie Draft Hub copy; UPS Center/Wire; roast bot | — | Strong; recognizable | Copy that names a specific owner needs a review rule |
| **Editorial identity reference** | `docs/design/ups_nfl_comps_reference.html` (2026-08-01; gold, brick, serif body; "UPS owners as NFL franchises") | — | Input only; not reviewed by Keith for Desktop 2.0 | UPS-made |
| **Auction GIFs** | `site/auction/curated_gifs.json` | Auction events | Event treatment candidate | Third-party GIF hosting; review before reuse |

---

## 2. Gaps (what neither Desktop nor Mobile 2.0 has)

1. **No UPS franchise identity system.** No per-franchise colors, no square marks, no consistent way to show "whose" in a table or a matchup.
2. **No UPS brand mark** used across products.
3. **No championship or trophy imagery** beyond the poster: no trophy case, banners or year marks.
4. **No event treatments.** The auction, rookie draft, trade deadline and playoffs have no visual identity of their own.
5. **No matchup visual** that carries both franchises' identity.
6. **No dense-table design** in Mobile 2.0 to inherit (Stats workbench parity).

---

## 3. Identity checklist for Gate 1B (proposed acceptance test, S11 in [`07`](07_SUCCESS_CRITERIA.md))

A Gate 1B study passes identity review when:

- [ ] Every franchise appears with a consistent mark and color, legible at table-row size and at 3:1 against its background.
- [ ] Player rows and panels show the headshot and NFL team identity (color, with or without logo per decision D5), plus a position identifier using the shared position colors.
- [ ] Matchups show both franchises' identity, the 2–3 opponent format and the All-Play context.
- [ ] At least the FA Auction and Rookie Draft have an event treatment that changes by stage (prep / live / results).
- [ ] Championship history appears as a designed record (banners, trophy case or equivalent), not only a hero poster.
- [ ] Charts carry a reference (league average or cap line) and the meaning of their color is stated.
- [ ] All four skins work, including High contrast, with team and franchise colors contrast-adjusted, as Mobile 2.0 already does.
- [ ] Nothing decorative claims screen space above owner task content (S12).

---

## 4. Questions to settle before Gate 1B (one at a time)

These are the identity items in the decision list in [`00`](00_EXECUTIVE_SUMMARY.md):
- **NFL marks:** use NFL team logos on desktop (as the Mobile 2.0 card does), or team colors and abbreviations only?
- **Franchise marks:** ask owners for square marks and colors, derive colors from current banners, or have UPS design a mark set?
- **Championship name:** the rename is open in canon. The event treatment depends on it.
