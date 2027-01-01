"""
ext_http.py — HTTP client wrapper for the extension module.

GET requests:  Delegates to existing mfl_api.fetch_json() (throttling, retries, 429 backoff).
Reads only.

The server number is NEVER hard-coded. It comes from ExtConfig.server,
which is derived from the league_years DB table at init time.
"""
from __future__ import annotations

import logging
import sys
from pathlib import Path
from typing import Optional

# sys.path injection for existing scripts
_SCRIPTS_DIR = str(Path(__file__).resolve().parent.parent / "scripts")
if _SCRIPTS_DIR not in sys.path:
    sys.path.insert(0, _SCRIPTS_DIR)

import mfl_api as _mfl_api  # noqa: E402

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# GET helpers (thin wrappers around existing mfl_api)
# ---------------------------------------------------------------------------

def fetch_league_json(conn, season: int) -> Optional[dict]:
    """Fetch TYPE=league JSON. Uses existing mfl_api.get_metadata_rawjson()."""
    return _mfl_api.get_metadata_rawjson(conn, season)


def fetch_players_json(conn, season: int) -> Optional[dict]:
    """Fetch TYPE=players DETAILS=1 JSON. Uses existing mfl_api.get_players()."""
    return _mfl_api.get_players(conn, season, details=True)


def fetch_rosters_json(conn, season: int) -> Optional[dict]:
    """Fetch TYPE=rosters JSON. Uses existing mfl_api.get_rosters()."""
    return _mfl_api.get_rosters(conn, season)


def fetch_transactions_json(conn, season: int) -> Optional[dict]:
    """Fetch TYPE=transactions JSON. Uses existing mfl_api.get_transactions()."""
    return _mfl_api.get_transactions(conn, season)


# There is no salary POST here on purpose: the only way a salary reaches MFL is the worker
# (worker/src/salary_write_guard.js), which checks the season and records the change.
