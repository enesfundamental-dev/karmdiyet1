// Week + day helpers. Days are 0..6 with 0 = Monday.
export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const DAY_NAMES_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const MEAL_ORDER = ["breakfast", "snack1", "lunch", "snack2", "dinner"] as const;
export type MealType = (typeof MEAL_ORDER)[number];
export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Breakfast",
  snack1: "Snack",
  lunch: "Lunch",
  snack2: "Snack",
  dinner: "Dinner",
};

export function startOfWeek(d: Date = new Date()): Date {
  const date = new Date(d);
  date.setHours(0, 0, 0, 0);
  // JS: Sun=0..Sat=6, we want Mon=0
  const js = date.getDay();
  const monIdx = (js + 6) % 7;
  date.setDate(date.getDate() - monIdx);
  return date;
}

export function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseYmd(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

export function currentDayIndex(): number {
  const js = new Date().getDay();
  return (js + 6) % 7;
}

export function formatDateLong(d: Date): string {
  return d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
}
