// When will a guarantee be fully earned? (Keith 2026-12-06: show the projected week and season; canon §D1 per-week earning.)
//
// A forward walk of the SAME earning arithmetic _parseContractData uses (index.js): finished contract years count in full at their actual
// salary; the current year earns round(completed eligible weeks / eligible weeks x salary), eligible weeks running from the week the contract
// began through Week 17; each later season earns round(week / 17 x that year's salary). No new rule, and no price: the cut penalty is still
// only what _computeDropPenalty returns.
//
// Answers { season, week } = the first week after which earned reaches the guarantee, or null. Null whenever the walk can't be proven:
//   - the row is not an unpaid guarantee-rule row (every other rule, a $0 penalty, a held or unpriced row)
//   - the completed weeks or the earning window are unknown
//   - a contract year's salary is not stated, or the years don't add up to the total value
//   - the walk does not reproduce the row's own `earned` at the current week
export function fullEarnPoint(row, ctx) {
  const regular = Number(ctx && ctx.regularSeasonWeeks) || 17;
  const season = Number(ctx && ctx.season);
  const through = ctx && ctx.earnedThroughWeek;
  if (!row || row.basis !== "guarantee_minus_earned" || !(row.penalty > 0) || !(row.guaranteed > 0)) return null;
  if (!Number.isInteger(season) || season < 2000 || !Number.isInteger(through) || through < 0) return null;
  const { cl, yearsPlayed, yearsRemaining, yearSalaries, currentYearSalary, eligibleWeeks, priorEarned, earned, tcv } = row;
  if (!Number.isInteger(cl) || !Number.isInteger(yearsPlayed) || !(yearsRemaining >= 1) || yearsPlayed + yearsRemaining !== cl) return null;
  if (!(eligibleWeeks >= 1) || !(currentYearSalary > 0) || !Number.isFinite(priorEarned) || !Number.isFinite(earned)) return null;

  // every contract year's actual salary: this season's is the one the calculation used; the others must be stated in the contract text
  const salaries = [];
  for (let y = 1; y <= cl; y += 1) {
    const s = y === yearsPlayed + 1 ? currentYearSalary : yearSalaries && yearSalaries[y];
    if (!Number.isFinite(s) || s < 0) return null;
    salaries.push(s);
  }
  if (salaries.reduce((a, b) => a + b, 0) !== tcv) return null;
  if (salaries.slice(0, yearsPlayed).reduce((a, b) => a + b, 0) !== priorEarned) return null;

  const startsAt = Number(ctx && ctx.acquisitionWeek) >= 1 ? Number(ctx.acquisitionWeek) : 1;
  const thisYear = (week) => Math.round((Math.max(0, Math.min(eligibleWeeks, week - (startsAt - 1))) / eligibleWeeks) * currentYearSalary);
  if (priorEarned + thisYear(through) !== earned) return null;

  for (let week = through + 1; week <= regular; week += 1) {
    if (priorEarned + thisYear(week) >= row.guaranteed) return { season, week };
  }
  let banked = priorEarned + currentYearSalary;
  for (let later = 1; yearsPlayed + later < cl; later += 1) {
    const salary = salaries[yearsPlayed + later];
    for (let week = 1; week <= regular; week += 1) {
      if (banked + Math.round((week / regular) * salary) >= row.guaranteed) return { season: season + later, week };
    }
    banked += salary;
  }
  return null;
}
