import { isClass, slots, shift, mark, type Data, type Slot } from "./model";
type Bridge = {
  schedule: (json: string) => void;
  pending: () => string;
  acknowledge: (keys: string) => void;
};
const android = () => (window as Window & { Rollcall?: Bridge }).Rollcall;

// Keep the Android queue until the planner has been durably saved. Applying
// twice is harmless, and a stale widget must never overwrite a manual mark.
export function mergePending(
  d: Data,
  pending: Record<string, string>,
  today: string,
) {
  for (const [key, value] of Object.entries(pending)) {
    const day = key.slice(0, 10);
    if (day > today || d.marks[key] || (value !== "P" && value !== "A"))
      continue;
    const x = slots(d, day).find((x) => x.id === key.slice(10));
    if (x && isClass(x)) mark(d, day, [x], value);
  }
}
export async function syncAndroid(
  d: Data,
  today: string,
  persist: (raw: string) => Promise<void>,
) {
  const bridge = android();
  if (!bridge) return;
  const pending = JSON.parse(bridge.pending() || "{}");
  const keys = Object.keys(pending);
  if (!keys.length) return;
  mergePending(d, pending, today);
  await persist(JSON.stringify(d));
  bridge.acknowledge(JSON.stringify(keys));
}
// Android needs the recurring rule even if the user never opens the app again.
export function reminderSchedule(d: Data, today: string) {
  function template(x: Slot, day?: string) {
    return {
      id: x.id,
      name: x.breakLabel ?? d.subjects[x.subject].name,
      recess: !isClass(x),
      location: x.location ?? "",
      start: x.start,
      end: x.end,
      mark: day ? (d.marks[day + x.id] ?? "") : "",
    };
  }
  // Retain yesterday for westward time-zone changes, but no older history.
  const since = shift(today, -1);
  return {
    week: d.week.map((slots) => slots.map((x) => template(x))),
    dates: Object.fromEntries(
      Object.entries(d.dates)
        .filter(([k]) => k >= since)
        .map(([k, list]) => [k, list.map((x) => template(x, k))]),
    ),
  };
}
export async function schedule(d: Data, today: string) {
  const bridge = android();
  if (!bridge) return;
  const style = getComputedStyle(document.documentElement);
  const colors = Object.fromEntries(
    ["bg", "panel", "fg", "sub", "primary", "secondary", "on-primary"].map(
      (token) => [token, style.getPropertyValue("--" + token).trim()],
    ),
  );
  bridge.schedule(
    JSON.stringify({
      ...reminderSchedule(d, today),
      next: d.next,
      ask: d.ask,
      ...d.reminders,
      colors,
    }),
  );
}

export function clearWidgetMarks() {
  const bridge = android();
  if (bridge)
    bridge.acknowledge(
      JSON.stringify(Object.keys(JSON.parse(bridge.pending() || "{}"))),
    );
}
