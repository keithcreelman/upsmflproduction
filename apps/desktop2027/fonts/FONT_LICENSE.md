# Font licensing and delivery note

Status: design artifact only. Nothing here is deployed. Licenses verified 2026-12-19 (about 19:00 UTC); **self-hosted WOFF2 subsets built and switched in 2026-12-19 (about 21:40 UTC, checkpoint 3, CV-3)**.

Families in the design system:

- **Barlow** 400, 500, 600, 700: body text, tables, controls.
- **Barlow Condensed** 600, 700: scores, clocks, headlines.
- **Archivo**: approved fallback family if Barlow fails validation.

Token stacks:

- Display: `'Barlow Condensed', 'Archivo', 'Arial Narrow', sans-serif`
- Body: `'Barlow', 'Archivo', -apple-system, 'Segoe UI', Roboto, sans-serif`

Tabular figures (`font-variant-numeric: tabular-nums`) are required in every table, money figure, score and clock.

## 1. What was verified

### Sources checked

| Family | URL | Result |
|---|---|---|
| Barlow | https://raw.githubusercontent.com/google/fonts/main/ofl/barlow/OFL.txt | HTTP 200 |
| Barlow Condensed | https://raw.githubusercontent.com/google/fonts/main/ofl/barlowcondensed/OFL.txt | HTTP 200; byte-identical to the Barlow file (same SHA-256) |
| Barlow (upstream) | https://raw.githubusercontent.com/jpt/barlow/master/OFL.txt and `/main/OFL.txt` | HTTP 200; same copyright and license lines |
| Archivo | https://raw.githubusercontent.com/google/fonts/main/ofl/archivo/OFL.txt | HTTP 200 |
| Barlow metadata | https://raw.githubusercontent.com/google/fonts/main/ofl/barlow/METADATA.pb | `license: "OFL"`, designer Jeremy Tribby |
| Archivo metadata | https://raw.githubusercontent.com/google/fonts/main/ofl/archivo/METADATA.pb | `license: "OFL"`, designer Omnibus-Type |

### License results

| Family | Copyright line (holder, year) | License | Reserved Font Name |
|---|---|---|---|
| Barlow | Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow) | SIL Open Font License, Version 1.1 (26 February 2007) | None declared |
| Barlow Condensed | Same as Barlow (same project, same file) | SIL OFL 1.1 | None declared |
| Archivo | Copyright 2020 The Archivo Project Authors (https://github.com/Omnibus-Type/Archivo) | SIL OFL 1.1 | None declared |

"None declared" means the copyright line at the top of each OFL.txt has no "with Reserved Font Name ..." clause. The words "Reserved Font Name" appear only in the standard license body (definitions and condition 3).

### Font file metadata (Barlow and Barlow Condensed)

Downloaded from `https://raw.githubusercontent.com/google/fonts/main/ofl/barlow/` and `.../ofl/barlowcondensed/`. The name, GSUB and cmap tables were parsed with a standalone Python script (`python3 -I`, struct only, no fontTools) kept outside the vendor folder.

| File | Size (bytes) | Version | Glyphs |
|---|---|---|---|
| Barlow-Regular.ttf | 104,068 | 1.408 | 694 |
| Barlow-Medium.ttf | 103,536 | 1.408 | 694 |
| Barlow-SemiBold.ttf | 108,348 | 1.408 | 694 |
| Barlow-Bold.ttf | 108,220 | 1.408 | 694 |
| BarlowCondensed-SemiBold.ttf | 109,428 | 1.408 | 694 |
| BarlowCondensed-Bold.ttf | 109,912 | 1.408 | 694 |

All six files carry the same license fields:

- nameID 0 (copyright): `Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow)`
- nameID 13 (license description): `This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is available with a FAQ at: http://scripts.sil.org/OFL`
- nameID 14 (license URL): `http://scripts.sil.org/OFL`

OpenType features (GSUB) present in every file: `aalt c2sc ccmp dnom frac liga locl numr ordn pnum smcp sups tnum`.

- **`tnum` is present** in all six files, so `tabular-nums` will work.
- **Default figures are proportional.** Measured digit advances in Barlow Regular are 0=565, 1=350, 2=536 ... 7=473 units, so numbers will not align unless `tabular-nums` is applied. The tabular-figures requirement is therefore load-bearing, not cosmetic.
- Minus sign U+2212 and plus have the same advance (500 units in Regular), so signed values line up.

Glyph coverage for UI punctuation (cmap check):

| Character | Present in Barlow / Barlow Condensed |
|---|---|
| En dash U+2013, em dash U+2014 | Yes |
| Minus sign U+2212 | Yes |
| Middle dot U+00B7 | Yes |
| Curly quotes U+2018, U+2019, U+201C, U+201D | Yes |
| Ellipsis U+2026 | Yes |
| **Right arrow → U+2192** | **No** |
| **North-east arrow ↗ U+2197** | **No** |

The two arrows are not in Barlow. They will render in whatever system font the browser picks, so their weight and size may not match. Options: draw them as inline SVG icons (recommended, consistent everywhere), or accept the system glyph. Including them in a Barlow subset is not possible, because the source font has no glyph for them.

Archivo's font file was not downloaded. Its license was verified from OFL.txt and METADATA.pb only. Google Fonts ships it as a variable font (`Archivo[wdth,wght].ttf`). Its `tnum` support and arrow coverage are unverified.

### Copies kept

`vendor/` holds the six TTF files, `OFL_barlow.txt`, `OFL_barlowcondensed.txt`, `OFL_archivo.txt`, `METADATA_barlow.pb` and `METADATA_archivo.pb` from the first pass, and `vendor/google-fonts_ba5b6e5/` holds the checkpoint 3 download (§3). They are data only. Nothing in `vendor/` is executed; the build script lives outside it and reads the files as data.

## 2. What OFL 1.1 permits and requires (web use)

Permits:

- Using, embedding and bundling the fonts with software and websites, including self-hosting them as web fonts, commercial or not.
- Modifying the fonts, which includes subsetting and converting them to WOFF2. Under the OFL a subset or converted file counts as a "Modified Version".
- Redistributing original or modified versions.

Requires:

- **The license and copyright notice must accompany the fonts.** For self-hosting, put `OFL.txt` (with the copyright line) next to the font files, for example `/fonts/OFL-Barlow.txt` and `/fonts/OFL-Archivo.txt`. Keep nameID 0, 13 and 14 in every subset. Subsetting tools should be told to keep these name records.
- **No selling the fonts by themselves.** They may be bundled or sold as part of a larger product, but not sold alone.
- **Modified versions stay under OFL 1.1.** They cannot be relicensed.
- **No endorsement.** The authors' names cannot be used to promote a modified version without their written permission.
- **Reserved Font Name.** If a font declares an RFN, a modified version, including a subset, may not use that name and would need to be renamed. Barlow, Barlow Condensed and Archivo declare **no** RFN, so subsets may keep the family names "Barlow", "Barlow Condensed" and "Archivo". Re-check this if the font source or version changes.

## 3. Checkpoint 3 (CV-3): self-hosted files, built and in use

### 3.1 Source, pinned
- Repository: `google/fonts`, commit **`ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9`** (main head, 2026-12-18 23:02 UTC). The last commits touching the two folders were `6d63f9ff` (`ofl/barlow`) and `cffbc424` (`ofl/barlowcondensed`), both 2026-12-02.
- Downloaded 2026-12-19 from `https://raw.githubusercontent.com/google/fonts/ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9/ofl/{barlow,barlowcondensed}/…` into the new, empty folder `vendor/google-fonts_ba5b6e5/` (file names prefixed with the family folder). Only the weights the tokens use, plus `OFL.txt` and `METADATA.pb` for each family.
- **The six TTFs are byte-identical to the first-pass copies** in `vendor/` (same SHA-256), so the license and metadata findings in §1 still apply.

| Downloaded file | Bytes | SHA-256 |
|---|---|---|
| `barlow_Barlow-Regular.ttf` | 104,068 | `95aa02c7c43096e0dd44d787ba6216864a67157e402adab59b35572e0c1577ea` |
| `barlow_Barlow-Medium.ttf` | 103,536 | `f8906f762cb73dca441da034bc363b2d8e2e68bc10d5c05e58717646c20cc4b4` |
| `barlow_Barlow-SemiBold.ttf` | 108,348 | `86577cb32f8abe3673db53ca0f4221e6856751a4f6730c867e00f720f8bb1fc5` |
| `barlow_Barlow-Bold.ttf` | 108,220 | `84e6a4d61e7c3e21f3c50ea6a4f7e5303a3467864c038be6ea3759bab8d547f9` |
| `barlowcondensed_BarlowCondensed-SemiBold.ttf` | 109,428 | `7b619d14bc2327509a9ef32b0890f709626f7ecc9ff61191c2a4314c5499d2d9` |
| `barlowcondensed_BarlowCondensed-Bold.ttf` | 109,912 | `e476562ec9c1e16cf16475895b511f08c804f438cc9a9f80a44ea50a0eeb5b65` |
| `barlow_OFL.txt` = `barlowcondensed_OFL.txt` | 4,377 | `186d750eb496a4c17a76385f82be6aea2ac1cf2de074a811d63786cf374ea73f` |
| `barlow_METADATA.pb` | 4,885 | `5bb01cf17e235db177aa645e6ac241a74c2566e9db1e0962ce4593b3c8748fe8` |
| `barlowcondensed_METADATA.pb` | 5,579 | `98a3536f4249221471a88fa1c8459aaf6ed9981f2c6c410137687c765e53859e` |

**License re-verified from the downloaded `OFL.txt`:** first line "Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow)", then "This Font Software is licensed under the SIL Open Font License, Version 1.1." No "with Reserved Font Name" clause, so no Reserved Font Name is declared.

### 3.2 WOFF2 subsets (`woff2/`)
Built by `build_fonts.py` (in `fonts/`, not in `vendor/`) with fontTools 4.69.1 and brotli, installed with pip into a scratch virtual environment outside the project. Run: `<venv>/bin/python -I build_fonts.py vendor/google-fonts_ba5b6e5 woff2 > woff2/build_manifest.json`.
- **Characters kept:** Basic Latin U+0020–007E; Latin-1 Supplement U+00A0–00FF (includes the middle dot · and ×); thin and hair spaces U+2009, U+200A, U+202F; en and em dashes; curly quotes U+2018, U+2019, U+201C, U+201D; bullet; ellipsis; ‹ ›; minus U+2212; ≤ ≥. A scan of every page, script and style in `prototype/`, `components/`, `layouts/` and `tokens/` found no other character Barlow has, except the arrows and symbols in §3.4, which Barlow lacks.
- **Kept in every file:** all OpenType layout features present in the source (checked after subsetting: GSUB `aalt c2sc ccmp dnom frac liga locl numr ordn pnum smcp sups tnum`, GPOS `kern`), so **`tnum` survived** and `tabular-nums` works; every name record, including nameID 0 (copyright), 13 (license description) and 14 (license URL); the `.notdef` outline.

| WOFF2 file | From | TTF bytes | WOFF2 bytes | Glyphs | SHA-256 |
|---|---|---|---|---|---|
| `Barlow-400.latin.woff2` | Barlow-Regular | 104,068 | 22,476 | 319 | `c0a77487b44630c018a31757ac724cd8ba1265d4f1becacc05c412bdd9d9314a` |
| `Barlow-500.latin.woff2` | Barlow-Medium | 103,536 | 22,368 | 319 | `993c7d15aafe72cb3417a20d7af78de91fd18931df0a27326f9bdcbc7a07ec72` |
| `Barlow-600.latin.woff2` | Barlow-SemiBold | 108,348 | 23,188 | 319 | `cf5f88771e7056e377f5b16a70767043795eb7f7e034e21327fcc17f7c62e1a6` |
| `Barlow-700.latin.woff2` | Barlow-Bold | 108,220 | 23,108 | 319 | `180bdaa6853600592e731444a648724c998ea12252bce77e820f6155020b1ad8` |
| `BarlowCondensed-600.latin.woff2` | BarlowCondensed-SemiBold | 109,428 | 22,880 | 319 | `c652eb974d4ef68962c1a4e58a3f5119adb291f39543cbf30e071a0fac65af1d` |
| `BarlowCondensed-700.latin.woff2` | BarlowCondensed-Bold | 109,912 | 23,016 | 319 | `9828387ad24b0cf34213fa7686339277c91354013540765201ae50171fe3bbb3` |

**Measured sizes:** 137,036 bytes for all six (about 134 KB), against 643,512 bytes of TTF. The two files proposed for preloading (Barlow 400 and Barlow Condensed 700) total **45,492 bytes**. The checkpoint 1 estimate (12–22 KB each) was slightly low because every OpenType feature was kept; dropping the small-caps and fraction features would save a little, but they are kept until the product confirms it doesn't use them.

`woff2/OFL.txt` (a copy of the upstream file, same SHA-256 as above) sits beside the font files. `woff2/build_manifest.json` records every value in this section.

### 3.3 `barlow.css` and the switch
- `fonts/barlow.css` (SHA-256 `0a015c12a539eb69b6e0644db79771b3d79648f858897f3f398ff46cd44adae8`) declares six `@font-face` rules (Barlow 400/500/600/700, Barlow Condensed 600/700), each `font-display: swap`, each a same-origin relative URL.
- **Metric-matched fallbacks:** two local faces, `UPS Barlow Fallback` (Arial → Helvetica) and `UPS Barlow Condensed Fallback` (Arial Narrow Bold → Arial Narrow), with overrides computed by `build_fonts.py` from the Barlow files and macOS Arial: body `size-adjust 97.5%`, `ascent-override 102.56%`, `descent-override 20.51%`, `line-gap-override 0%`; display `size-adjust 93.19%`, `ascent-override 107.31%`, `descent-override 21.46%`, `line-gap-override 0%`. The method is the letter-frequency-weighted average advance (as used by Capsize and next/font). The Bold and Narrow-SemiBold values were also computed (manifest) but one value per family is used.
- **Tokens 0.1.4:** the stacks gain the fallbacks: display `'Barlow Condensed', 'UPS Barlow Condensed Fallback', 'Archivo', 'Arial Narrow', sans-serif`; body `'Barlow', 'UPS Barlow Fallback', 'Archivo', -apple-system, 'Segoe UI', Roboto, sans-serif`. No color, size, weight or spacing value changed.
- **Switched:** all 33 pages (7 prototype, 21 component reference, 5 layout demos) and the two page generators (`components/shell/build.py`, `prototype/build_pages.py`) now link `fonts/barlow.css` by relative path. The third-party font links and the preconnect hints are gone. `build_pages.py` regenerates byte-identical pages. The request allowlists in `prototype/evidence/report.py`, `checkpoint1/request_log.py`, `prototype/checks/c2_checks.cjs` and `j3_run.cjs` now allow only the local server.

### 3.4 Glyphs Barlow lacks: proposed inline SVG icons
Barlow has no glyph for these, so the browser draws them from a system font, with a different weight and size. No icon set exists in the design system yet, so none is used. **Proposal:** a small shared icon set (`components/shell/assets/icons.svg` as `<symbol>`s, drawn on the 1.5px stroke and 3px radius of the tokens, `currentColor`, `aria-hidden="true"` with the meaning in text), and these replacements:

| Character | Uses | Proposed icon | Pages that need it |
|---|---|---|---|
| → U+2192 | 106, in 26 files | `icon-arrow-right` (links "Open …", flow steps "before → after") | Prototype: hub and all six journeys (J1 draft, J3 Front Office, J4 Alerts sims and pages); shell: alerts, dialogs, nav-shell, states, viewing-as; data: calendar, editorial, index, money, reports; layouts: editorial, index, live, workspace. Where → only separates "before → after" values in reviewer text, the words "to" or "then" can replace it instead |
| ↗ U+2197 | 14, in 3 files | `icon-external` (opens elsewhere) | Shell: nav-shell, preferences; data: editorial |
| ✓ U+2713 | 5, in 2 files | `icon-check` | Shell: alerts; prototype J4 Alerts |
| ▲ ▼ U+25B2, U+25BC | 4, in 2 files | `icon-sort-asc`, `icon-sort-desc` | Data: table (sort indicators) |
| ▾ U+25BE | 3, in 1 file | `icon-chevron-down` | Shell (menus, More) |
| ⌕ U+2315 | 2, in 1 file | `icon-search` | Shell header search |

Building the icon set is a component change for the checkpoint 3 review, not done in this pass. The prototype's font check (§4) tolerates these few fallback glyphs and reports them.

## 4. Verification run (2026-12-19)
- Prototype harness (`prototype/evidence/run.cjs`) adds four CV-3 checks on the hub and each journey: font files come only from the local server; Barlow 400 and Barlow Condensed 700 load; the platform font Chromium used for a body-text element is Barlow and for a display element is Barlow Condensed (CDP `CSS.getPlatformFontsForNode`, ≥ 98% of glyphs). Results are in `prototype/evidence/CHECKS.md`.
- The request log now shows only the local server; no third-party host.
- A text search of `ds/` finds no reference to the two third-party font hosts in any page, style, script, generator or check. Older dated evidence from checkpoints 1 and 2 that recorded those requests was regenerated or is listed in the checkpoint 3 report.

## 5. OFL obligations, and how they are met
| Obligation (OFL 1.1) | How it is met |
|---|---|
| Ship the copyright notice and license with the fonts | `woff2/OFL.txt` beside the files; name records 0, 13 and 14 kept in every subset |
| Don't sell the fonts by themselves | Bundled with the site only |
| Modified versions (subsets, WOFF2 conversion) stay under OFL 1.1 | The subsets are distributed under OFL 1.1 with the same notice |
| Reserved Font Name: a modified version may not use a reserved name | Barlow declares **no** Reserved Font Name (re-verified in §3.1), so the subsets keep the family names. **Re-check whenever the source or version changes;** if a future upstream adds an RFN, the subsets must be renamed |
| No use of the authors' names to promote a modified version | Not used |

## 6. Delivery plan for production (proposal; not built or deployed)
1. Serve `fonts/woff2/*.woff2`, `fonts/barlow.css` and `OFL.txt` from the same origin as Desktop 2.0, under a versioned path (for example `/fonts/v1408-ba5b6e5/`), with `Cache-Control: public, max-age=31536000, immutable` and `Content-Type: font/woff2`.
2. Preload only Barlow 400 and Barlow Condensed 700 (45,492 bytes) with `<link rel="preload" as="font" type="font/woff2" crossorigin>`; the other four load on demand.
3. Content policy: `font-src 'self'`; no third-party font host.
4. Rebuild the subsets with `build_fonts.py` whenever the product copy needs a new character (check with the character scan), and re-verify `tnum`, the name records and the license.
5. Mobile 2.0 is unaffected: it keeps the system stack (C7, MD-3).
6. P61: if Identity Studio's final font replaces Barlow, the same pipeline and checks apply to the new family; the token stacks are already swappable.

## 7. Still unverified
- Rendering in real Safari (macOS and iOS), including `tabular-nums` on Barlow Condensed at score and clock sizes, and the fallback overrides on iOS (no Arial Narrow there).
- The fallback overrides were computed against macOS Arial; Windows and Android fallbacks were not measured.
- Archivo font-file metadata, `tnum` support and glyph coverage (license only).
- The SVG icon set (§3.4) is proposed, not drawn.
- Latin Extended-A names (not in the subset); none appear in the current copy.
