export function toDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDateString(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function getTodayDateString(): string {
  return toDateString(new Date());
}

/**
 * Returns the current calendar date (YYYY-MM-DD) in Asia/Kolkata (UTC+05:30),
 * matching Postgres `(now() AT TIME ZONE 'Asia/Kolkata')::date`.
 */
export function getTodayInIST(now: Date = new Date()): string {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(now.getTime() + istOffsetMs);
  const year = istDate.getUTCFullYear();
  const month = String(istDate.getUTCMonth() + 1).padStart(2, "0");
  const day = String(istDate.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isTodayInIST(dateStr: string, now: Date = new Date()): boolean {
  return dateStr === getTodayInIST(now);
}

export function isWeekday(): boolean {
  return true;
}

export function getEffectiveWorkingDate(dateStr?: string): string {
  return dateStr ? toDateString(parseDateString(dateStr)) : getTodayDateString();
}

export function getMondayOfWeek(dateStr: string): string {
  const date = parseDateString(dateStr);
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + diff);
  return toDateString(date);
}

export function getWeekDays(mondayStr: string): string[] {
  const monday = parseDateString(mondayStr);
  const days: string[] = [];
  for (let i = 0; i < 7; i++) {
    const current = new Date(monday);
    current.setDate(monday.getDate() + i);
    days.push(toDateString(current));
  }
  return days;
}

export function formatDayName(dateStr: string, format: "short" | "long" = "short"): string {
  const date = parseDateString(dateStr);
  return date.toLocaleDateString("en-US", { weekday: format });
}

export function formatDateDisplay(dateStr: string): string {
  const date = parseDateString(dateStr);
  return date.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export function formatFullDate(dateStr: string): string {
  const date = parseDateString(dateStr);
  return date.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatWeekLabel(mondayStr: string, sundayStr: string): string {
  const mon = parseDateString(mondayStr);
  const sun = parseDateString(sundayStr);
  const monPart = mon.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const sunPart = sun.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  return `${monPart} – ${sunPart}`;
}

export function isDateLocked(targetDate: string, todayDate: string = getTodayDateString()): boolean {
  return targetDate < todayDate;
}
