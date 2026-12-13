/** Pure date helpers for the admin content calendar (local timezone). */

export interface CalendarDay {
  /** Local YYYY-MM-DD key. */
  key: string;
  date: Date;
  inMonth: boolean;
  isToday: boolean;
}

export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** 6-week (42-cell) grid starting Sunday on/before the 1st of `month`. */
export function buildMonthGrid(month: Date, today: Date = new Date()): CalendarDay[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(first);
  start.setDate(first.getDate() - first.getDay());
  const todayKey = dayKey(today);
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    return {
      key: dayKey(date),
      date,
      inMonth: date.getMonth() === month.getMonth(),
      isToday: dayKey(date) === todayKey,
    };
  });
}

export function addMonths(month: Date, delta: number): Date {
  return new Date(month.getFullYear(), month.getMonth() + delta, 1);
}

export interface CalendarPlacementDates {
  publishedAt: number | null;
  createdAt?: number | null;
  updatedAt?: number | null;
}

/**
 * Day a post sits on in the calendar: its publish/schedule date, falling
 * back to createdAt (then updatedAt) for legacy published posts saved
 * with an empty publish date, so they never vanish from the calendar.
 */
export function calendarPlacementUnix(
  post: CalendarPlacementDates
): number | null {
  return post.publishedAt || post.createdAt || post.updatedAt || null;
}

/**
 * Unix seconds for `targetDay` keeping the original time-of-day
 * (09:00 local when the post had no date, e.g. an unscheduled draft).
 */
export function rescheduleUnix(
  targetDayKey: string,
  originalUnix: number | null
): number {
  const [y, m, d] = targetDayKey.split("-").map(Number);
  const original = originalUnix ? new Date(originalUnix * 1000) : null;
  const date = new Date(
    y,
    (m ?? 1) - 1,
    d ?? 1,
    original ? original.getHours() : 9,
    original ? original.getMinutes() : 0,
    0
  );
  return Math.floor(date.getTime() / 1000);
}
