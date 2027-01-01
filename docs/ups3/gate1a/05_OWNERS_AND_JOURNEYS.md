# 05 · Owners and journeys: observed behavior, inferred needs, and where tasks break

Part of the UPS Desktop 2.0 Gate 1A discovery (#1739). Read with [`00_EXECUTIVE_SUMMARY.md`](00_EXECUTIVE_SUMMARY.md).

## Ground rule

Keith's direction: *don't invent behavior; keep observed behavior separate from inferred personas; transaction volume is not usage.* Every statement below is tagged **OBSERVED** (seen in data, code or direct use) or **INFERRED** (reasoned from rules, design or other products). Nothing here is drawn from transaction counts.

---

## 1. What we actually know about owner behavior (OBSERVED)

| Evidence | What it shows | Limits |
|---|---|---|
| Discord baseline, measured about 2026-08-05 (`docs/DISCORD_REDESIGN_2026.md` §0) | 13 human accounts. Contract-activity posts get the most reactions per message (0.35). 11 of 19 channels were idle for 4+ months. About 27 `@everyone` pings a day during the FA auction. | What owners *react to* (contract news) and notification fatigue. Not site usage. |
| Bug reports on file (`site/reports/bug_reports_74598_2026.json`) | 7 reports, March 2026. One from an owner, on an iPhone at 353 px, about a Front Office cap-hit discrepancy. | Tiny sample; the widget is no longer linked |
| The 12-10 blind-bid incident (DR-BIDGROUPS-SHAREDDROP-01) | An owner's bid group was wrongly blocked; they noticed and it was escalated | One incident |
| Contract-submission `source` strings | Owners submit through specific tools (Front Office, mobile, Worker offers) | Shows actions, not usage. Not read from production for this study. |
| Page-view beacon | **Switched off.** The Worker stores nothing (`write_door.js:85`). Historical rows may exist from before the switch-off; they were not read. | No page- or feature-level data exists anywhere |
| Mobile 2.0 Beta | Deliberately sends no telemetry; owners not yet broadly invited | No 2.0 usage |
| Keith's own reviews as commissioner and owner of franchise 0008 | Most recorded feedback in #1503, #1338, #1475 | One owner's view, and he is also the commissioner |

**Conclusion (OBSERVED):** UPS has no evidence of which pages owners use, how often, or for how long. Any persona is inferred. [`00`](00_EXECUTIVE_SUMMARY.md) lists the options to measure.

---

## 2. Owner modes (INFERRED, with the reasoning)

These are *modes*, not people. One owner can be in different modes in July and in October. They are inferred from:
- the rules (what each phase forces an owner to do);
- the product's own design (which tools exist and for whom);
- patterns in comparable products.

| Mode | When | What the owner is trying to do | Signal it exists |
|---|---|---|---|
| **Set-and-check** | Weekly in season | Legal lineup, scores, bids, "did anything happen to my team?" | Rules force a weekly 18-slot lineup with IDP/K/P. NEEDS YOU and lineup DMs exist because illegal lineups happen (violations ruled in Discord). |
| **Deadline-driven** | Around the six money deadlines | Don't miss an extension, tag, MYAC, cutdown or trade-deadline decision | Deadline reminders, the containment queue and the tag-deadline auto-drop all exist because deadlines are missed or contested. |
| **Event participant** | Auction (12 days), rookie draft weekend, ERA | Nominate, bid, pick, trade picks, under time pressure | Auction narrator, nudges, nomination fines; the Rookie Hub live board |
| **Planner / analyst** | Offseason, and before big trades | Multi-year cap, contract efficiency, research, history | Cap Planning, the Stats workbench (v6.22, CSV, Scatter), Rookie Hub history, all built because someone needed them |
| **Spectator / social** | Year-round | Rivalries, standings, UPS Center, the Discord banter | UPS Center, roast bot, Hall of Champions. Coffee-shop is the busiest Discord channel. |

**Casual vs analytical (INFERRED).** The difference is depth per decision, not a different product. A casual owner needs the answer and the action ("extend for $X, cap after $Y"). An analytical owner wants the evidence behind it and a way to keep their own view (saved filters, custom columns, comparisons). This points to progressive disclosure on the same page, not two apps (B3 §4.4).

---

## 3. Relationship maps: how the major decisions connect

Each map lists the information an owner needs, where it lives today and where the journey breaks. Tool names are today's desktop unless stated.

### 3.1 Trade research and execution

```
Need → Stats (production) → Player card (contract, history) → Front Office (cap now and in 2 yrs)
     → Standings (partner's contender status) → Rookie Hub (pick value) → Trade War Room (build)
     → Discord (3-way consent, offer DMs) → MFL (accept) → Worker (cap settlement)
```

| Needed | Lives in | Break |
|---|---|---|
| Player production and usage | Stats workbench; player card | No "send to trade" from Stats |
| Contract, years, extension eligibility | Front Office; player card | "Open in Trade Hub" opens a new tab without the player |
| My cap and the partner's cap after the deal | War Room (own copy of cap math); Worker at accept | Cap math in several copies; the Worker's number is authoritative |
| Partner's positional need and window | Not shown anywhere | **Missing** |
| Pick value | Rookie Hub (separate page) | Not joined to the War Room |
| Valuation | Held (#1637) | Intentionally missing |
| Respond to an offer | Trade DM with Accept/Decline/Counter/Open | **Works well.** This is the model. |

**Friction:** up to six surfaces for one trade (OBSERVED in code paths).

### 3.2 Auction prep and live auction
See [`04 §3`](04_ANNUAL_LIFECYCLE.md).
- **Breaks:**
  - no projected pool;
  - no roster-needs view;
  - no owner-safe comparables;
  - no shortlist;
  - no link from an auction win to the MYAC contract step;
  - the auction can be run natively on MFL, bypassing UPS checks.

### 3.3 Rookie scouting and the draft
See [`04 §4`](04_ANNUAL_LIFECYCLE.md).
- **Breaks:**
  - roster needs and cap are not next to the board;
  - pick trades open a separate dialog or the War Room;
  - the ERA runs the same weekend in a different hub with no cross-link;
  - hub data is hand-built per season.

### 3.4 Contract decisions (extend, tag, restructure, cut, MYM, MYAC, rookie option)

```
Eligibility (Front Office tabs) → Price (extension previews / tag tracking / restructure rules)
  → Cap now and next 2 yrs (Cap Planning) → Production and age (Stats / card)
  → Submit (Worker-applied OR held request OR refused) → Discord contract-activity post
```

| Needed | Lives in | Break |
|---|---|---|
| Who is eligible, until when | Front Office sub-tabs (5) | Deadlines come from 4+ sources |
| Exact price | Extension previews (hourly file), tag tracking (2026 file), restructure rules | Tag price differs by surface (#1714). Preview rows don't grow for in-season pickups (#1573). |
| Cap effect | Cap Planning (separate tab) | Not in the action panel |
| Production | Stats / card | Different page |
| Result | `window.alert` | **The owner can't tell beforehand whether the action applies now or waits for the commissioner.** The rookie option may vanish. |

**Friction (OBSERVED in code):** the highest-stakes owner decisions run through the most fragmented flow.

### 3.5 Weekly lineup

```
Lineup DM (Discord, no link) → Home NEEDS YOU → Game Day (current week) → MFL native lineup (hotlinks)
  → Mobile 2.0 (later weeks, byes solver) → Saturday injury report (Discord) → Ruling (Discord thread)
```

| Needed | Lives in | Break |
|---|---|---|
| Is my lineup legal? | Home, Game Day, DM | **Three different counts on one league** (OBSERVED 12-15) |
| Injuries and byes | Game Day; Mobile 2.0 byes solver | Byes solver is phone-only |
| Next week | Mobile 2.0 only | Desktop is current week only |
| My violations | Discord threads | No screen |

---

## 4. Duplication and disconnection summary

| Task | Surfaces today (OBSERVED in code) |
|---|---|
| Build a trade | ~6 (War Room, MFL O=05, mobile 1.0, Rookie Hub dialog, FO draft, 2.0 draft) |
| Submit a contract action | 4 (FO v2, legacy Roster Workbench, mobile 1.0, 2.0 drafts) |
| Set a lineup | 4 (Game Day, MFL native, mobile 1.0, Mobile 2.0) |
| Taxi / IR move | 4 |
| Standings | 3 implementations |
| Deadlines | 4+ sources |
| Tag price | 3+ implementations |

**Why this matters to an owner:** two screens that disagree make an owner trust neither. Every duplicated surface is also a place where a rule fix lands in one copy and not the others. The Desktop 2.0 rule is **one task, one place, one calculation**, and the other products link into it.
