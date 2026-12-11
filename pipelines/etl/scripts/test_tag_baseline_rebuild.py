#!/usr/bin/env python3
"""The committed tag baseline must be exactly what the build script produces from the committed inputs.

    python3 pipelines/etl/scripts/test_tag_baseline_rebuild.py

Offline and read-only: rebuilds into a temp file and compares bytes with data/tag_baselines/2026_week1_deadline.json.
A hand edit of the record, or an edit of any input, fails here (and in tests/tag_baseline_hash.test.mjs).
"""
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build_tag_baseline as b  # noqa: E402

committed = (b.ROOT / b.DEFAULT_OUT).read_bytes()
with tempfile.TemporaryDirectory() as d:
    out = Path(d) / "rebuilt.json"
    b.main(["--out", str(out)])
    rebuilt = out.read_bytes()
if rebuilt != committed:
    print("FAIL: data/tag_baselines/2026_week1_deadline.json differs from a rebuild of its inputs")
    sys.exit(1)
print(f"OK  committed tag baseline == rebuild ({len(committed):,} bytes)")
