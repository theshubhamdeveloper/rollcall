import sample from "./week.json" with { type: "json" };
import { preview } from "vite";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4176, strictPort: true },
});
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chromium" });
async function seed(page) {
  await page.addInitScript((fixture) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "yes");
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    localStorage.setItem(
      "rollcall",
      JSON.stringify({
        ...fixture,
        since: now.toISOString().slice(0, 10),
        dates: {},
        marks: {},
        theme: "Carbon",
        target: 75,
        strict: true,
        next: false,
        ask: false,
      }),
    );
  }, sample);
}
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const fixed = new Date(2026, 11, 18, 17, 0);
  await page.clock.setFixedTime(fixed);
  await seed(page);
  await page.goto("http://127.0.0.1:4176");
  const click = (name) =>
    page
      .getByRole(
        ["Today", "Settings", "Subjects", "Timetable"].includes(name)
          ? "tab"
          : "button",
        { name, exact: true },
      )
      .first()
      .click();
  await page.waitForSelector(".hero");
  for (const width of [320, 390, 1080]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({
      animations: "disabled",
      path: "/tmp/roll" + width + ".png",
      fullPage: true,
    });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await page.setViewportSize({ width: 390, height: 1300 });
  await page.screenshot({
    path: "/tmp/rollOverview.png",
    animations: "disabled",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Present Data Structures", exact: true })
    .click();
  const feedback = page.locator("[data-sonner-toast][data-front=true]");
  await feedback.getByText("Present · Data Structures").waitFor();
  await page.screenshot({
    path: "/tmp/rollFeedback.png",
    animations: "disabled",
  });
  await feedback.getByRole("button", { name: "Undo" }).click();
  await page.getByText("79 of 96 attended").waitFor();
  const buttonStyle = async (button) =>
    button.evaluate((el) => {
      const style = getComputedStyle(el);
      return [
        style.height,
        style.borderRadius,
        style.paddingInline,
        style.backgroundColor,
        style.color,
        style.fontWeight,
      ];
    });
  let subjectStyle;
  for (const label of ["Subjects", "Settings", "Timetable"]) {
    await click(label);
    if (label === "Subjects")
      subjectStyle = await buttonStyle(
        page.getByRole("button", { name: "Add subject", exact: true }),
      );
    if (label !== "Settings") {
      const row = page
        .locator(
          label === "Subjects" ? ".subject:visible" : ".lecture-title:visible",
        )
        .first();
      await row.hover();
      assert(
        await row.evaluate(
          (el) =>
            parseFloat(getComputedStyle(el).paddingInlineStart) >= 12 &&
            parseFloat(getComputedStyle(el).paddingTop) >= 10,
        ),
      );
    }
    await page.screenshot({
      animations: "disabled",
      path: "/tmp/roll" + label + ".png",
    });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  const addTrigger = page.getByRole("combobox", { name: "Add to timetable" });
  assert.equal(await addTrigger.getAttribute("data-slot"), "button");
  assert.deepEqual(await buttonStyle(addTrigger), subjectStyle);
  await addTrigger.press("Enter");
  await page.getByRole("listbox").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("listbox").waitFor({ state: "hidden" });
  const chooseAction = async (name) =>
    page.getByRole("option", { name, exact: true }).click();
  await addTrigger.click();
  await page.getByRole("option", { name: "Add break" }).waitFor();
  await page.screenshot({ path: "/tmp/rollAdd.png", animations: "disabled" });
  await chooseAction("Add break");
  await page.getByLabel("Break name").fill("Lunch");
  await page.getByRole("radio", { name: "30 min" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add break" })
    .click();
  await page
    .locator(".lecture:visible")
    .getByText("Lunch", { exact: false })
    .first()
    .waitFor();
  await click("Edit break");
  assert.equal(await page.getByLabel("Break name").inputValue(), "Lunch");
  await click("Remove break");
  await addTrigger.click();
  await chooseAction("Add break");
  await page.getByLabel("Break name").waitFor();
  await page.keyboard.press("Escape");
  await click("Edit class");
  await page.getByLabel("Room or location").fill("Block B · 204");
  await page.screenshot({ path: "/tmp/rollEdit.png", animations: "disabled" });
  await page.getByRole("combobox", { name: "Start minute" }).click();
  await page.getByRole("option", { name: "05", exact: true }).click();
  await page.getByRole("radio", { name: "40 min" }).click();
  await page
    .getByRole("combobox", { name: "End minute" })
    .getByText("45")
    .waitFor();
  await click("Save changes");
  await page
    .locator(".lecture:visible")
    .getByText(/Block B · 204/)
    .waitFor();
  await click("Edit class");
  assert.equal(
    await page.locator("#lecture-location").inputValue(),
    "Block B · 204",
  );
  await page.keyboard.press("Escape");
  await page.getByText("One date only", { exact: true }).click();
  const saturday = new Date(fixed);
  saturday.setDate(saturday.getDate() + ((6 - saturday.getDay() + 7) % 7 || 7));
  const picker = page.getByLabel("Date to change");
  const styleOf = async (element) =>
    element.evaluate((el) => {
      const css = getComputedStyle(el);
      return [
        css.height,
        css.borderRadius,
        css.backgroundColor,
        css.borderColor,
        css.paddingLeft,
      ];
    });
  const pickerStyle = await styleOf(picker);
  for (const width of [320, 390, 680]) {
    await page.setViewportSize({ width, height: 844 });
    assert(
      await page
        .locator(".date-controls:visible")
        .evaluate(
          (el) => el.scrollWidth <= el.clientWidth && el.offsetHeight <= 46,
        ),
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await picker.click();
  await page.screenshot({
    path: "/tmp/rollCalendar.png",
    animations: "disabled",
  });
  const pick = page
    .locator(
      '[data-value="' + saturday.toLocaleDateString("sv-SE") + '"]:visible',
    )
    .last();
  if (!(await pick.count()))
    await page.getByRole("button", { name: /next month/i }).click();
  await pick.click();
  await click("Copy day");
  assert.deepEqual(
    pickerStyle,
    await styleOf(page.getByRole("combobox", { name: "Copy day" })),
  );
  await click("Copy schedule");
  const waitForToast = () =>
    page
      .locator("[data-sonner-toast]")
      .last()
      .waitFor({ state: "hidden", timeout: 8000 });
  await waitForToast();
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: "/tmp/rollOneDate.png",
    animations: "disabled",
  });
  await click("Edit class");
  await page.getByRole("button", { name: /^Cancel class for/ }).click();
  await page.locator(".lecture:visible").getByText("Cancelled").waitFor();
  await click("Edit class");
  await page.getByRole("button", { name: /^Restore class for/ }).click();
  await waitForToast();
  for (const width of [320, 390, 680]) {
    await page.setViewportSize({ width, height: 844 });
    assert(
      await page
        .getByRole("group", { name: "Date actions" })
        .evaluate(
          (el) => el.scrollWidth <= el.clientWidth && el.offsetHeight <= 44,
        ),
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Holiday");
  await page.getByRole("dialog", { name: "Mark holiday" }).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".lecture:visible").count(), 4);
  await click("Restore");
  await page.getByRole("dialog", { name: "Restore weekly routine" }).waitFor();
  await page.screenshot({
    path: "/tmp/rollOneOptions.png",
    animations: "disabled",
  });
  await click("Restore weekly routine");
  assert.equal(await page.locator(".lecture:visible").count(), 1);
  assert.equal(
    await page.getByRole("button", { name: "Restore", exact: true }).count(),
    0,
  );
  await page.getByText("Weekly routine", { exact: true }).click();
  await page.getByRole("radio", { name: "Saturday" }).click();
  assert.equal(await page.locator(".lecture:visible").count(), 1);
  await click("Today");
  for (let i = 0; i < 3; i++) await click("Next day");
  assert.equal(await page.locator(".notice:visible").count(), 0);
  for (const width of [320, 390, 560]) {
    await page.setViewportSize({ width, height: 844 });
    await page.mouse.move(0, 0);
    await page.screenshot({
      path: "/tmp/rollFuture" + width + ".png",
      animations: "disabled",
    });
    assert(
      await page
        .locator(".date:visible")
        .evaluate(
          (el) => el.scrollWidth <= el.clientWidth && el.offsetHeight < 75,
        ),
    );
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const skipClass = page.getByRole("button", {
    name: "Skip Data Structures (mark absent)",
  });
  assert.equal(await skipClass.innerText(), "Skip");
  await skipClass.click();
  const planned = page
    .locator(".lecture:visible")
    .filter({ hasText: "Data Structures" });
  await planned.getByRole("button", { name: "Absent", exact: true }).click();
  await skipClass.waitFor();
  await waitForToast();
  await click("Day options");
  await page.getByRole("button", { name: "Mark holiday" }).waitFor();
  await page.screenshot({
    path: "/tmp/rollDayMenu.png",
    animations: "disabled",
  });
  assert.equal(await page.getByText("Back to today").count(), 0);
  await click("Add break");
  await page.getByLabel("Break name").fill("Tea break");
  await page
    .getByRole("dialog", { name: "Add break" })
    .getByRole("button", { name: "Add break" })
    .click();
  await page
    .locator(".lecture:visible")
    .getByText(/Tea break/)
    .waitFor();
  assert(
    await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem("rollcall"));
      return (
        !d.week.flat().some((x) => x.breakLabel === "Tea break") &&
        d.dates["2026-12-21"].some((x) => x.breakLabel === "Tea break")
      );
    }),
  );
  await click("Day options");
  await click("Mark holiday");
  await page.getByRole("dialog", { name: "Mark holiday" }).waitFor();
  await page.keyboard.press("Escape");
  await click("Day options");
  await click("Add class");
  await page.getByLabel("Room or location").waitFor();
  await page.keyboard.press("Escape");
  await click("Today");
  await page.getByRole("button", { name: "Present all" }).waitFor();
  await click("Plan a day off");
  await page.locator(".choice").first().click();
  await click("Skip day");
  await page.evaluate(() => localStorage.removeItem("rollcall"));
  await page.goto("http://127.0.0.1:4176");
  await page.reload();
  await page.getByText("0 of 0 attended").waitFor();
  assert.equal(await page.getByText(/Demo · Set up/).count(), 0);
  await page.screenshot({ path: "/tmp/rollFirst.png", animations: "disabled" });
  await click("Photo to timetable with AI");
  await page.getByText("Copy AI prompt").waitFor();
  const photoDialog = page.getByRole("dialog", {
    name: "Photo to timetable with AI",
  });
  for (const width of [320, 390, 630, 640, 768, 1080]) {
    await page.setViewportSize({ width, height: 844 });
    const bounds = await photoDialog.boundingBox();
    assert(bounds.x >= 11 && bounds.x + bounds.width <= width - 11);
    assert(bounds.width >= Math.min(width - 48, 660));
    assert(
      await photoDialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    if (width === 1080)
      await page.screenshot({
        path: "/tmp/rollWideDialog.png",
        animations: "disabled",
      });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/tmp/rollAI.png", animations: "disabled" });
  await page
    .getByLabel("Paste the AI reply")
    .fill(
      JSON.stringify([
        { day: "Monday", subject: "History", start: "09:00", end: "10:00" },
      ]),
    );
  await click("Review timetable");
  await click("Use this timetable");
  await page.getByText("Every Monday").waitFor();
  await page.locator(".lecture:visible").getByText("History").waitFor();
  await page
    .locator("[data-sonner-toast]")
    .getByRole("button", { name: "Undo" })
    .click();
  await page
    .getByRole("button", { name: "Photo to timetable with AI" })
    .waitFor();
  await addTrigger.click();
  await chooseAction("Add subject");
  await page.locator("#Subject").waitFor();
  await page.keyboard.press("Escape");
  await click("Subjects");
  await click("Add subject");
  await page.locator("#Subject").fill("Math");
  await page.locator("#Attended").fill("8");
  await page.locator("#Held").fill("10");
  await click("Save subject");
  await click("Timetable");
  await addTrigger.click();
  await chooseAction("Add class");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add class" })
    .click();
  await page.keyboard.press("Escape");
  await click("Today");
  await click("Absent all");
  await page.reload();
  await page.getByText("72.7%").first().waitFor();
  await click("Settings");
  await page.route(
    "https://api.github.com/repos/theshubhamdeveloper/rollcall/releases/latest",
    (route) => route.fulfill({ status: 404, json: { message: "Not Found" } }),
  );
  await page.getByRole("button", { name: /Check for updates/ }).click();
  await page.getByText("No public release yet.").waitFor();
  const toggle = page.getByRole("switch", {
    name: "Keep each subject on target",
  });
  for (let i = 0; i < 2; i++) {
    await page.waitForTimeout(280);
    const track = await toggle.boundingBox(),
      knob = await toggle.locator("[data-slot=switch-thumb]").boundingBox();
    const left = knob.x - track.x,
      right = track.x + track.width - knob.x - knob.width;
    assert(Math.min(left, right) === 2 && knob.y - track.y === 2);
    const before = await toggle.getAttribute("aria-checked");
    await page
      .locator("label", { hasText: "Keep each subject on target" })
      .click();
    assert.notEqual(await toggle.getAttribute("aria-checked"), before);
  }
  await page.getByRole("combobox", { name: "Theme" }).click();
  await page.screenshot({
    path: "/tmp/rollSelect.png",
    animations: "disabled",
  });
  await page.getByRole("option", { name: "Nord" }).click();
  await page.keyboard.press("Escape");
  await page.waitForSelector("html[data-theme=Nord]");
  for (const theme of [
    "Carbon",
    "Catppuccin",
    "Mountain",
    "Nord",
    "Latte",
    "Paper",
    "Daylight",
  ]) {
    await page.getByRole("combobox", { name: "Theme" }).click();
    await page.getByRole("option", { name: theme }).click();
    await page.waitForSelector("html[data-theme=" + theme + "]");
    const matchesTheme = await page
      .locator("header strong img")
      .evaluate(async (image) => {
        await image.decode();
        const palette = getComputedStyle(document.documentElement);
        const svg = new DOMParser().parseFromString(
          decodeURIComponent(image.src.split(",")[1]),
          "image/svg+xml",
        );
        return (
          image.naturalWidth > 0 &&
          image.src === document.querySelector('link[rel="icon"]').href &&
          svg.querySelector("rect").getAttribute("fill") ===
            palette.getPropertyValue("--primary").trim() &&
          svg.querySelector("path").getAttribute("stroke") ===
            (palette.getPropertyValue("--on-primary").trim() || "#1b1614")
        );
      });
    assert(matchesTheme, theme);
    await click("Today");
    await page.screenshot({
      path: "/tmp/roll" + theme + ".png",
      animations: "disabled",
    });
    await click("Settings");
  }
  const download = page.waitForEvent("download");
  await click("Export backup");
  const path = await (await download).path();
  const dialog = page.waitForEvent("filechooser");
  await click("Restore backup");
  await (await dialog).setFiles(path);
  await click("Replace and restore");
  await click("Today");
  await page.getByText("72.7%").first().waitFor();
  await click("Timetable");
  await addTrigger.click();
  await chooseAction("Edit from photo with AI");
  await click("Replace entire week…");
  await page.getByText("Replacing the entire week").waitFor();
  await click("Back to editing");
  await click("Replace entire week…");
  const reply = page.getByLabel("Paste the AI reply");
  await reply.fill("[]");
  await click("Review timetable");
  await page.getByText(/Include between/).waitFor();
  await reply.fill(
    JSON.stringify([
      { day: "Monday", subject: "Math", start: "10:00", end: "10:40" },
      {
        day: "Tuesday",
        subject: "Robotics",
        location: "Lab 03",
        start: "11:00",
        end: "12:00",
      },
    ]),
  );
  await click("Review timetable");
  await page.screenshot({
    path: "/tmp/rollImport.png",
    animations: "disabled",
  });
  await click("Replace entire week");
  await page.getByText("Every Monday").waitFor();
  await page.reload();
  await page.getByRole("radio", { name: "Tuesday" }).click();
  await page.locator(".lecture:visible").getByText("Robotics").waitFor();
  await page
    .locator(".lecture:visible")
    .getByText(/Lab 03/)
    .waitFor();
  await addTrigger.click();
  await chooseAction("Edit from photo with AI");
  await page.getByText(/The prompt includes your weekly schedule/).waitFor();
  await page.screenshot({
    path: "/tmp/rollEditPhoto.png",
    animations: "disabled",
  });
  await reply.fill(
    JSON.stringify([
      {
        replaces: "Tuesday 11:00",
        day: "Tuesday",
        start: "12:00",
        end: "13:00",
        subject: "Robotics",
        location: "Room 204",
      },
    ]),
  );
  await click("Review timetable");
  await page.getByText(/Was Robotics/).waitFor();
  await page.screenshot({
    path: "/tmp/rollPhotoChanges.png",
    animations: "disabled",
  });
  await click("Save changes");
  await page
    .locator(".lecture:visible")
    .getByText(/Room 204/)
    .waitFor();
  await page.reload();
  await page.getByRole("radio", { name: "Monday" }).click();
  await page.locator(".lecture:visible").getByText("Math").waitFor();
  await page.getByRole("radio", { name: "Tuesday" }).click();
  await page
    .locator(".lecture:visible")
    .getByText(/Room 204/)
    .waitFor();
  await click("Today");
  await page.getByText("72.7%").first().waitFor();
  const widget = await browser.newPage({
    viewport: { width: 360, height: 800 },
  });
  await widget.addInitScript(() => {
    let pending = {};
    window.Rollcall = {
      pending: () => JSON.stringify(pending),
      schedule: (raw) => {
        window.schedule = JSON.parse(raw);
        const now = new Date();
        const day = new Date(+now - now.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 10);
        const slots =
          window.schedule.dates[day] ?? window.schedule.week[now.getDay()];
        window.timeline = slots.map((slot) => ({
          ...slot,
          key: day + slot.id,
        }));
      },
      acknowledge: (keys) => {
        for (const k of JSON.parse(keys)) delete pending[k];
      },
      present: () => {
        pending[window.timeline[0].key] = "P";
        window.dispatchEvent(new Event("focus"));
      },
    };
    if (sessionStorage.getItem("updateFixture")) {
      Object.assign(window.Rollcall, {
        updateState: () =>
          JSON.stringify({
            status: "idle",
            message: "",
            release: {
              tag: "v0.2.0",
              notes: "New room reminders",
              apk: "Rollcall-0.2.0-arm64.apk",
            },
          }),
        checkUpdate: () => {},
        installUpdate: (tag) => {
          window.installTag = tag;
        },
      });
    }
  });
  await seed(widget);
  await widget.goto("http://127.0.0.1:4176");
  await widget.waitForFunction(() => window.timeline?.length > 0);
  assert.equal(await widget.evaluate(() => window.schedule.week.length), 7);
  await widget.getByRole("button", { name: "Reminders" }).click();
  assert.equal(await widget.getByText(/once a week to refresh/).count(), 0);
  await widget
    .getByRole("dialog")
    .locator("label", { hasText: "Sticky class notification" })
    .click();
  const liveUpdates = widget.getByRole("switch", {
    name: "Live Updates",
    exact: true,
  });
  assert.equal(await liveUpdates.getAttribute("aria-checked"), "false");
  await liveUpdates.click();
  await widget
    .getByRole("combobox", { name: "When to show the notification" })
    .click();
  await widget.getByRole("option", { name: "15 min before class" }).click();
  await widget
    .getByRole("switch", { name: "Mark attendance from widget" })
    .click();
  await widget.waitForFunction(
    () =>
      window.schedule.lead === 15 &&
      window.schedule.next &&
      window.schedule.liveUpdates &&
      !window.schedule.widgetButtons &&
      window.schedule.colors.primary === "#ff975e" &&
      window.schedule.colors.bg === "#121213",
  );
  await widget.screenshot({
    path: "/tmp/rollReminders.png",
    animations: "disabled",
  });
  await widget.keyboard.press("Escape");
  await widget.evaluate(() => window.Rollcall.present());
  await widget.waitForFunction(
    () => window.Rollcall.pending() === "{}" && window.timeline[0].mark === "P",
  );
  await widget.reload();
  await widget.getByText("80 of 97 attended").waitFor();
  await widget.getByRole("tab", { name: "Settings" }).click();
  assert.equal(await liveUpdates.getAttribute("aria-checked"), "true");
  await liveUpdates.click();
  await widget.waitForFunction(
    () => !window.schedule.liveUpdates && window.schedule.next,
  );
  for (const [theme, bg] of [
    ["Paper", "#faf9f6"],
    ["Nord", "#222936"],
  ]) {
    await widget.getByRole("combobox", { name: "Theme" }).click();
    await widget.getByRole("option", { name: theme, exact: true }).click();
    await widget.waitForFunction(
      (expected) => window.schedule.colors.bg === expected,
      bg,
      { timeout: 5000 },
    );
  }
  await widget.evaluate(() => sessionStorage.setItem("updateFixture", "yes"));
  await widget.reload();
  await widget
    .getByRole("button", { name: "Rollcall v0.2.0 available" })
    .click();
  await widget.getByText("New room reminders").waitFor();
  assert.equal(await widget.evaluate(() => window.installTag), undefined);
  await widget.getByRole("button", { name: "Download and install" }).click();
  await widget.waitForFunction(() => window.installTag === "v0.2.0");
  await widget.keyboard.press("Escape");
  await widget.getByRole("button", { name: "Later", exact: true }).click();
  await widget.reload();
  await widget.getByRole("tab", { name: "Today" }).click();
  await widget.getByText("80 of 97 attended").waitFor();
  assert.equal(await widget.getByText("Rollcall v0.2.0 available").count(), 0);
  await widget.getByRole("tab", { name: "Settings" }).click();
  await widget.getByRole("button", { name: /Check for updates/ }).click();
  await widget.getByText("New room reminders").waitFor();
  const history = await browser.newPage({
    viewport: { width: 360, height: 800 },
  });
  history.setDefaultTimeout(5000);
  await seed(history);
  await history.goto("http://127.0.0.1:4176");
  const past = async () => {
    await history.getByRole("tab", { name: "Timetable" }).click();
    await history.getByRole("tab", { name: "One date only" }).click();
    await history.getByLabel("Previous date").click();
  };
  const back = () =>
    history.getByRole("button", { name: "Previous day" }).click();
  await back();
  const homeMark = (name) =>
    history.getByRole("radio", { name: new RegExp("^" + name + " ") }).first();
  await homeMark("Present").click();
  await history.getByText("80 of 97 attended").waitFor();
  await homeMark("Absent").click();
  await history.getByText("79 of 97 attended").waitFor();
  await history.setViewportSize({ width: 360, height: 1370 });
  await history.screenshot({
    path: "/tmp/rollPastHome.png",
    animations: "disabled",
    fullPage: true,
  });
  await history.getByRole("button", { name: "Next day" }).click();
  await history.setViewportSize({ width: 360, height: 800 });
  await history.reload();
  await back();
  assert.equal(await homeMark("Absent").getAttribute("aria-checked"), "true");
  await homeMark("Absent").click();
  await history.getByText("79 of 96 attended").waitFor();
  await history.getByRole("tab", { name: "Today" }).click();
  await past();
  const attendance = (name) =>
    history.getByRole("radio", { name: new RegExp("^" + name + " ") }).first();
  await attendance("Present").click();
  await history.getByRole("tab", { name: "Today" }).click();
  await history.getByText("80 of 97 attended").waitFor();
  await past();
  await attendance("Absent").click();
  await history.setViewportSize({ width: 360, height: 1370 });
  await history.screenshot({
    path: "/tmp/rollHistory.png",
    animations: "disabled",
  });
  await history.reload();
  await past();
  assert.equal(await attendance("Absent").getAttribute("aria-checked"), "true");
  await history.getByRole("tab", { name: "Today" }).click();
  await history.getByText("79 of 97 attended").waitFor();
  await past();
  await attendance("Absent").click();
  await history.getByRole("tab", { name: "Today" }).click();
  await history.getByText("79 of 96 attended").waitFor();
  await history.getByRole("tab", { name: "Settings" }).click();
  await history.getByRole("button", { name: "Reset Rollcall" }).click();
  await history.getByRole("button", { name: "I understand, continue" }).click();
  const phrase = history.getByLabel("Confirmation phrase");
  const reset = history.getByRole("button", {
    name: "Permanently delete all data",
  });
  await phrase.fill("delete rollcall");
  assert(await reset.isDisabled());
  await history.getByRole("button", { name: "Cancel", exact: true }).click();
  await history.getByRole("button", { name: "Reset Rollcall" }).click();
  await history.getByRole("button", { name: "I understand, continue" }).click();
  assert.equal(await phrase.inputValue(), "");
  await phrase.fill("DELETE ROLLCALL");
  await reset.click();
  await history.getByText("0 of 0 attended").waitFor();
  await history.reload();
  await history.getByText("0 of 0 attended").waitFor();
  await back();
  await history
    .getByRole("tabpanel", { name: "Today" })
    .getByText(/Before setup/)
    .waitFor();
  await history
    .getByRole("button", { name: "Add subject", exact: true })
    .first()
    .click();
  await history.locator("#Subject").fill("History");
  await history.getByRole("button", { name: "Save subject" }).click();
  await history.getByRole("button", { name: "Add class" }).click();
  await history.getByLabel("Room or location").fill("Seminar Hall 2");
  await history
    .getByRole("dialog")
    .getByRole("button", { name: "Add class" })
    .click();
  await homeMark("Present").click();
  await history.getByText("1 of 1 attended").waitFor();
  await history
    .locator(".lecture:visible")
    .getByText(/Seminar Hall 2/)
    .waitFor();
  assert.deepEqual(errors, []);
  console.log("Dashboard tests passed");
} finally {
  await browser.close();
  await server.close();
}
