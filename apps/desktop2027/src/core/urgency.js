// Time-pressure levels for obligations (R02 §12.2, R02-1: 72 hours is the working threshold, with graduated urgency).
// Five internal levels are reduced to THREE visual treatments, and the level is always also written as a countdown ("Due in 2h 10m").
//   normal      more than 72 hours away
//   approaching 72 hours or less
//   urgent      24 hours or less (this includes "critical": on the clock, a lock or closing within 2 hours, a deadline within the hour)
// A calculated or unconfigured date never escalates: pass dueMs = null/undefined and the result is "normal".
export const HOUR = 3600000;
export const THRESHOLDS = Object.freeze({ approachingHours: 72, urgentHours: 24, criticalHours: 2 });
export function urgencyOf(dueMs, opts = {}) {
  if (typeof dueMs !== 'number' || !isFinite(dueMs) || opts.calculated) return 'normal';
  if (dueMs <= THRESHOLDS.urgentHours * HOUR) return 'urgent';
  if (dueMs <= THRESHOLDS.approachingHours * HOUR) return 'approaching';
  return 'normal';
}
/** Critical is an internal level only: it shows as "urgent". Exposed so tests and the docs can name it. */
export const isCritical = (dueMs) => typeof dueMs === 'number' && isFinite(dueMs) && dueMs <= THRESHOLDS.criticalHours * HOUR;
/** An urgent official obligation can never be hidden by a collapsed section (R02-1). */
export const mustStayVisible = (dueMs) => urgencyOf(dueMs) === 'urgent' || urgencyOf(dueMs) === 'approaching';
