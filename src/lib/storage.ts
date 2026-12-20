import { version } from "../../package.json";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { open, save as choose } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  isClass,
  reminderDefaults,
  initial,
  key,
  date,
  type Data,
  type Slot,
} from "./model";

export async function load() {
  const raw = isTauri()
    ? await invoke<string | null>("load_planner")
    : localStorage.getItem("rollcall");
  return raw === null ? initial(key()) : decode(raw);
}
let queue = Promise.resolve();
export function save(raw: string) {
  queue = queue
    .catch(() => {})
    .then(async () => {
      if (isTauri()) await invoke("save_planner", { raw });
      else localStorage.setItem("rollcall", raw);
    });
  return queue;
}

export function flushSaves() {
  return queue;
}

export function decode(raw: string): Data {
  const d: Data = JSON.parse(raw);
  delete (d as Data & { demo?: boolean }).demo;
  d.reminders = { ...reminderDefaults, ...d.reminders };
  const prefs = d.reminders;
  const validDate = (k: string) =>
    /^\d{4}-\d\d-\d\d$/.test(k) && key(date(k)) === k && k >= "2000-01-01";
  const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
  const validList = (items: Slot[]) =>
    Array.isArray(items) &&
    new Set(items.map((x) => x?.id)).size === items.length &&
    items.every(
      (x, i) =>
        typeof x?.id === "string" &&
        x.id.length > 0 &&
        Number.isInteger(x.subject) &&
        (x.subject === -1
          ? typeof x.breakLabel === "string" &&
            !!x.breakLabel.trim() &&
            x.breakLabel.length <= 40
          : !!d.subjects[x.subject] && x.breakLabel === undefined) &&
        (x.location === undefined ||
          (typeof x.location === "string" && x.location.length <= 80)) &&
        typeof x.start === "string" &&
        typeof x.end === "string" &&
        clock.test(x.start) &&
        clock.test(x.end) &&
        x.start < x.end &&
        (!i || items[i - 1].end <= x.start),
    );
  if (
    !validDate(d.since) ||
    ![0, 5, 10, 15, 30].includes(prefs.lead) ||
    ![0, 1, 2].includes(prefs.preview) ||
    ![
      prefs.liveUpdates,
      prefs.between,
      prefs.rooms,
      prefs.buttons,
      prefs.widgetButtons,
    ].every((v) => typeof v === "boolean") ||
    ![d.strict, d.ask, d.next].every((x) => typeof x === "boolean") ||
    typeof d.theme !== "string" ||
    !Number.isInteger(d.target) ||
    d.target < 50 ||
    d.target > 99 ||
    !Array.isArray(d.subjects) ||
    !d.subjects.every(
      (s) =>
        typeof s.name === "string" &&
        !!s.name.trim() &&
        Number.isSafeInteger(s.p) &&
        Number.isSafeInteger(s.n) &&
        s.p >= 0 &&
        s.n >= s.p,
    ) ||
    !Array.isArray(d.week) ||
    d.week.length !== 7 ||
    !d.week.every(validList) ||
    typeof d.dates !== "object" ||
    Array.isArray(d.dates) ||
    !Object.entries(d.dates).every(([k, v]) => validDate(k) && validList(v)) ||
    typeof d.marks !== "object" ||
    Array.isArray(d.marks) ||
    !Object.entries(d.marks).every(
      ([key, m]) =>
        ["P", "A", "C"].includes(m) &&
        d.dates[key.slice(0, 10)]?.some(
          (slot) => isClass(slot) && slot.id === key.slice(10),
        ),
    )
  )
    throw Error("Invalid backup");
  return d;
}

export async function backup(d: Data) {
  const defaultPath = "Rollcall-" + key() + ".json",
    raw = JSON.stringify(d);
  if (isTauri()) {
    const path = await choose({ defaultPath });
    if (!path) return false;
    await writeTextFile(path, raw);
  } else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
    a.download = defaultPath;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  return true;
}

export async function restore() {
  if (isTauri()) {
    const path = await open({ multiple: false });
    return path ? decode(await readTextFile(path)) : null;
  }
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".json";
  const file = await new Promise<File | undefined>((resolve) => {
    input.onchange = () => resolve(input.files?.[0]);
    input.oncancel = () => resolve(undefined);
    input.click();
  });
  return file ? decode(await file.text()) : null;
}
const repo = "theshubhamdeveloper/rollcall";
export async function update() {
  try {
    const response = await fetch(
      "https://api.github.com/repos/" + repo + "/releases/latest",
    );
    if (response.status === 404) return "No public release yet.";
    if (!response.ok) throw Error();
    const tag = (await response.json()).tag_name as string;
    if (!/^v?\d+\.\d+\.\d+$/.test(tag)) throw Error();
    const latest = tag.replace(/^v/, "").split(".").map(Number);
    const current = version.split(".").map(Number);
    const changed = latest.findIndex((part, i) => part !== current[i]);
    if (changed >= 0 && latest[changed] > current[changed]) {
      const url = "https://github.com/" + repo + "/releases/latest";
      if (isTauri()) await openUrl(url);
      else window.open(url, "_blank", "noopener");
      return tag + " available on GitHub";
    }
    return "You’re up to date.";
  } catch {
    return "Rollcall couldn’t find a release on GitHub. Check your connection or try again later.";
  }
}
