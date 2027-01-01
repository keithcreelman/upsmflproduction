# UPS Desktop 2.0 (formerly "UPS 3.0") · #1739

**Name.** Keith renamed the initiative on 2026-12-15. It is now **UPS Desktop 2.0**, the second generation of the UPS desktop platform. **UPS Mobile 2.0** is the existing mobile product (`apps/mobile2027`, the 2.0 Beta) and is not being redesigned here. The folder stays `docs/ups3/` so older links keep working.

## Gate history

| Date | Gate | Outcome | Record |
|---|---|---|---|
| 2026-12-10 | Gate 1: three concepts A/B/C | **Rejected** ("AI slop") | `docs/ups3/GATE1.md` on branch `claude/ups-3-web-redesign`; #1739 |
| 2026-12-15 | Gate 1 revised: one direction, "Ledger", plus a clickable prototype | **Rejected** (bland, no UPS identity, research too narrow, no offseason) | `docs/ups3/GATE1_REVISED.md` and `docs/ups3/gate1r/` on branch `claude/ups-3-web-redesign-gate2-e55837`; #1739 |
| 2026-12-15 | **Gate 1A: Product Discovery** | **Approved to run** (discovery only). Deliverable submitted for review. | [`gate1a/00_EXECUTIVE_SUMMARY.md`](gate1a/00_EXECUTIVE_SUMMARY.md); #1739 |

Both rejected gates are kept on their branches for reference only. Nothing from them is approved.

## Process from 2026-12-15

Each checkpoint needs Keith's explicit approval before the next one starts. Claude never approves a gate on Keith's behalf.

1. **Gate 1A: Product discovery** (this folder's `gate1a/`).
2. **Gate 1B: Visual direction.** High-fidelity studies of:
   - league home;
   - franchise roster / Front Office;
   - player profile and analytics;
   - Game Day;
   - Free Agent Auction;
   - Rookie Draft;
   - statistics and history.

   Each study is designed at 1366, 1440 and 1920 px, with real UPS branding and sample data labeled.
3. **Gate 1C: Integrated prototype.** Built only after 1B is approved.

Gate 2 does not start until Gate 1C is approved. There are no deploys. The existing desktop and Mobile 2.0 production experiences are not modified. The Market bid-group warning is a separate workstream (PR #1712).
