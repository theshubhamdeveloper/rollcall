export type Subject = { name: string; p: number; n: number };
export type Slot = {
  id: string;
  subject: number;
  location?: string;
  // Breaks use subject -1 and never receive attendance.
  breakLabel?: string;
  start: string;
  end: string;
};
export type Mark = "P" | "A" | "C";
export const reminderDefaults = {
  lead: 10,
  liveUpdates: false,
  between: true,
  rooms: true,
  buttons: true,
  widgetButtons: true,
  preview: 2,
};
export const isClass = (slot: Slot) => slot.subject >= 0;
export type Data = {
  reminders: typeof reminderDefaults;
  since: string;
  subjects: Subject[];
  week: Slot[][];
  dates: Record<string, Slot[]>;
  marks: Record<string, Mark>;
  theme: string;
  target: number;
  next: boolean;
  ask: boolean;
  strict: boolean;
};
export const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export function key(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export const date = (k: string) => new Date(k + "T12:00");
export function shift(k: string, i: number) {
  let d = date(k);
  d.setDate(d.getDate() + i);
  return key(d);
}
export function initial(today: string): Data {
  return {
    since: today,
    subjects: [],
    week: days.map(() => []),
    dates: {},
    marks: {},
    theme: "Carbon",
    target: 75,
    reminders: { ...reminderDefaults },
    next: false,
    ask: false,
    strict: true,
  };
}
export function slots(d: Data, k: string) {
  return d.dates[k] ?? d.week[date(k).getDay()];
}
export function budget(p: number, n: number, t: number) {
  const deficit = n * t - p * 100;
  return {
    p,
    n,
    pct: n ? (100 * p) / n : 0,
    skip: Math.floor(Math.max(0, -deficit) / t),
    need: deficit > 0 ? Math.ceil(deficit / (100 - t)) : 0,
  };
}
export function stats(d: Data, today: string, s = -1) {
  let p = 0,
    n = 0;
  d.subjects.forEach((a, i) => {
    if (s === -1 || s === i) {
      p += a.p;
      n += a.n;
    }
  });
  for (const [k, list] of Object.entries(d.dates))
    if (k <= today)
      for (const x of list) {
        if (!isClass(x)) continue;
        const m = d.marks[k + x.id];
        if ((s === -1 || s === x.subject) && m && m !== "C") {
          n++;
          if (m === "P") p++;
        }
      }
  return budget(p, n, d.target);
}
export function mark(d: Data, k: string, list: Slot[], m: Mark | null) {
  d.dates[k] ??= slots(d, k).slice();
  for (const x of list) {
    if (!isClass(x)) continue;
    if (m) d.marks[k + x.id] = m;
    else delete d.marks[k + x.id];
  }
}
// Reservations are counted once, whether comparing individual days or a whole week.
function nextWeek(d: Data, today: string) {
  const booked: Slot[] = [];
  const candidates: { date: string; classes: Slot[] }[] = [];
  for (let i = 1; i <= 7; i++) {
    const date = shift(today, i);
    const classes: Slot[] = [];
    for (const slot of slots(d, date)) {
      if (!isClass(slot)) continue;
      const status = d.marks[date + slot.id];
      if (status === "A") booked.push(slot);
      else if (!status) classes.push(slot);
    }
    if (classes.length) candidates.push({ date, classes });
  }
  return { booked, candidates };
}
export function plan(d: Data, today: string) {
  const all = stats(d, today),
    by = d.subjects.map((_, i) => stats(d, today, i));
  const { booked, candidates } = nextWeek(d, today);
  return candidates
    .map(({ date: k, classes: list }) => {
      const projected = [...booked, ...list];
      const risks = d.subjects.filter((_, j) => {
        const count = projected.filter((x) => x.subject === j).length;
        return count && count > by[j].skip;
      });
      return {
        k,
        list,
        risks,
        safe: projected.length <= all.skip && (!d.strict || !risks.length),
        after: budget(all.p, all.n + projected.length, d.target),
      };
    })
    .sort(
      (a, b) =>
        Number(b.safe) - Number(a.safe) ||
        (d.strict ? a.risks.length - b.risks.length : 0) ||
        a.list.length - b.list.length,
    );
}

// Slot references can be shared by a weekly template and a date override.
// Copy each slot when renumbering so the same reference isn't changed twice.
export function removeSubject(d: Data, index: number) {
  const without = (items: Slot[]) =>
    items
      .filter((x) => x.subject !== index)
      .map((x) => (x.subject > index ? { ...x, subject: x.subject - 1 } : x));
  for (const [k, items] of Object.entries(d.dates)) {
    for (const item of items)
      if (item.subject === index) delete d.marks[k + item.id];
    d.dates[k] = without(items);
  }
  d.week = d.week.map(without);
  d.subjects.splice(index, 1);
}

export function clockLabel(value: string) {
  const h = Number(value.slice(0, 2));
  return (h % 12 || 12) + value.slice(2) + (h >= 12 ? " PM" : " AM");
}
export function clockValue(hour: number, minute: string, period: string) {
  return (
    String((hour % 12) + (period === "PM" ? 12 : 0)).padStart(2, "0") +
    ":" +
    minute
  );
}

// Compare all combinations of the next seven scheduled dates (at most 128).
// Each booked absence counts once, even if the rest of that date is selected.
export function dayBudget(d: Data, today: string) {
  const total = stats(d, today).skip;
  const limits = d.subjects.map((_, i) => stats(d, today, i).skip);
  const { booked, candidates } = nextWeek(d, today);
  let best: string[] = [];
  let cost = Infinity;
  for (let mask = 1; mask < 1 << candidates.length; mask++) {
    const selected = candidates.filter((_, i) => mask & (1 << i));
    if (selected.length < best.length) continue;
    const skipped = booked.concat(selected.flatMap((day) => day.classes));
    if (
      skipped.length > total ||
      (selected.length === best.length && skipped.length >= cost)
    )
      continue;
    const used = new Map<number, number>();
    if (
      d.strict &&
      skipped.some(({ subject }) => {
        const n = (used.get(subject) ?? 0) + 1;
        used.set(subject, n);
        return n > limits[subject];
      })
    )
      continue;
    best = selected.map((day) => day.date);
    cost = skipped.length;
  }
  return { dates: best, scheduled: candidates.length, booked: booked.length };
}
