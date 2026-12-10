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

// Live CL/SL balance for the FY containing refDate — same numbers the employee
// sees on their Leaves page (used = approved leaves; Half Day never counts).
export async function getLiveBalance(employeeId, dateOfJoining, refDate = new Date()) {
  const { default: LeaveApplication } = await import("@/models/employees/LeaveApplication");
  const fyYear = getFyYear(refDate);
  const totals = getProrataTotals(dateOfJoining, fyYear);
  const approved = await LeaveApplication.find({
    employee: employeeId,
    status: "Approved",
    startDate: { $gte: new Date(fyYear, 3, 1), $lte: new Date(fyYear + 1, 2, 31, 23, 59, 59) },
  }).lean();
  const used = { casual: 0, sick: 0 };
  for (const l of approved) {
    if (l.leaveType === "Casual Leave") used.casual += l.totalDays || 0;
    else if (l.leaveType === "Sick Leave") used.sick += l.totalDays || 0;
  }
  return {
    casual: { total: totals.casual, used: used.casual, left: totals.casual - used.casual },
    sick:   { total: totals.sick,   used: used.sick,   left: totals.sick - used.sick },
  };
}

// Fields to pass into LeaveBalance.create — "earned" is the pool casual leave
// is approved against.
export function prorataBalanceFields(dateOfJoining, fyYear) {
  const t = getProrataTotals(dateOfJoining, fyYear);
  return { sick: { total: t.sick, used: 0 }, earned: { total: t.casual, used: 0 } };
}
