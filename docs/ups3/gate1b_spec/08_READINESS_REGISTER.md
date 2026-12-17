# Readiness register · problems found during Desktop 2.0 discovery

Part of the UPS Desktop 2.0 Gate 1B specification (#1739). Requested by Keith on 2026-12-16.

**What this is:** the correctness, security and transaction-integrity problems that Desktop 2.0 discovery found **in today's products**. They belong to existing workstreams, not to Desktop 2.0. Each is fixed through the normal isolated review and release process, one outcome per PR. **None is bundled into a Desktop 2.0 implementation PR.** Correctness, security and transaction integrity come before visual development.

**Evidence labels:**
- **Confirmed:** seen in data, in a reproduced case, or recorded in an existing issue.
- **Code reading:** inferred from reading the code at `4c21c4dc` (equal to `main` `4788424e` for the code named). Not reproduced live: this review made no production reads or writes.

**Severity:** **High** = can record a wrong financial or contract result, let an illegal move through, or expose private data. **Medium** = misleads an owner, or blocks a task, without a wrong league result. **Low** = cosmetic or rare.

**Products:** **Desktop** = today's desktop inside MFL · **Phone app** = `site/m` · **Mobile 2.0** · **Worker** = the shared server · **Desktop 2.0** (not built).

Security detail stays in the private security plan. Line-level evidence for every row is in the private delivery inventory.

---

## The register

| # | Problem | Current production impact | Evidence | Existing issue or PR | Affected products | Severity | Dependency on Desktop 2.0 | Required approval |
|---|---|---|---|---|---|---|---|---|
| RR-01 | **Personal names in one public data file** | Yes: the file is in the public repository today | Confirmed (2026-12-15) | Security and repo-cleanup workstream (private plan). **Not covered by #1753**, which removes local-only analysis files; this file is served by the site and regenerated, so it needs its own small change | Public repository; Desktop (Rookie Draft hub) | High | None | Keith's go for the change; any history purge is a separate decision |
| RR-02 | **Authentication security** for the shared sign-in | Details private | Private plan | Security workstream (private). Sign-in drafts #1549, #1550, #1476 are **not** to be implemented until the authentication review (D1 condition) | Worker, Phone app, Mobile 2.0, Desktop 2.0 | Per private plan | **Blocks** every Desktop 2.0 owner and commissioner action | Keith, on the separate authentication review; then each PR |
| RR-03 | **2027 League Calendar not configured** | From the 2027 contract season: owner extensions are refused (the route fails closed); some screens treat the unknown contract deadline as "not passed"; no 2027 Discord deadline reminders | Code reading; the live calendar setting was not checked | #1750; draft #1751; tag-window gate draft #1722 (opening ruled Fri 2027-01-08, 8 PM ET) | Worker, Desktop, Phone app, Mobile 2.0, Discord | High (time-bound: January 2027) | None. Desktop 2.0 needs it | Keith's A/B/C on #1751, then merge and deploy go; commissioner enters the dates |
| RR-04 | **Week and season resolution** | Several ways of working out the current week; desktop pages take the season from the calendar year; a lineup save can fall back to the requested week when MFL's week cannot be verified; live scoring does not re-resolve the week while a page stays open | Confirmed in open issues; fallback paths by code reading | #1290, #1291, #1579; drafts #1648, #1649, #1652, #1653, #1677, #1678 | Worker, Desktop, Phone app, Mobile 2.0 | High (risk peaks at the January rollover and Week 1) | None. Desktop 2.0 needs it | Merge and deploy go for each PR |
| RR-05 | **Inconsistent tag pricing** | Front Office's tag floor uses a different formula from the other surfaces, so owners can see different tag prices; the price is calculated in three places | Confirmed (#1714) | #1714 (fix draft #1721); drafts #1716, #1717, #1719, #1720, #1722, #1723 | Worker, Desktop Front Office, Phone app, Mobile 2.0 | High (financial; tag window opens 2027-01-08) | None | Merge and deploy go for each PR |
| RR-06 | **Incorrect contract submission outcomes** | Desktop Front Office: an extension is recorded for the commissioner but the owner is told "Extension submit failed", and the sheet says it will write to MFL. Desktop rookie option: refused and not recorded | Code reading (desktop text not reproduced live; no test writes) | #1749 (rookie option; CI green, release pending). Desktop extension message: **no issue yet** | Desktop Front Office | High (an owner may resend, or believe nothing was recorded) | None. Fixed in today's desktop. **Changing where the extension goes is D3, not this fix.** D3 ruled 2026-12-17: direct at launch (R03 §12.1 B1, B6); #1749 remains the interim fix for today | #1749 release go; go for the message fix |
| RR-07 | **Missing owner receipt visibility** | Owners cannot see the contract requests they sent to the commissioner, or whether each was applied or declined; the only signals are a roster change or a league post | Code reading | **No issue yet** | Worker, Desktop, Phone app, Mobile 2.0 | Medium | Needed by Desktop 2.0 Front Office and Needs You, but useful today | Keith's go for a new owner-only read route (Worker change = deploy). D3 ruled 2026-12-17 (direct execution at launch): receipts show applied and exception outcomes (R03 §12.1, S4) |
| RR-08 | **Rule checks that let an action through when they cannot read their data** | Examples: retention of an Expired Rookie Auction winner on drop; first-come adds without a server cap and roster check; blind-bid window when the calendar cannot be read; lineup week. The full list is in the private inventory | Code reading (each needs a failed lookup to occur; none observed) | #1654, #1655 (first-come adds; waiting on canon wording); #1648, #1649 (lineup week); **no issues yet** for the others | Worker, Desktop, Phone app, Mobile 2.0 | High (transaction integrity) | None | A canon wording ruling for #1654; merge and deploy go for each fix |
| RR-09 | **Inconsistent cap and roster calculations** | Cap math is repeated in several page scripts instead of one server calculation; the loaded-contract count used for extensions excludes taxi and needs a canon check; the auction reserve counts IR toward the 27 against canon line 420. Design boards showed $137K for 0008's 2027 cap instead of $129K (boards only, not a live page) | Code reading; no live mismatch measured | #250 (one cap module); IR count is RR-10 | Worker, Desktop, Phone app, Mobile 2.0 | Medium (High where it decides an action) | None. Desktop 2.0 must read the server number | Canon check for the loaded count; merge and deploy go |
| RR-10 | **Maximum bid: shown vs enforced, and IR in the 27** | The displayed maximum can be $1K below what the server enforces; IR players count toward the 27 (up to $5K difference for some teams in 2027 if IR players stay on IR). 2026: no visible recorded bid fell in the gap; hidden proxy and refused bids could not be evaluated | Code reading; impact from the public record | [Document 6 Appendix A](06_DECISIONS.md#appendix-a--maximum-bid-160k-vs-161k); **no issue yet** | Worker, Desktop auction hub, Phone app, commissioner page | Medium | None. Desktop 2.0 shows whatever the server enforces | D6 ruling; then a canon PR; then an isolated server PR; each separately |
| RR-11 | **Lineup save confirmation** | Desktop Game Day reports "MFL has your starters" without reading the lineup back from MFL | Code reading | Drafts #1652 (Worker, Classic, Game Day), #1653 (Mobile 2.0) | Worker, Desktop, Mobile 2.0 | Medium | None | Merge and deploy go |
| RR-12 | **Desktop Game Day taxi tab** | Promote and demote from Game Day send no sign-in, so the server would refuse them (Front Office works) | Code reading; not tested live | **No issue yet** | Desktop Game Day | Low (Front Office is the working path) | None | Go for a fix, or remove the tab and link to Front Office |

---

## Recommended sequence

The order follows the next time each action is used, then severity.

| Wave | When | Items | Why first |
|---|---|---|---|
| 0 | Now, independent | RR-01 privacy fix; RR-02 authentication review (planning only, no build) | Exposure exists today; authentication gates all Desktop 2.0 owner actions |
| 1 | Before the January 2027 rollover and the tag window (opens 2027-01-08) | RR-03 calendar; RR-04 season resolution (#1579, #1291 first); RR-05 tag pricing | Time-bound; a wrong price or a refused extension in January is a real owner result |
| 2 | Next | RR-06 truthful desktop outcomes (#1749 release, then the extension message); RR-07 owner receipts, after D3 sets the status wording | Owners are told the wrong thing today |
| 3 | By next use | RR-08 each check before its action reopens (Expired Rookie Auction in May; free agent auction eligibility before July; first-come and bid window before Week 1); RR-11 before Week 1; RR-10 before the July auction; RR-09 as each page moves to the server number; RR-12 any time | Integrity fixes scheduled to the calendar |

**Opening issues:** RR-06 (extension message), RR-07, RR-08 (the checks without an issue), RR-10 and RR-12 need their own issues. They are offered to the backlog index #1503 through its handoff register; only the writer named in #1503 edits it.

---

## Not verified

Live D1 settings (including the 2027 calendar); signed-in behavior on any surface; that the deployed Worker equals the repository code for every route named; any production reproduction of the code-reading items.
