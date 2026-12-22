// Who may have an account. The same rule runs in the browser (so a child's details never leave their device) and on the
// server (so it can't be skipped). A birth date is never stored, only the group.
export type AgeGroup = 'kid' | 'teen' | 'adult';

/** From birth month (1-12) and year. We don't ask for the day, so the birthday counts only once its month is over. */
export function ageGroup(month: number, year: number, now = new Date()): AgeGroup | null {
  const y = now.getFullYear(), m = now.getMonth() + 1;
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < y - 115 || year > y || (year === y && month > m)) return null;
  const age = y - year - (m > month ? 0 : 1);
  return age < 13 ? 'kid' : age < 18 ? 'teen' : 'adult';
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
