// utils/payroll/thirdSaturday.js
//
// The 3rd Saturday is a half working day, so missing it costs half a day's pay.
// Shared by the salary engine, the employee's live salary and the Deduction
// Waivers screen, so the amount charged and the amount shown always agree.

// The rule starts with December 2026. Before that a missed 3rd Saturday was
// never charged, and reopening an old month must not change its salary.
const HALF_DAY_FROM = "2026-12-01";

export function isThirdSaturdayStr(dk) {
  const d = new Date(dk + "T00:00:00");
  return d.getDay() === 6 && d.getDate() >= 15 && d.getDate() <= 21;
}

// How much of a day's pay an absence on this date costs: 1, 0.5 or 0.
export function absentWeight(dk) {
  if (!isThirdSaturdayStr(dk)) return 1;
  return dk >= HALF_DAY_FROM ? 0.5 : 0;
}
