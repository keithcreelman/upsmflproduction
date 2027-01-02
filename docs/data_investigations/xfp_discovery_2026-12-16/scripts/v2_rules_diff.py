"""Raw MFL scoring-rule diff for UPS (league 74598), from the MFL TYPE=rules export of each season.

2021-2025: metadata_rawrules in the local MFL history database copy (UPS_HISTORY_DB).
2026: the public read-only export https://www48.myfantasyleague.com/2026/export?TYPE=rules&L=74598&JSON=1, fetched once
      on 2026-12-16 and cached at $XFP_DATA/mfl_rules/rules_2026_74598.json (sha256 printed below).
Writes results/v2_mfl_rules_flat_2025.tsv, v2_mfl_rules_flat_2026.tsv and v2_mfl_rules_diff.md.
Values are compared after normalizing number formats only ("*.8" == "*0.8"); nothing else is interpreted.
"""
import os, json, sqlite3, hashlib

D = os.environ.get("XFP_DATA", "./xfp_data/")
DB = os.environ["UPS_HISTORY_DB"]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "results") + "/"


def flat(d):
    out = []
    blocks = d["rules"]["positionRules"]
    blocks = blocks if isinstance(blocks, list) else [blocks]
    for b in blocks:
        rs = b["rule"]
        rs = rs if isinstance(rs, list) else [rs]
        for r in rs:
            out.append((b["positions"], r["event"]["$t"], r["range"]["$t"], norm(r["points"]["$t"])))
    return sorted(out)


def norm(p):
    try:
        if p.startswith("*"):
            return "*" + repr(float(p[1:]))
        if "/" in p:
            n, d = p.split("/")
            return repr(float(n)) + "/" + repr(float(d))
        return repr(float(p))
    except ValueError:
        return p


raw = {}
c = sqlite3.connect(DB)
for s, j in c.execute("select season, raw_json from metadata_rawrules where season between 2021 and 2025"):
    raw[s] = j.encode()
raw[2026] = open(D + "mfl_rules/rules_2026_74598.json", "rb").read()
F = {s: flat(json.loads(b)) for s, b in raw.items()}
lines = ["# UPS (MFL 74598) scoring rules: raw diff by season", "",
         "Source: MFL `TYPE=rules` export per season. 2021-2025 from the league's history database copy; 2026 fetched 2026-12-16 from the public export.",
         "Rows are (positions, MFL event code, range, points) exactly as MFL publishes them; number formats normalized only.", "",
         "| Season | Rules | SHA-256 of raw export |", "|---|---|---|"]
for s in sorted(raw):
    lines.append("| %d | %d | `%s` |" % (s, len(F[s]), hashlib.sha256(raw[s]).hexdigest()))
for a, b in ((2021, 2022), (2022, 2023), (2023, 2024), (2024, 2025), (2025, 2026)):
    A, B = set(F[a]), set(F[b])
    lines += ["", "## %d → %d" % (a, b), ""]
    if A == B:
        lines.append("No differences (%d identical rules)." % len(A))
    else:
        lines += ["| Change | Positions | Event | Range | Points |", "|---|---|---|---|---|"]
        for x in sorted(A - B):
            lines.append("| removed | %s | %s | %s | %s |" % x)
        for x in sorted(B - A):
            lines.append("| added | %s | %s | %s | %s |" % x)
open(OUT + "v2_mfl_rules_diff.md", "w").write("\n".join(lines) + "\n")
for s in (2025, 2026):
    with open(OUT + "v2_mfl_rules_flat_%d.tsv" % s, "w") as f:
        f.write("positions\tevent\trange\tpoints\n")
        for x in F[s]:
            f.write("\t".join(x) + "\n")
print("\n".join(lines))
