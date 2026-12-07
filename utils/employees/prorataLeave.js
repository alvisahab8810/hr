// Pro-rata yearly leave quota (financial year April–March).
// Joining month counts in full; result rounded UP to the nearest half day.
// Employees who joined before the FY started get the full quota.

export const FULL_QUOTA = { casual: 20, sick: 10 };

export function getFyYear(date = new Date()) {
  const d = new Date(date);
  return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
}

const roundUpHalf = (n) => Math.ceil(n * 2) / 2;

export function getProrataTotals(dateOfJoining, fyYear) {
  const join = dateOfJoining ? new Date(dateOfJoining) : null;
  if (!join || isNaN(join) || join < new Date(fyYear, 3, 1)) return { ...FULL_QUOTA };

  // Months from joining month to March (inclusive)
  const months = Math.max(0, (fyYear + 1) * 12 + 2 - (join.getFullYear() * 12 + join.getMonth()) + 1);
  return {
    casual: roundUpHalf((FULL_QUOTA.casual * months) / 12),
    sick:   roundUpHalf((FULL_QUOTA.sick * months) / 12),
  };
}

// Fields to pass into LeaveBalance.create — "earned" is the pool casual leave
// is approved against.
export function prorataBalanceFields(dateOfJoining, fyYear) {
  const t = getProrataTotals(dateOfJoining, fyYear);
  return { sick: { total: t.sick, used: 0 }, earned: { total: t.casual, used: 0 } };
}
