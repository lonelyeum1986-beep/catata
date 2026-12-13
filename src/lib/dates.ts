/** Local-date helpers shared by the planner, shell, and first-run seeding. */

export function toISODate(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** Monday of the week containing `date` (weeks run Monday–Sunday). */
export function mondayOfWeek(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayIndex = (monday.getDay() + 6) % 7; // Monday = 0 … Sunday = 6
  monday.setDate(monday.getDate() - dayIndex);
  return monday;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** e.g. "8 Dec – 14 December 2026" (handles weeks spanning two months). */
export function weekRangeLabel(monday: Date): string {
  const sunday = addDays(monday, 6);
  const monthYear = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
  });
  if (monday.getMonth() === sunday.getMonth()) {
    return `${monday.getDate()} – ${sunday.getDate()} ${monthYear.format(sunday)}`;
  }
  const monthShort = new Intl.DateTimeFormat('en-US', { month: 'short' });
  return `${monday.getDate()} ${monthShort.format(monday)} – ${sunday.getDate()} ${monthYear.format(sunday)}`;
}

/** Current timestamp for event handlers (kept out of render). */
export function nowTimestamp(): number {
  return Date.now();
}
