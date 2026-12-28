#!/usr/bin/env python3
"""A rerun of build_tag_submissions_json.py gives the published list back, not the old errors.

    python3 pipelines/etl/scripts/test_build_tag_submissions.py
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPT = HERE / "build_tag_submissions_json.py"
LIST = HERE.parents[2] / "site" / "ccc" / "tag_submissions.json"
CSV = HERE.parent / "config" / "historical_tags.csv"

with tempfile.TemporaryDirectory() as tmp:
    out = Path(tmp) / "out.json"
    subprocess.run([sys.executable, str(SCRIPT), "--current-season", "2026", "--out-path", str(out)], check=True)
    built, published = json.loads(out.read_text("utf-8")), json.loads(LIST.read_text("utf-8"))
    assert built["rows"] == published["rows"], "the published list isn't what the program builds"
    assert built["tagged_this_season"] == published["tagged_this_season"]
    assert built["meta"]["source"] == published["meta"]["source"]

    # once 2026 is over its tags join the rest, and nothing is lost or listed twice
    after = Path(tmp) / "after.json"
    subprocess.run([sys.executable, str(SCRIPT), "--current-season", "2027", "--out-path", str(after)], check=True)
    rolled = json.loads(after.read_text("utf-8"))
    assert rolled["tagged_this_season"]["tags"] == []
    assert len(rolled["rows"]) == len(built["rows"]) + len(built["tagged_this_season"]["tags"])

    early = subprocess.run([sys.executable, str(SCRIPT), "--current-season", "2025", "--out-path", str(after)], capture_output=True, text=True)
    assert early.returncode != 0 and "season after 2025" in early.stderr, early.stderr

    twice = Path(tmp) / "twice.csv"
    lines = CSV.read_text("utf-8").splitlines()
    twice.write_text("\n".join(lines + [lines[1]]) + "\n", "utf-8")
    bad = subprocess.run([sys.executable, str(SCRIPT), "--current-season", "2026", "--in-path", str(twice), "--out-path", str(out)], capture_output=True, text=True)
    assert bad.returncode != 0 and "listed twice" in bad.stderr, bad.stderr

print("ok: a rerun gives the published list, and a tag listed twice is refused")
