export function weekdaysBetween(start, end) {
  const first = new Date(start);
  const last = new Date(end);
  first.setUTCHours(0, 0, 0, 0);
  last.setUTCHours(0, 0, 0, 0);
  let count = 0;
  for (const date = new Date(first); date <= last; date.setUTCDate(date.getUTCDate() + 1)) {
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
  }
  return count;
}

export function calculateWorkMinutes(checkIn, checkOut) {
  if (!checkIn || !checkOut) return null;
  return Math.max(0, Math.round((new Date(checkOut) - new Date(checkIn)) / 60000));
}

export function calculateNetPay(basic, allowances, deductions) {
  return basic + allowances - deductions;
}
