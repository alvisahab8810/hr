// utils/payroll/thirdSaturday.js
//
// The 3rd Saturday is a half working day, paid in full to anyone who comes in.
// Staying away the whole day costs a full day's pay, like any other day.
// Shared by the salary engine, the employee's live salary and the Deduction
// Waivers screen, so the amount charged and the amount shown always agree.

// The rule starts with December 2026. Before that a missed 3rd Saturday was
// never charged, and reopening an old month must not change its salary.
const CHARGED_FROM = "2026-12-01";

export function isThirdSaturdayStr(dk) {
  const d = new Date(dk + "T00:00:00");
  return d.getDay() === 6 && d.getDate() >= 15 && d.getDate() <= 21;
}

// How much of a day's pay an absence on this date costs: 1 or 0.
export function absentWeight(dk) {
  return isThirdSaturdayStr(dk) && dk < CHARGED_FROM ? 0 : 1;
}
