// Generates ups-tokens.css from tokens/ups-tokens.json. A line-for-line port of the Gate 1C generator (build_css.py), so the
// shipped CSS is a pure function of the one token file. tests/tokens.check.mjs proves the output equals the reviewed v0.1.4 CSS.
const kebab = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();

function flat(prefix, obj, out) {
  for (const [k, v] of Object.entries(obj)) {
    if (String(k).startsWith("_")) continue;
    const name = `${prefix}-${kebab(k)}`;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) flat(name, v, out);
    else if (typeof v === "string" || typeof v === "number") out.push([name, v]);
  }
  return out;
}
const block = (selector, pairs, indent = "  ") => `${selector} {\n${pairs.map(([n, v]) => `${indent}${n}: ${v};`).join("\n")}\n}\n`;

export function generateTokensCss(T) {
  const lines = [
    `/* UPS design system tokens v${T.version} — GENERATED from tokens/ups-tokens.json by scripts/lib/tokens_css.mjs. Do not edit by hand. */`,
    "/* Theme classes: .ups-theme-dark | .ups-theme-light | .ups-theme-hc. Without a class, :root follows the device (Match my device). */",
    '/* Position colors: [data-ups-pos="vibrant"] | [data-ups-pos="plain"] (independent of theme). Density: [data-ups-density="compact"]. */',
    "",
  ];
  const common = [];
  const ty = T.typography;
  common.push(["--ups-font-display", ty.family.display], ["--ups-font-body", ty.family.body], ["--ups-font-mono", ty.family.mono]);
  flat("--ups-measure", ty.measure, common);
  common.push(["--ups-font-numeric", ty.numeric.fontVariantNumeric]);
  flat("--ups-weight", ty.weight, common);
  flat("--ups-lh", ty.lineHeight, common);
  flat("--ups-size", ty.size, common);
  flat("--ups-display", ty.displaySize, common);
  flat("--ups-header", ty.header, common);
  flat("--ups-space", T.space.scale, common);
  common.push(["--ups-gutter", T.space.pageGutter], ["--ups-header-padding-x", T.space.headerPaddingX]);
  for (const [step, vals] of Object.entries(T.space.headerFoldSteps)) if (vals && typeof vals === "object") flat(`--ups-fold-${kebab(step)}`, vals, common);
  flat("--ups-radius", T.radius, common);
  flat("--ups-border-width", T.border.width, common);
  flat("--ups-focus", T.border.focus, common);
  flat("--ups-elevation", Object.fromEntries(Object.entries(T.elevation).filter(([k]) => k !== "use" && k !== "light")), common);
  const lay = T.layout;
  for (const k of ["minDesktopWidth", "contentMaxWidth", "fullBleedUpTo", "readingMeasure", "headerHeight", "sidePanelWidth"]) common.push([`--ups-${kebab(k)}`, lay[k]]);
  common.push(["--ups-column-margin", lay.columnMarginFormula]);
  flat("--ups-header-search", lay.headerSearch, common);
  for (const k of ["alertsPanelWidth", "menuWidth", "franchiseNameTruncated", "demoFrameMinHeight"]) common.push([`--ups-${kebab(k)}`, lay[k]]);
  flat("--ups-table", lay.table, common);
  flat("--ups-calendar", lay.calendar, common);
  flat("--ups-editorial", Object.fromEntries(Object.entries(lay.editorial).filter(([k]) => ["mainMeasure", "sideMeasure", "gap"].includes(k))), common);
  flat("--ups-wide", lay.wide, common);
  for (const w of lay.validationWidths) common.push([`--ups-validation-width-${w}`, `${w}px`]);
  const ch = T.chart;
  flat("--ups-chart-dash", ch.dash, common);
  common.push(["--ups-chart-marker-size", ch.markerSize], ["--ups-chart-line-width", ch.lineWidth], ["--ups-chart-grid-width", ch.gridWidth]);
  for (const [slot, d] of Object.entries(T.identity.initialsFallback.sizes)) {
    common.push([`--ups-initials-${kebab(slot)}-box`, d.box], [`--ups-initials-${kebab(slot)}-font`, d.font],
      [`--ups-initials-${kebab(slot)}-family`, d.family === "display" ? "var(--ups-font-display)" : "var(--ups-font-body)"]);
  }
  common.push(["--ups-franchise-accent", "var(--ups-color-text-secondary)"]);
  flat("--ups-dialog-width", lay.dialogWidth, common);
  flat("--ups-duration", T.motion.duration, common);
  flat("--ups-ease", T.motion.easing, common);
  flat("--ups-z", T.zIndex, common);
  for (const [slot, d] of Object.entries(T.identity.slots)) flat(`--ups-identity-${kebab(slot)}`, Object.fromEntries(Object.entries(d).filter(([k]) => k !== "context")), common);
  flat("--ups-pos-chip", T.position.chip, common);
  flat("--ups-density", T.density.comfortable, common);
  lines.push(block(":root", common));
  lines.push(block('[data-ups-density="compact"]', flat("--ups-density", T.density.compact, [])));

  const themePairs = (theme) => {
    const out = flat("--ups-color", T.color[theme], []);
    for (const [grp, c] of Object.entries(T.position.vibrant[theme])) out.push([`--ups-pos-vibrant-${grp}-bg`, c.bg], [`--ups-pos-vibrant-${grp}-fg`, c.fg]);
    out.push(["color-scheme", theme === "light" ? "light" : "dark"]);
    return out;
  };
  for (const theme of T.themes.list) lines.push(block(`.ups-theme-${theme}`, themePairs(theme)));
  lines.push(block(':root:not([class*="ups-theme-"])', themePairs("light")));
  const darkBody = themePairs("dark").map(([n, v]) => `    ${n}: ${v};`).join("\n");
  lines.push(`@media (prefers-color-scheme: dark) {\n  :root:not([class*="ups-theme-"]) {\n${darkBody}\n  }\n}\n`);

  const pos = [];
  for (const grp of ["qb", "rb", "wr", "te", "idp"]) {
    pos.push(`[data-ups-pos="vibrant"] { --ups-pos-${grp}-bg: var(--ups-pos-vibrant-${grp}-bg); --ups-pos-${grp}-fg: var(--ups-pos-vibrant-${grp}-fg); --ups-pos-${grp}-border: var(--ups-pos-vibrant-${grp}-bg); }`);
    pos.push(`[data-ups-pos="plain"] { --ups-pos-${grp}-bg: var(--ups-color-surface-chip); --ups-pos-${grp}-fg: var(--ups-color-text-primary); --ups-pos-${grp}-border: var(--ups-color-border-control); }`);
  }
  pos.push(":root { --ups-pos-neutral-bg: var(--ups-color-surface-chip); --ups-pos-neutral-fg: var(--ups-color-text-primary); --ups-pos-neutral-border: var(--ups-color-border-control); }");
  // The Python original json.dumps the groups map; reproduce its formatting exactly.
  const groups = "{" + Object.entries(T.position.groups).map(([k, v]) => `"${k}": "${v}"`).join(", ") + "}";
  lines.push(`/* Position colors (R12 T2, T-B2). Groups: ${groups} */`);
  lines.push(...pos, "");
  lines.push(block(".ups-theme-light", flat("--ups-elevation", T.elevation.light, [])));
  lines.push(block(".ups-theme-hc", [["--ups-focus-width", T.border.focus.hcWidth]]));
  lines.push("@media (prefers-reduced-motion: reduce) {\n  :root { --ups-duration-fast: 0ms; --ups-duration-base: 0ms; --ups-duration-slow: 0ms; }\n}");
  lines.push(block('[data-ups-motion="reduced"]', [["--ups-duration-fast", "0ms"], ["--ups-duration-base", "0ms"], ["--ups-duration-slow", "0ms"]]));
  return lines.join("\n");
}
