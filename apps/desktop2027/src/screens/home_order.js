// Home section order (R02 §12.1 and R02-1). Pure, so a test can prove it.
//   Default: Alerts · Spotlight · UPS Center · My snapshot · League pulse.
//   Editorial lead rule holds -> UPS Center moves above the Spotlight. It holds only when ALL are true:
//     an issue under 48 hours old (or featured coverage under 7 days), nothing due within 24 hours, and no live game, draft clock
//     or auction closing within 2 hours. It can never apply during a live event.
//   An owner may prioritize ONE of center | snapshot | news | market | pulse (news and market are parts of the snapshot rail, R02-2 and R02-3): it sits directly below the Spotlight, wherever the Spotlight is.
//   The Spotlight is never lower than third; Alerts is always first and cannot be hidden.
// The thresholds are internal defaults named by the rulings (not league values): they live here, once.
export const LEAD = Object.freeze({ issueHours: 48, featuredDays: 7, nothingDueHours: 24, liveWithinHours: 2 });
export function leadRuleHolds(lead) {
  if (!lead) return false;
  const fresh = (typeof lead.issueAgeHours === 'number' && lead.issueAgeHours < LEAD.issueHours) || (typeof lead.featuredAgeDays === 'number' && lead.featuredAgeDays < LEAD.featuredDays);
  const nothingDue = lead.nextDueHours == null || lead.nextDueHours > LEAD.nothingDueHours;
  const noLive = lead.liveWithinHours == null || lead.liveWithinHours > LEAD.liveWithinHours;
  return !!(fresh && nothingDue && noLive);
}
export function homeOrder({ lead, pinned }) {
  let order = leadRuleHolds(lead) ? ['alerts', 'center', 'spotlight', 'snapshot', 'pulse'] : ['alerts', 'spotlight', 'center', 'snapshot', 'pulse'];
  if (pinned && ['center', 'snapshot', 'news', 'market', 'pulse'].includes(pinned)) {
    order = order.filter((x) => x !== pinned);
    order.splice(order.indexOf('spotlight') + 1, 0, pinned);
  }
  return order;
}
