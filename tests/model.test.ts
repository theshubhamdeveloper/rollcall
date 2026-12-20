/// <reference types="bun" />

import { test, expect } from "bun:test";
import {
  type Data,
  budget,
  initial,
  removeSubject,
  dayBudget,
  clockLabel,
  clockValue,
  slots,
  shift,
  mark,
  stats,
  plan,
} from "../src/lib/model";
import {
  finish,
  applyWeek,
  parseWeek,
  reviewEdits,
  editPrompt,
  promptText,
} from "../src/lib/timetable";
import { mergePending, reminderSchedule } from "../src/lib/reminders";
import { decode } from "../src/lib/storage";
import sample from "./week.json";
function populated(day: string): Data {
  return { ...initial(day), ...structuredClone(sample) };
}
const today = "2026-12-18";
test("exact cutoff and recovery", () => {
  expect(budget(3, 4, 75).skip).toBe(0);
  expect(budget(3, 5, 75).need).toBe(3);
  expect(budget(0, 0, 75).need).toBe(0);
  expect(budget(8, 8, 80).skip).toBe(2);
});
test("integer budgets are maximal and recovery runs are minimal", () => {
  for (const t of [50, 65, 75, 80, 90, 99])
    for (let n = 1; n < 40; n++)
      for (let p = 0; p <= n; p++) {
        const { need, skip } = budget(p, n, t);
        expect((p + need) * 100 >= (n + need + skip) * t).toBe(true);
        if (need) expect((p + need - 1) * 100 < (n + need - 1) * t).toBe(true);
        else expect(p * 100 < (n + skip + 1) * t).toBe(true);
      }
});
test("marked history survives week edits, cancellation and undo", () => {
  const d = populated(today),
    list = slots(d, today);
  mark(d, today, list, "P");
  d.week[5] = [];
  expect(stats(d, today).p).toBe(83);
  mark(d, today, list, "C");
  expect(stats(d, today).n).toBe(96);
  mark(d, today, list, "A");
  mark(d, today, list, null);
  expect(stats(d, today).n).toBe(96);
});
test("weekend below subject cutoff, holiday and later absence", () => {
  const d = populated(today),
    sat = shift(today, 1);
  expect(plan(d, today).find((x) => x.k === sat)?.safe).toBe(false);
  d.strict = false;
  expect(plan(d, today)[0].k).toBe(sat);
  mark(d, sat, slots(d, sat), "A");
  expect(plan(d, today).some((x) => x.k === sat)).toBe(false);
  expect(stats(d, today).n).toBe(96);
  expect(stats(d, sat).n).toBe(97);
  expect(plan(d, today).find((x) => x.k === shift(today, 2))?.after.n).toBe(99);
  d.dates[sat] = [];
  expect(plan(d, today).some((x) => x.k === sat)).toBe(false);
});
test("backup round trip and rejection", () => {
  const d = populated(today);
  expect(decode(JSON.stringify(d))).toEqual(d);
  expect(() => decode("{}")).toThrow();
  d.week[0][0].subject = 99;
  expect(() => decode(JSON.stringify(d))).toThrow();
});
test("removal updates the weekly timetable and saved dates independently", () => {
  const d = populated(today);
  mark(d, today, slots(d, today), "P");
  removeSubject(d, 1);
  expect(d.week[5].map((x) => x.subject)).toEqual([0, 1, 3]);
  expect(d.dates[today]).toEqual(d.week[5]);
  expect(Object.keys(d.marks)).toHaveLength(3);
  expect(decode(JSON.stringify(d))).toEqual(d);
});
test("12 hour time handles noon and midnight", () => {
  expect(clockLabel("00:05")).toBe("12:05 AM");
  expect(clockLabel("12:05")).toBe("12:05 PM");
  expect(clockValue(12, "10", "AM")).toBe("00:10");
  expect(clockValue(1, "30", "PM")).toBe("13:30");
});

test("import matches subjects and preserves history, marks and holidays", () => {
  const d = populated(today);
  const past = slots(d, today);
  mark(d, today, past, "P");
  const holiday = shift(today, 1);
  d.dates[holiday] = [];
  const rows = parseWeek(
    JSON.stringify([
      { day: "Monday", subject: "Robotics", start: "10:00", end: "11:00" },
      {
        day: "Monday",
        subject: "data structures",
        start: "09:00",
        end: "09:40",
      },
    ]),
  );
  const updated = applyWeek(d, rows, today);
  expect(updated.subjects.length).toBe(6);
  expect(updated.week[1].map((s) => s.subject)).toEqual([0, 5]);
  expect(slots(updated, today)).toEqual(past);
  expect(slots(updated, holiday)).toEqual([]);
  expect(stats(updated, today).p).toBe(83);
  expect(applyWeek(initial(today), rows, today).subjects.length).toBe(2);
});
test("bad replies and overlapping periods fail before any changes", () => {
  const row = {
    day: "Wednesday",
    subject: "Math",
    start: "11:00",
    end: "11:40",
  };
  for (const x of [
    "[]",
    "oops",
    JSON.stringify([row, row]),
    JSON.stringify([{ ...row, end: "26:00" }]),
    JSON.stringify([{ ...row, day: "holiday" }]),
  ])
    expect(() => parseWeek(x)).toThrow();
  expect(finish("11:45", 40)).toBe("12:25");
  expect(finish("23:15", 60)).toBeNull();
});
test("queued Android marks can be replayed but never overwrite existing records", () => {
  const d = populated(today);
  const [a, b] = slots(d, today);
  mark(d, today, [a], "A");
  const queue = {
    [today + a.id]: "P",
    [today + b.id]: "P",
    [today + "missing"]: "A",
  };
  mergePending(d, queue, today);
  mergePending(d, queue, today);
  expect(stats(d, today).n).toBe(98);
  expect(stats(d, today).p).toBe(80);
});
test("changing past attendance replaces the old mark without changing the weekly routine", () => {
  const d = populated(today);
  const past = shift(today, -1);
  const weekly = d.week[new Date(past + "T12:00").getDay()];
  d.dates[past] = weekly.slice();
  const x = weekly[0];
  const base = stats(d, today, x.subject);
  for (const value of ["P", "A", "C", null] as const) {
    mark(d, past, [x], value);
    const counted = Number(value === "A" || value === "P");
    const present = Number(value === "P");
    const saved = decode(JSON.stringify(d));
    expect(stats(saved, today)).toEqual(budget(79 + present, 96 + counted, 75));
    expect(stats(saved, today, x.subject)).toEqual(
      budget(base.p + present, base.n + counted, 75),
    );
    expect(saved.week).toEqual(populated(today).week);
  }
});

test("day budget uses jointly safe days and respects repeated classes", () => {
  const d = initial(today);
  d.subjects = [
    { name: "Math", p: 9, n: 10 },
    { name: "History", p: 6, n: 8 },
  ];
  const math = { id: "m", subject: 0, start: "09:00", end: "10:00" };
  const history = { ...math, id: "h", subject: 1 };
  const dates = [1, 2, 3, 4].map((i) => shift(today, i));
  d.dates[dates[0]] = [
    math,
    { ...math, id: "b", start: "10:00", end: "11:00" },
  ];
  d.dates[dates[1]] = [math];
  d.dates[dates[2]] = [history];
  d.dates[dates[3]] = [math];
  expect(dayBudget(d, today).dates).toEqual([dates[1], dates[3]]);
  mark(d, dates[1], [math], "A");
  expect(dayBudget(d, today).dates).toEqual([dates[3]]);
  mark(d, dates[3], [math], "C");
  expect(dayBudget(d, today).dates).toEqual([]);
  d.strict = false;
  expect(dayBudget(d, today).dates).toEqual([dates[2]]);
});
test("locations stay with each lecture across import, marking and restore", () => {
  const row = { day: "Friday", subject: "Math", start: "09:00", end: "09:40" };
  const d = applyWeek(
    initial(today),
    parseWeek(
      JSON.stringify([
        { ...row, location: "  Room 004  " },
        { ...row, start: "10:00", end: "11:00", room: 205 },
        { ...row, start: "11:00", end: "11:40" },
      ]),
    ),
    today,
  );
  mark(d, today, slots(d, today), "P");
  expect(
    slots(decode(JSON.stringify(d)), today).map((x) => x.location),
  ).toEqual(["Room 004", "205", undefined]);
  expect(() => parseWeek(JSON.stringify([{ ...row, location: {} }]))).toThrow();
});
test("invalid backups cannot attach one attendance record to two classes", () => {
  const d = populated(today);
  d.week[1][1].id = d.week[1][0].id;
  expect(() => decode(JSON.stringify(d))).toThrow();
});
test("partially planned days only charge the unmarked classes again", () => {
  const d = populated(today),
    monday = shift(today, 3),
    list = slots(d, monday);
  mark(d, monday, list.slice(0, 1), "A");
  const option = plan(d, today).find((x) => x.k === monday)!;
  expect(option.list).toHaveLength(3);
  expect(option.after.n).toBe(100);
  mark(d, monday, list, "A");
  expect(plan(d, today).some((x) => x.k === monday)).toBe(false);
});

test("recess is visible but never counts as attendance or a day off", () => {
  const d = applyWeek(
    initial(today),
    parseWeek(
      JSON.stringify([
        {
          day: "Friday",
          type: "break",
          subject: "Lunch",
          start: "12:00",
          end: "12:30",
        },
        { day: "Friday", subject: "OS", start: "12:30", end: "13:30" },
        {
          day: "Saturday",
          type: "break",
          subject: "Recess",
          start: "11:00",
          end: "11:15",
        },
      ]),
    ),
    today,
  );
  expect(d.subjects.map((s) => s.name)).toEqual(["OS"]);
  const [lunch, os] = slots(d, today);
  mark(d, today, [lunch, os], "P");
  expect(stats(d, today).n).toBe(1);
  expect(d.marks[today + lunch.id]).toBeUndefined();
  expect(plan(d, today).map((v) => v.list.length)).toEqual([1]);
  expect(dayBudget(d, today).scheduled).toBe(1);
  expect(slots(decode(JSON.stringify(d)), today)[0].breakLabel).toBe("Lunch");
  d.marks[today + lunch.id] = "P";
  expect(() => decode(JSON.stringify(d))).toThrow();
});
test("older backups gain reminder defaults and keep their switches", () => {
  const d = populated(today);
  d.ask = true;
  const legacy = JSON.stringify(d, (key, value) =>
    key === "reminders" ? undefined : value,
  );
  expect(decode(legacy).reminders).toEqual(d.reminders);
  expect(decode(legacy).ask).toBe(true);
  d.reminders.preview = -1;
  expect(() => decode(JSON.stringify(d))).toThrow();
});

test("Live Updates are opt-in for existing sticky notifications", () => {
  const old = initial(today);
  old.next = true;
  const legacy = JSON.stringify(old, (key, value) =>
    key === "liveUpdates" ? undefined : value,
  );
  expect(decode(legacy).reminders.liveUpdates).toBe(false);
  old.reminders.liveUpdates = true;
  expect(decode(JSON.stringify(old)).reminders.liveUpdates).toBe(true);
  expect(() =>
    decode(
      JSON.stringify(old, (key, value) =>
        key === "liveUpdates" ? "true" : value,
      ),
    ),
  ).toThrow();
});

test("fresh planners are empty and upgrading keeps existing attendance", () => {
  const blank = initial(today);
  expect(blank.subjects).toEqual([]);
  expect(blank.week.flat()).toEqual([]);
  const saved = populated(today);
  mark(saved, today, slots(saved, today), "P");
  const upgraded = decode(JSON.stringify({ ...saved, demo: true }));
  expect(upgraded).toEqual(saved);
  applyWeek(
    upgraded,
    parseWeek(
      '[{"day":"Friday","subject":"Lab","start":"11:00","end":"12:00"}]',
    ),
    today,
  );
  expect(stats(upgraded, today).n).toBe(100);
});

test("photo edits keep omitted classes, rooms, attendance and date overrides", () => {
  const d = populated(today);
  const monday = d.week[1];
  monday[0].location = "Lab 01";
  mark(d, today, slots(d, today), "P");
  d.dates[shift(today, 1)] = [];
  const snapshot = structuredClone(d);
  const prompt = editPrompt(d);
  expect(prompt).toContain("Lab 01");
  expect(prompt).not.toContain(today);
  expect(prompt).not.toContain('"marks"');
  const edit = reviewEdits(
    d,
    JSON.stringify([
      {
        replaces: "Monday 09:00",
        day: "Monday",
        subject: "Data Structures",
        start: "08:45",
        end: "09:45",
      },
      { remove: "Monday 10:00" },
      {
        type: "break",
        day: "Monday",
        subject: "Recess",
        start: "10:05",
        end: "10:20",
      },
      {
        day: "Friday",
        subject: "Robotics",
        start: "09:00",
        end: "09:50",
        location: "Hall 1",
      },
    ]),
  );
  expect(d).toEqual(snapshot);
  expect(edit.before.length).toBe(2);
  applyWeek(d, edit.rows, today, edit);
  expect(d.week[1][0].location).toBe("Lab 01");
  expect(d.week[1][1].breakLabel).toBe("Recess");
  expect(d.week[1].slice(2)).toEqual(monday.slice(2));
  expect(d.week[2]).toEqual(snapshot.week[2]);
  expect(d.dates).toEqual(snapshot.dates);
  expect(d.marks).toEqual(snapshot.marks);
  expect(decode(JSON.stringify(d))).toEqual(d);
});
test("photo edits detect overlaps with existing periods and stale references before saving", () => {
  const d = populated(today);
  const clash = { day: "Monday", subject: "Lab", start: "09:15", end: "09:45" };
  expect(() => reviewEdits(d, JSON.stringify([clash]))).toThrow(/overlap/);
  expect(() =>
    reviewEdits(d, JSON.stringify([{ remove: "Monday 02:00" }])),
  ).toThrow();
  expect(() =>
    reviewEdits(
      d,
      JSON.stringify([{ remove: "Monday 09:00" }, { remove: "Monday 09:00" }]),
    ),
  ).toThrow();
  expect(() =>
    parseWeek(JSON.stringify([{ ...clash, replaces: "Monday 09:00" }])),
  ).toThrow();
  const deletion = reviewEdits(d, JSON.stringify([{ remove: "Monday 09:00" }]));
  applyWeek(d, deletion.rows, today, deletion);
  expect(d.week[1].length).toBe(3);
  expect(d.week[1][0].start).toBe("10:00");
});

test("both photo prompts require approval of the latest preview before JSON", () => {
  for (const prompt of [promptText, editPrompt(populated(today))]) {
    expect(prompt).toContain("Never guess");
    expect(prompt).toContain("Do not output JSON in your first reply");
    expect(prompt).toContain("Never infer a time");
    expect(prompt).toContain("Needs confirmation");
    expect(prompt).toContain("CONFIRM to the latest preview");
    expect(prompt).toContain("all questions are resolved");
  }
});
test("an explicitly blank room stays blank after editing a class", () => {
  const d = populated(today);
  d.week[1][0].location = "Room 501";
  const edit = reviewEdits(
    d,
    JSON.stringify([
      {
        day: "Monday",
        subject: "Data Structures",
        start: "09:00",
        end: "09:50",
        location: "",
      },
    ]),
  );
  applyWeek(d, edit.rows, today, edit);
  expect(d.week[1][0].location).toBeUndefined();
});

test("Android gets the weekly template and future exceptions beyond the preview", () => {
  const d = populated(today);
  const later = shift(today, 35);
  const holiday = shift(today, 43);
  d.dates[holiday] = [];
  d.dates[shift(today, -12)] = [];
  mark(d, later, slots(d, later).slice(0, 1), "C");
  const plan = reminderSchedule(d, today);
  expect(plan.week).toHaveLength(7);
  expect(plan.week[5][0].start).toBe("09:00");
  expect(plan.week[5][0].mark).toBe("");
  expect(plan.dates[later][0].mark).toBe("C");
  expect(plan.dates[holiday]).toEqual([]);
  expect(plan.dates[shift(today, -12)]).toBeUndefined();
  expect(reminderSchedule(initial(today), today).week.flat()).toEqual([]);
});
