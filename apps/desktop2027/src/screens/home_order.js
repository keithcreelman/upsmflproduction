// Home section order (R02 §12.1 and R02-1). Pure, so a test can prove it.
//   Default: Alerts · Spotlight · UPS Center · My snapshot · League pulse.
//   Editorial lead rule holds -> UPS Center moves above the Spotlight. It holds only when ALL are true:
//     an issue under 48 hours old (or featured coverage under 7 days), nothing due within 24 hours, and no live game, draft clock
//     or auction closing within 2 hours. It can never apply during a live event.
//   While games are played, the team decides instead (approved Dec 29, 2026): one that still has a game sees it above UPS Center, whatever the lead rule says. One whose
//     season is over sees UPS Center right after Alerts, and its finished season below its own sections.
//   An owner may prioritize ONE of center | news | dates | snapshot | market | pulse (the middle four are the team's own sections, R02-2 and R02-3): it sits directly below the
//   Spotlight, or directly below Alerts when the team's season is over.
//   The Spotlight is otherwise never lower than third; Alerts is always first and cannot be hidden.
// The thresholds are internal defaults named by the rulings (not league values): they live here, once.
export const LEAD = Object.freeze({ issueHours: 48, featuredDays: 7, nothingDueHours: 24, liveWithinHours: 2 });
export function leadRuleHolds(lead) {
  if (!lead) return false;
  const fresh = (typeof lead.issueAgeHours === 'number' && lead.issueAgeHours < LEAD.issueHours) || (typeof lead.featuredAgeDays === 'number' && lead.featuredAgeDays < LEAD.featuredDays);
  const nothingDue = lead.nextDueHours == null || lead.nextDueHours > LEAD.nothingDueHours;
  const noLive = lead.liveWithinHours == null || lead.liveWithinHours > LEAD.liveWithinHours;
  return !!(fresh && nothingDue && noLive);
}
/** stage: 'game' (this team still plays), 'done' (its season is over) or null (no games are being played). */
export function homeOrder({ lead, pinned, stage = null }) {
  let order = stage === 'done' ? ['alerts', 'center', 'snapshot', 'spotlight', 'pulse'] : stage === null && leadRuleHolds(lead) ? ['alerts', 'center', 'spotlight', 'snapshot', 'pulse'] : ['alerts', 'spotlight', 'center', 'snapshot', 'pulse'];
  if (pinned && ['center', 'news', 'dates', 'snapshot', 'market', 'pulse'].includes(pinned)) {
    order = order.filter((x) => x !== pinned);
    order.splice(order.indexOf(stage === 'done' ? 'alerts' : 'spotlight') + 1, 0, pinned);
  }
  return order;
}
