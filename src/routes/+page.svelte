<script lang="ts">
  import "../app.css";
  import { version } from "../../package.json";
  import logoSvg from "../../static/logo.svg?raw";
  import LectureTitle from "$lib/LectureTitle.svelte";
  import ImportWeek from "$lib/ImportWeek.svelte";
  import { minutes, finish, preservePast, applyWeek } from "$lib/timetable";
  import * as ToggleGroup from "$lib/components/ui/toggle-group";
  import { Separator } from "$lib/components/ui/separator";
  import { Badge } from "$lib/components/ui/badge";
  import { Slider } from "$lib/components/ui/slider";
  import * as Field from "$lib/components/ui/field";
  import * as Empty from "$lib/components/ui/empty";
  import Choice from "$lib/Choice.svelte";
  import DayPicker from "$lib/DayPicker.svelte";
  import TimePicker from "$lib/TimePicker.svelte";
  import { Select as SelectPrimitive } from "bits-ui";
  import * as Popover from "$lib/components/ui/popover";
  import * as Select from "$lib/components/ui/select";
  import * as Tabs from "$lib/components/ui/tabs";
  import { Toaster } from "$lib/components/ui/sonner";
  import { toast } from "svelte-sonner";
  import { onMount } from "svelte";
  import { Button } from "$lib/components/ui/button";
  import SwitchField from "$lib/SwitchField.svelte";
  import { Input } from "$lib/components/ui/input";
  import { Progress } from "$lib/components/ui/progress";
  import * as Dialog from "$lib/components/ui/dialog";
  import {
    Settings,
    Home,
    CalendarDays,
    Pencil,
    Plus,
    ChevronLeft,
    ChevronRight,
    UserRoundCheck,
    UserRoundMinus,
    ArrowUpRight,
    Sparkles,
    Coffee,
    Target,
    BookOpen,
    Bell,
    Trash2,
    CalendarMinus,
    Ellipsis,
    Copy,
    Clock3,
    Undo2,
  } from "@lucide/svelte";
  import {
    initial,
    clockLabel,
    stats,
    days,
    slots,
    isClass,
    key,
    date,
    shift,
    mark,
    plan,
    dayBudget,
    removeSubject,
    type Slot,
    type Mark,
    type Data,
  } from "$lib/model";
  import UpdateNotice from "$lib/UpdateNotice.svelte";
  let updates = $state<UpdateNotice>();
  import { load, save, backup, restore } from "$lib/storage";
  import { schedule, syncAndroid, clearWidgetMarks } from "$lib/reminders";
  let incoming = $state<Data | null>(null);
  let now = $state(new Date()),
    today = $derived(key(now)),
    selected = $state(key()),
    d = $state(initial(key())),
    ready = $state(false),
    error = $state(""),
    msg = $state(""),
    modal = $state(""),
    opened = $state(false);
  let all = $derived(stats(d, today)),
    list = $derived(slots(d, selected)),
    pending = $derived(
      list.filter((x) => isClass(x) && !d.marks[selected + x.id]),
    ),
    options = $derived(plan(d, today)),
    weekOff = $derived(dayBudget(d, today));

  const colors = Array.from(
    { length: 5 },
    (_, i) => "var(--subject-" + i + ")",
  );
  const fmt = (k: string) =>
    date(k).toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  const time = (k: string, t: string) => new Date(k + "T" + t).getTime();
  const remaining = (k: string, t: string) =>
    Math.ceil((time(k, t) - now.getTime()) / 60000);
  const pct = (n: number) => Number(n.toFixed(1)) + "%";
  let timeline = $derived(
    Array.from({ length: 8 }, (_, i) => shift(today, i)).flatMap((k) =>
      slots(d, k)
        .filter((x) => remaining(k, x.end) > 0 && d.marks[k + x.id] !== "C")
        .map((x) => ({ k, x })),
    ),
  );
  let next = $derived(
    timeline.find((item) => remaining(item.k, item.x.start) > 0),
  );
  let missed = $derived.by(() => {
    let a: { k: string; x: Slot }[] = [];
    for (let k = today; k >= d.since; k = shift(k, -1))
      for (const x of slots(d, k))
        if (isClass(x) && !d.marks[k + x.id] && remaining(k, x.end) <= 0)
          a.push({ k, x });
    return a;
  });
  const pages = [
    { label: "Today", icon: Home },
    { label: "Timetable", icon: CalendarDays },
    { label: "Subjects", icon: BookOpen },
    { label: "Settings", icon: Settings },
  ];
  let page = $state("Today"),
    editingId = $state("");
  function navigate(label: string) {
    if (page !== label) toast.dismiss("undo");
    page = label;
    opened = false;
    msg = "";
    editingId = "";
    if (location.hash !== "#" + label) location.hash = label;
    window.scrollTo(0, 0);
  }
  function route() {
    const label = location.hash.slice(1);
    if (label !== page) {
      toast.dismiss("undo");
      page = pages.some((x) => x.label === label) ? label : "Today";
      opened = false;
      msg = "";
      editingId = "";
      window.scrollTo(0, 0);
    }
  }
  function collectMarks() {
    if (ready)
      syncAndroid(d, today, save).catch(
        () => (error = "Reopen Rollcall to sync attendance from your widget."),
      );
  }
  onMount(() => {
    route();
    window.addEventListener("hashchange", route);
    load()
      .then((v) => {
        d = v;
        ready = true;
        collectMarks();
      })
      .catch(
        () =>
          (error =
            "Rollcall couldn’t load your records. Try reopening the app."),
      );
    const tick = () => {
      const follow = selected === today;
      now = new Date();
      if (follow) selected = key(now);
      collectMarks();
    };
    const interval = setInterval(tick, 15000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(interval);
      window.removeEventListener("hashchange", route);
      window.removeEventListener("focus", tick);
    };
  });
  let logo = $state("/logo.svg");
  $effect(() => {
    document.documentElement.dataset.theme = d.theme;
    // SVG images and favicons don't inherit the page's CSS variables.
    const theme = getComputedStyle(document.documentElement);
    const svg = logoSvg
      .replace(
        /fill="#[a-f0-9]{6}"/i,
        `fill="${theme.getPropertyValue("--primary").trim()}"`,
      )
      .replace(
        /stroke="#[a-f0-9]{6}"/i,
        `stroke="${theme.getPropertyValue("--on-primary").trim() || "#1b1614"}"`,
      );
    logo = "data:image/svg+xml," + encodeURIComponent(svg);
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (icon) icon.href = logo;
  });
  $effect(() => {
    if (ready) {
      const raw = JSON.stringify(d);
      save(raw).catch(() => (error = "Rollcall couldn’t save your changes."));
      schedule(JSON.parse(raw), today).catch(
        () => (error = "Check Android notification permissions."),
      );
    }
  });
  const resetPhrase = "DELETE ROLLCALL";
  let confirmation = $state(""),
    resetting = $state(false);
  async function resetPlanner() {
    if (
      resetting ||
      confirmation !== resetPhrase ||
      modal !== "Delete all data" ||
      !ready
    )
      return;
    resetting = true;
    const fresh = initial(today);
    try {
      await save(JSON.stringify(fresh));
      d = fresh;
      clearWidgetMarks();
      incoming = null;
      confirmation = name = editingId = venue = "";
      p = n = course = 0;
      index = -1;
      preferred = 60;
      copy = 1;
      once = false;
      selected = today;
      error = "";
      navigate("Today");
      toast.dismiss();
      toast.success("Rollcall reset");
    } catch {
      msg = "The reset didn’t finish. Try again.";
    } finally {
      resetting = false;
    }
  }
  let dayMenu = $state(false);
  function addOnDate() {
    once = true;
    if (!d.subjects.length) edit();
    else classForm();
  }
  function show(title: string) {
    if (title === "Reset Rollcall") confirmation = "";
    toast.dismiss();
    msg = "";
    modal = title;
    opened = true;
  }
  function snapshot(message: string) {
    const previous = $state.snapshot(d);
    toast.success(message, {
      id: "undo",
      duration: 4200,
      action: {
        label: "Undo",
        onClick: () => {
          d = previous;
          opened = false;
          course = 0;
        },
      },
    });
  }
  function record(k: string, items: Slot[], m: Mark | null) {
    if (!items.length) return;
    const subject =
      items.length === 1
        ? d.subjects[items[0].subject].name
        : items.length + " classes";
    const action =
      m === "P"
        ? "Present"
        : m === "A"
          ? "Absent"
          : m === "C"
            ? "Cancelled"
            : "Mark cleared";
    snapshot(action + " · " + subject);
    mark(d, k, items, m);
  }
  function catchUp(m: Mark) {
    snapshot("Attendance updated · " + missed.length + " classes");
    for (const { k, x } of [...missed]) mark(d, k, [x], m);
    opened = false;
  }
  let index = $state(-1),
    name = $state(""),
    p = $state(0),
    n = $state(0);
  function edit(i = -1) {
    index = i;
    ({ name, p, n } = d.subjects[i] ?? { name: "", p: 0, n: 0 });
    show(i < 0 ? "Add subject" : "Edit subject");
  }
  function subject() {
    if (
      !name.trim() ||
      p > n ||
      d.subjects.some(
        (s, i) =>
          i !== index && s.name.toLowerCase() === name.trim().toLowerCase(),
      )
    ) {
      msg =
        "Use a different name for each subject. Classes attended can’t exceed classes held.";
      return;
    }
    snapshot(index < 0 ? "Subject added" : "Subject updated");
    d.subjects[index < 0 ? d.subjects.length : index] = {
      name: name.trim(),
      p,
      n,
    };
    opened = false;
  }
  let day = $state(0),
    once = $state(false),
    from = $state("09:00"),
    end = $state("10:00"),
    venue = $state(""),
    course = $state(0),
    copy = $state(1);
  function timetable(single = false) {
    from = "09:00";
    end = "10:00";
    once = single;
    day = date(selected).getDay();
    navigate("Timetable");
  }
  let addAction = $state("");
  function handleAddMenu(open: boolean) {
    if (open || !addAction) return;
    const action = addAction;
    addAction = "";
    if (action === "photo") show(aiTitle);
    else if (action === "break") classForm(undefined, true);
    else if (d.subjects.length) classForm();
    else edit();
  }
  const emptyWeek = $derived(d.week.every((day) => !day.length));
  const createTitle = "Photo to timetable with AI";
  const editTitle = "Edit from photo with AI";
  const aiTitle = $derived(emptyWeek ? createTitle : editTitle);
  let editing = $derived(once ? slots(d, selected) : d.week[day]);
  function replace(items: Slot[], message: string) {
    snapshot(message);
    msg = "";
    if (once) {
      for (const x of editing)
        if (!items.some((item) => item.id === x.id))
          delete d.marks[selected + x.id];
      d.dates[selected] = items;
    } else {
      preservePast(d, today);
      d.week[day] = items;
    }
  }
  const durationLabel = (x: Slot) => minutes(x.end) - minutes(x.start) + " min";
  let preferred = $state(60);
  const durations = [40, 45, 50, 60];
  const duration = $derived(minutes(end) - minutes(from));
  function changeStart(value: string) {
    const length = duration;
    from = value;
    if (length > 0) end = finish(from, length) ?? "23:59";
  }
  let recess = $state(false),
    breakLabel = $state("");
  function classForm(x?: Slot, asBreak = false) {
    recess = x ? !isClass(x) : asBreak;
    breakLabel = x?.breakLabel ?? "";
    editingId = x?.id ?? "";
    if (x && isClass(x)) course = x.subject;
    venue = x?.location ?? "";
    from = x?.start ?? editing.at(-1)?.end ?? "09:00";
    end = x?.end ?? finish(from, recess ? 15 : preferred) ?? "23:59";
    show(
      recess
        ? x
          ? "Edit break"
          : "Add break"
        : x
          ? "Edit class"
          : "Add class",
    );
  }
  function add() {
    const others = editing.filter((x) => x.id !== editingId);
    if (from >= end || others.some((x) => from < x.end && end > x.start)) {
      msg =
        "Check that this period ends after it starts and doesn’t overlap another one.";
      return;
    }
    replace(
      [
        ...others,
        {
          ...(recess
            ? { subject: -1, breakLabel: breakLabel.trim() || "Break" }
            : { subject: course }),
          ...(venue.trim() ? { location: venue.trim() } : {}),
          id: editingId || crypto.getRandomValues(new Uint32Array(4)).join("-"),
          start: from,
          end,
        },
      ].sort((a, b) => a.start.localeCompare(b.start)),
      (recess ? "Break" : "Class") + (editingId ? " updated" : " added"),
    );
    opened = false;
    editingId = "";
    if (!recess) preferred = duration;
  }
</script>

<Tabs.Root
  class="app-shell"
  value={page}
  onValueChange={(v) => {
    if (v === "Timetable") timetable();
    else {
      if (v === "Today") selected = today;
      navigate(v);
    }
  }}
>
  <header>
    <div class="wrap row">
      <strong><img src={logo} alt="" width="33" />Rollcall</strong>
      <div class="grow"></div>
      <nav>
        <Tabs.List aria-label="Main">
          {#each pages as item}
            {@const Icon = item.icon}
            <Tabs.Trigger
              value={item.label}
              onclick={() => {
                if (item.label === "Today") selected = today;
              }}
            >
              <Icon />{item.label}
            </Tabs.Trigger>
          {/each}
        </Tabs.List>
      </nav>
      <Button
        variant="ghost"
        aria-label="Reminders"
        onclick={() => show("Reminders")}
      >
        <Bell />
      </Button>
    </div>
  </header>
  <main class="wrap">
    {#if error}<p role="alert">{error}</p>{/if}
    {#if ready}
      <UpdateNotice bind:this={updates} />
      <Tabs.Content value="Today">
        <h1 class="sr-only">Today</h1>
        <section class="hero">
          <div class="attendance">
            <div class="row">
              <span class="grow">Overall attendance</span>
              <Button
                variant="ghost"
                size="sm"
                onclick={() => navigate("Settings")}
              >
                <Target data-icon="inline-start" />Target {d.target}%
              </Button>
            </div>
            <div class="row">
              <b>{all.n ? pct(all.pct) : "—"}</b>
              <p>{all.p} of {all.n} attended</p>
            </div>
            <div class="meter">
              <Progress aria-label="Overall attendance" value={all.pct} /><span
                style:left={d.target + "%"}
              ></span>
            </div>
          </div>
          <div class="summary row">
            <div class="grow">
              <h2>
                {#if !all.n}Start tracking{:else if all.need}Attend <em>
                    {all.need}
                  </em> in a row{:else if all.skip}You can miss <em>
                    {all.skip}
                    {all.skip === 1 ? "class" : "classes"}
                  </em>{:else}No skips left{/if}
              </h2>
              <p>
                {#if !all.n}Enter your attendance so far.
                {:else if all.need}to get back to {d.target}%.
                {:else if weekOff.scheduled}
                  <em>
                    {weekOff.dates.length}
                    {weekOff.booked ? "more " : ""}full {weekOff.dates
                      .length === 1
                      ? "day"
                      : "days"}
                  </em> in the next 7 days
                {:else if weekOff.booked}You’ve planned to miss every class this
                  week
                {:else}No classes in the next 7 days
                {/if}
              </p>
            </div>
            <Button
              onclick={() =>
                all.n
                  ? show("Plan a day off")
                  : d.subjects.length
                    ? navigate("Subjects")
                    : edit()}
            >
              {all.n
                ? "Plan a day off"
                : d.subjects.length
                  ? "Set totals"
                  : "Add subject"}<ArrowUpRight data-icon="inline-end" />
            </Button>
          </div>
        </section>
        <Separator />
        {#if selected === today && missed.length}<Button
            variant="ghost"
            class="notice w-full"
            onclick={() => show("Mark attendance")}
          >
            <Clock3 data-icon="inline-start" />{missed.length}
            {missed.length === 1 ? "class" : "classes"} to mark
            <span class="grow"></span>Review <ChevronRight
              data-icon="inline-end"
            />
          </Button>{/if}
        <div class="daily home-grid">
          <section>
            <div class="row date">
              <Button
                variant="ghost"
                size="icon-lg"
                aria-label="Previous day"
                disabled={selected <= "2000-01-01"}
                onclick={() => (selected = shift(selected, -1))}
              >
                <ChevronLeft />
              </Button>
              <DayPicker bind:selected min="2000-01-01" compact />
              <Button
                variant="ghost"
                size="icon-lg"
                aria-label="Next day"
                onclick={() => (selected = shift(selected, 1))}
              >
                <ChevronRight />
              </Button>
              <span class="grow"></span>
              {#if selected > today && pending.length}
                <Button
                  variant="secondary"
                  size="sm"
                  onclick={() => record(selected, pending, "A")}
                >
                  Skip day
                </Button>
              {/if}
              {@render dayOptions()}
            </div>
            {#if selected < d.since}
              <small class="before-start">
                Before setup · Skip any classes you’ve already counted.
              </small>
            {/if}
            {#if list.length}
              {#if selected <= today && pending.length}
                <div class="actions row">
                  <Button
                    variant="secondary"
                    onclick={() => record(selected, pending, "P")}
                  >
                    <UserRoundCheck data-icon="inline-start" />Present all
                  </Button>
                  <Button
                    variant="secondary"
                    onclick={() => record(selected, pending, "A")}
                  >
                    <UserRoundMinus data-icon="inline-start" />Absent all
                  </Button>
                </div>
              {/if}
              {#each list as x}
                {@const m = d.marks[selected + x.id]}
                {@const live =
                  remaining(selected, x.start) <= 0 &&
                  remaining(selected, x.end) > 0 &&
                  m !== "C"}
                <div class="lecture row">
                  <LectureTitle
                    slot={x}
                    name={x.breakLabel ?? d.subjects[x.subject].name}
                    color={isClass(x) ? colors[x.subject % 5] : "var(--sub)"}
                    onclick={() => timetable(true)}
                    status={live
                      ? "Now · " + remaining(selected, x.end) + " min left"
                      : m === "C"
                        ? "Cancelled"
                        : next?.k === selected && next.x.id === x.id
                          ? "Up next"
                          : ""}
                  />
                  {#if !isClass(x)}<Badge variant="secondary">
                      {durationLabel(x)}
                    </Badge>{:else if selected < today && m !== "C"}
                    {@render quickMark(x)}
                  {:else if m}<Button
                      variant="secondary"
                      class={m === "P" ? "yes" : m === "A" ? "no" : ""}
                      onclick={() => record(selected, [x], null)}
                    >
                      {m === "P" ? "Present" : m === "A" ? "Absent" : "Restore"}
                      <Undo2 data-icon="inline-start" />
                    </Button>
                  {:else}
                    {#if selected <= today}<Button
                        variant="secondary"
                        class="yes"
                        aria-label={"Present " + d.subjects[x.subject].name}
                        onclick={() => record(selected, [x], "P")}
                      >
                        <UserRoundCheck data-icon="inline-start" />
                      </Button>{/if}
                    <Button
                      variant={selected > today ? "ghost" : "secondary"}
                      class={selected > today ? "future-mark" : "no"}
                      aria-label={selected > today
                        ? "Skip " +
                          d.subjects[x.subject].name +
                          " (mark absent)"
                        : "Absent " + d.subjects[x.subject].name}
                      onclick={() => record(selected, [x], "A")}
                    >
                      {#if selected > today}Skip{:else}<UserRoundMinus />{/if}
                    </Button>
                  {/if}
                </div>
              {/each}
            {:else if selected === today && emptyWeek && !d.dates[selected]}{@render aiSetup()}
            {:else}<Empty.Root>
                <Empty.Description>
                  {d.dates[selected]
                    ? "Holiday · No classes"
                    : "No classes scheduled"}
                </Empty.Description>
              </Empty.Root>{#if selected !== today}
                <Button variant="outline" onclick={addOnDate}>
                  <Plus data-icon="inline-start" />{d.subjects.length
                    ? "Add class"
                    : "Add subject"}
                </Button>
              {:else}<Button
                  variant="outline"
                  onclick={() => (d.subjects.length ? timetable() : edit())}
                >
                  {d.subjects.length ? "Edit timetable" : "Add subject"}
                </Button>{/if}{/if}
            {#if selected === today && next && next.k !== today}<Button
                variant="ghost"
                class="notice w-full"
                onclick={() => (selected = next.k)}
              >
                Next · {fmt(next.k)} · {clockLabel(next.x.start)}
                {next.x.breakLabel ??
                  d.subjects[next.x.subject].name}{#if next.x.location}
                  · {next.x.location}{/if}
              </Button>{/if}
          </section>
          {#if d.subjects.length}
            <section class="home-subjects">
              <div class="row">
                <h3 class="grow">By subject</h3>
                <Button
                  variant="ghost"
                  size="sm"
                  onclick={() => navigate("Subjects")}
                >
                  Manage <ChevronRight data-icon="inline-end" />
                </Button>
              </div>
              {#each d.subjects as subject, i}
                {@const a = stats(d, today, i)}
                <Button
                  variant="ghost"
                  class="subject-snapshot"
                  onclick={() => edit(i)}
                >
                  <span class="stripe" style:background={colors[i % 5]}></span>
                  <span class="grow">
                    {subject.name}<small>{a.p}/{a.n} attended</small>
                  </span>
                  <span class="text-right">
                    {a.n ? pct(a.pct) : "—"}<small class:accent={a.skip === 0}>
                      {a.need
                        ? "Attend next " + a.need
                        : a.skip
                          ? "Can miss " + a.skip
                          : "No skips"}
                    </small>
                  </span>
                </Button>
              {/each}
            </section>
          {/if}
        </div>
      </Tabs.Content><Tabs.Content value="Subjects">
        <div class="editor">
          <div class="row heading">
            <div class="grow">
              <h1>Subjects</h1>
              <p>Starting totals up to {fmt(shift(d.since, -1))}</p>
            </div>
            <Button onclick={() => edit()}>
              <Plus data-icon="inline-start" />Add subject
            </Button>
          </div>
          {#each d.subjects as s, i}
            {@const a = stats(d, today, i)}
            {#if i}<Separator />{/if}
            <Button
              variant="ghost"
              class="subject"
              onclick={() => edit(i)}
              style={"--bar:" + colors[i % 5]}
            >
              <div class="row">
                {s.name}<span class="grow"></span><b>
                  {a.n ? pct(a.pct) : "—"}
                </b><Pencil size={15} />
              </div>
              <Progress aria-label={s.name} value={a.pct} />
              <small class="row">
                {a.p}/{a.n} attended<span class="grow"></span><span
                  class:accent={a.need || !a.skip}
                >
                  {a.need
                    ? "Attend next " + a.need
                    : a.skip
                      ? "Can miss " + a.skip
                      : "No skips"}
                </span>
              </small>
            </Button>
          {:else}{@render aiSetup()}{/each}

          {#if d.subjects.length}<Button
              variant="outline"
              onclick={() => timetable()}
            >
              Set up weekly timetable <ChevronRight data-icon="inline-end" />
            </Button>{/if}
        </div>
      </Tabs.Content><Tabs.Content value="Settings">
        <div class="editor preferences">
          <h1>Settings</h1>
          <h3>Attendance & appearance</h3>
          <Field.Field>
            <Field.Label id="target-label">
              Attendance target · {d.target}%
            </Field.Label>
            <Slider
              type="single"
              min={50}
              max={99}
              step={1}
              bind:value={d.target}
              aria-labelledby="target-label"
            />
          </Field.Field>
          <SwitchField
            label="Keep each subject on target"
            bind:checked={d.strict}
          />
          <Field.Field>
            <Choice
              showLabel
              label="Theme"
              bind:value={d.theme}
              items={[
                "Carbon",
                "Catppuccin",
                "Mountain",
                "Nord",
                "Latte",
                "Paper",
                "Daylight",
              ].map((value) => ({ label: value, value }))}
            />
          </Field.Field>
          <h3>Notifications & widget</h3>
          {@render preferences()}
          <h3>Backup & updates</h3>
          <p>
            Save a backup in Documents before you uninstall Rollcall or clear
            its storage.
          </p>
          <div class="row">
            <Button
              variant="secondary"
              onclick={async () => {
                try {
                  msg = (await backup(d)) ? "Backup exported." : "";
                } catch {
                  msg =
                    "Rollcall couldn’t save the backup. Try another folder.";
                }
              }}
            >
              Export backup
            </Button>
            <Button
              variant="secondary"
              onclick={async () => {
                try {
                  incoming = await restore();
                  if (incoming) show("Restore backup");
                } catch {
                  msg =
                    "Rollcall couldn’t read this file. Choose a JSON backup you exported from Rollcall.";
                }
              }}
            >
              Restore backup
            </Button>
          </div>
          <Button
            variant="secondary"
            onclick={async () => {
              msg = "Checking GitHub…";
              msg = (await updates?.check()) ?? "";
            }}
          >
            Check for updates · v{version}
          </Button>

          {#if msg}<p role="status">{msg}</p>{/if}
          <h3>Start over</h3>
          <p>
            Clear your subjects, timetable, attendance and settings on this
            device.
          </p>
          <Button variant="destructive" onclick={() => show("Reset Rollcall")}>
            <Trash2 data-icon="inline-start" />Reset Rollcall
          </Button>
        </div>
      </Tabs.Content><Tabs.Content value="Timetable">
        <div class="editor">
          <div class="row heading">
            <h1 class="grow">Timetable</h1>
            <Select.Root
              type="single"
              bind:value={addAction}
              onOpenChangeComplete={handleAddMenu}
            >
              <SelectPrimitive.Trigger aria-label="Add to timetable">
                {#snippet child({ props })}
                  <Button {...props}>
                    <Plus data-icon="inline-start" />Add
                  </Button>
                {/snippet}
              </SelectPrimitive.Trigger>
              <Select.Content align="end">
                <Select.Group>
                  <Select.Item
                    value="class"
                    label={d.subjects.length ? "Add class" : "Add subject"}
                  >
                    <BookOpen />{d.subjects.length
                      ? "Add class"
                      : "Add subject"}
                  </Select.Item>
                  <Select.Item value="break" label="Add break">
                    <Coffee />Add break
                  </Select.Item>
                  <Select.Separator />
                  <Select.Item value="photo" label={aiTitle}>
                    <Sparkles />{aiTitle}
                  </Select.Item>
                </Select.Group>
              </Select.Content>
            </Select.Root>
          </div>
          <Tabs.Root
            class="schedule-tabs"
            value={once ? "date" : "week"}
            onValueChange={(v) => {
              if (v) {
                once = v === "date";
                msg = "";
              }
            }}
          >
            <Tabs.List aria-label="Schedule type">
              <Tabs.Trigger value="week">Weekly routine</Tabs.Trigger>
              <Tabs.Trigger value="date">One date only</Tabs.Trigger>
            </Tabs.List>
            <Tabs.Content value="date">
              <div class="date-controls">
                <Button
                  variant="ghost"
                  size="icon-lg"
                  aria-label="Previous date"
                  disabled={selected <= "2000-01-01"}
                  onclick={() => (selected = shift(selected, -1))}
                >
                  <ChevronLeft />
                </Button>
                <DayPicker bind:selected min="2000-01-01" />
                <Button
                  variant="ghost"
                  size="icon-lg"
                  aria-label="Next date"
                  onclick={() => (selected = shift(selected, 1))}
                >
                  <ChevronRight />
                </Button>
              </div>
              <div class="date-actions" role="group" aria-label="Date actions">
                <Button
                  variant="secondary"
                  size="sm"
                  onclick={() => show("Copy schedule")}
                >
                  <Copy data-icon="inline-start" />Copy day
                </Button>
                {#if list.length}
                  <Button
                    variant="secondary"
                    size="sm"
                    onclick={() => show("Mark holiday")}
                  >
                    <CalendarMinus data-icon="inline-start" />Holiday
                  </Button>
                {/if}
                {#if d.dates[selected]}
                  <Button
                    variant="secondary"
                    size="sm"
                    onclick={() => show("Restore weekly routine")}
                  >
                    <Undo2 data-icon="inline-start" />Restore
                  </Button>
                {/if}
              </div>
              {#if selected < d.since}
                <small>
                  Before setup · Skip any classes you’ve already counted.
                </small>
              {/if}
            </Tabs.Content><Tabs.Content value="week">
              <ToggleGroup.Root
                type="single"
                spacing={1}
                class="weekdays"
                aria-label="Weekday"
                value={String(day)}
                onValueChange={(v) => {
                  if (v) day = Number(v);
                }}
              >
                {#each [1, 2, 3, 4, 5, 6, 0] as i}
                  <ToggleGroup.Item value={String(i)} aria-label={days[i]}>
                    {days[i].slice(0, 3)}<small>
                      {d.week[i].filter(isClass).length}
                    </small>
                  </ToggleGroup.Item>
                {/each}
              </ToggleGroup.Root>
              <div class="row">
                <h3>Every {days[day]}</h3>
                <Badge variant="secondary">
                  {editing.filter(isClass).length}
                  {editing.filter(isClass).length === 1 ? "class" : "classes"}
                </Badge>
              </div>
            </Tabs.Content>
          </Tabs.Root>
          <div>
            {#each editing as x}
              {@const status = d.marks[selected + x.id]}
              <div class="row lecture">
                <LectureTitle
                  slot={x}
                  name={x.breakLabel ?? d.subjects[x.subject].name}
                  color={isClass(x) ? colors[x.subject % 5] : "var(--sub)"}
                  onclick={() => classForm(x)}
                  status={once && status === "C" ? "Cancelled" : ""}
                />
                {#if once && isClass(x) && selected <= today && status !== "C"}
                  {@render quickMark(x)}
                {:else}
                  <Button
                    variant="ghost"
                    aria-label={isClass(x) ? "Edit class" : "Edit break"}
                    onclick={() => classForm(x)}
                  >
                    <Pencil />
                  </Button>
                {/if}
              </div>
            {:else}{#if !once && emptyWeek}{@render aiSetup()}
              {:else}<p class="no-class">
                  {once && d.dates[selected]
                    ? "Holiday · No lectures"
                    : "No classes scheduled for this day."}
                </p>{/if}{/each}
          </div>
          {#if !once}
            <small>
              This repeats every week. Dates you’ve already edited or marked
              keep their original schedule.
            </small>
          {/if}
        </div>
      </Tabs.Content>
    {/if}
  </main>
</Tabs.Root>
<Toaster
  theme={["Latte", "Paper", "Daylight"].includes(d.theme) ? "light" : "dark"}
  position="bottom-center"
  visibleToasts={1}
  mobileOffset={{
    bottom: "calc(84px + env(safe-area-inset-bottom))",
    left: 16,
    right: 16,
  }}
  offset={{ bottom: "var(--feedback-offset)" }}
/>
<Dialog.Root bind:open={opened}>
  <Dialog.Content>
    <Dialog.Title>{modal}</Dialog.Title><Dialog.Description class="sr-only">
      Rollcall · {modal}
    </Dialog.Description>
    {#if modal === "Reset Rollcall"}
      <p>
        Resetting permanently deletes your subjects, attendance, timetable,
        reminders and settings. Any backups you exported stay where you saved
        them.
      </p>
      <Button
        variant="secondary"
        onclick={async () => {
          try {
            msg = (await backup(d)) ? "Backup exported." : "";
          } catch {
            msg = "Backup failed.";
          }
        }}
      >
        Export backup first
      </Button>
      <Button variant="destructive" onclick={() => show("Delete all data")}>
        I understand, continue
      </Button>
      <Button variant="ghost" onclick={() => (opened = false)}>Cancel</Button>
    {:else if modal === "Delete all data"}
      <p>
        You can’t undo this. Type <strong class="reset-phrase">
          {resetPhrase}
        </strong> to confirm.
      </p>
      <Field.Label for="reset-confirmation">Confirmation phrase</Field.Label>
      <Input
        id="reset-confirmation"
        bind:value={confirmation}
        autocomplete="off"
        spellcheck={false}
        disabled={resetting}
      />
      <Button
        variant="destructive"
        disabled={confirmation !== resetPhrase || resetting}
        onclick={resetPlanner}
      >
        Permanently delete all data
      </Button>
      <Button
        variant="secondary"
        disabled={resetting}
        onclick={() => (opened = false)}
      >
        Cancel
      </Button>
    {:else if modal === createTitle || modal === editTitle}
      <ImportWeek
        planner={d}
        accept={(rows, edit) => {
          navigate("Timetable");
          snapshot(edit ? "Timetable updated" : "Timetable imported");
          day =
            rows[0]?.day ?? (edit ? days.indexOf(edit.removed[0].day) : day);
          d = applyWeek(d, rows, today, edit);
          once = false;
          course = 0;
          opened = false;
          selected = today;
        }}
      />
    {:else if modal === "Restore backup" && incoming}
      <p>
        Restore this backup? It will replace your subjects, timetable,
        attendance and settings on this device.
      </p>
      <Button
        onclick={() => {
          if (incoming) {
            snapshot("Backup restored");
            d = incoming;
            ready = true;
            error = "";
            course = 0;
            selected = today;
            opened = false;
          }
        }}
      >
        Replace and restore
      </Button>
    {:else if modal === "Remove subject"}
      <p>
        Delete {d.subjects[index].name} and all its classes and attendance records?
      </p>
      <Button
        variant="destructive"
        onclick={() => {
          snapshot("Subject removed");
          removeSubject(d, index);
          course = 0;
          opened = false;
        }}
      >
        Remove subject and marks
      </Button>
    {:else if modal === "Reminders"}
      {@render preferences()}
    {:else if modal === "Plan a day off"}
      {#if weekOff.dates.length}<h3>
          {weekOff.dates.length}
          {weekOff.booked ? "more " : ""}full {weekOff.dates.length === 1
            ? "day"
            : "days"} off
        </h3>
        <p>
          You can take {weekOff.dates.map(fmt).join(" and ")} off and stay on target.
        </p>{/if}
      <p>
        Each row shows what happens if you take just that day off, plus any
        absences you’ve already planned for the next seven days. {d.strict
          ? "Rollcall checks your overall attendance and each affected subject."
          : "Only your overall attendance counts."}
      </p>
      {#each options as o, i}
        <Button
          variant="secondary"
          class="choice"
          onclick={() => {
            selected = o.k;
            opened = false;
          }}
        >
          <div class="row">
            {fmt(o.k)} <span class="grow"></span><em>
              {o.safe ? (i === 0 ? "Best day" : "Safe") : "Below target"}
            </em>
          </div>
          <small>
            {o.list.length}
            {o.list.length === 1 ? "class" : "classes"} left · {pct(
              o.after.pct,
            )} overall {o.risks.length
              ? "· Check " + o.risks.map((s) => s.name).join(", ")
              : ""}
          </small>
        </Button>
      {:else}<p>No more classes to plan for in the next seven days.</p>{/each}
    {:else if modal === "Mark attendance"}
      <div class="row">
        <Button onclick={() => catchUp("P")}>Present all</Button><Button
          variant="secondary"
          onclick={() => catchUp("A")}
        >
          Absent all
        </Button>
      </div>
      {#each missed as item}
        <div class="row">
          <span class="grow">
            {d.subjects[item.x.subject].name}<small>
              {fmt(item.k)} · {clockLabel(item.x.start)}{#if item.x.location}
                · {item.x.location}{/if}
            </small>
          </span>
          <Button
            variant="secondary"
            aria-label="Present"
            onclick={() => record(item.k, [item.x], "P")}
          >
            <UserRoundCheck data-icon="inline-start" />
          </Button>
          <Button
            variant="secondary"
            aria-label="Absent"
            onclick={() => record(item.k, [item.x], "A")}
          >
            <UserRoundMinus data-icon="inline-start" />
          </Button>
        </div>
      {:else}All caught up.{/each}
    {:else if modal === "Copy schedule"}
      <Field.Label for="copy-day">
        Which weekday should {fmt(selected)} follow?
      </Field.Label>
      <Choice
        id="copy-day"
        label="Copy day"
        bind:value={copy}
        items={days.map((name, value) => ({
          label: name + " · " + d.week[value].filter(isClass).length,
          value,
        }))}
      />
      <small>
        This replaces the schedule for {fmt(selected)} and clears marks for classes
        you remove.
      </small>
      <Button
        onclick={() => {
          replace(d.week[copy].slice(), "Schedule copied");
          opened = false;
        }}
      >
        Copy schedule
      </Button>
    {:else if modal === "Restore weekly routine"}
      <p>
        Use the usual {days[date(selected).getDay()]} schedule for {fmt(
          selected,
        )}? This clears that date’s changes and attendance marks.
      </p>
      <Button
        onclick={() => {
          replace([], "Weekly routine restored");
          delete d.dates[selected];
          opened = false;
        }}
      >
        Restore weekly routine
      </Button>
    {:else if modal === "Mark holiday"}
      <p>Clear all classes, breaks and attendance marks for {fmt(selected)}?</p>
      <Button
        onclick={() => {
          once = true;
          replace([], "Holiday marked");
          opened = false;
        }}
      >
        Mark holiday
      </Button>
    {:else if ["Add class", "Edit class", "Add break", "Edit break"].includes(modal)}
      <p>{once ? fmt(selected) + " only" : "Every " + days[day]}</p>
      <form
        onsubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <Field.Group>
          {#if recess}
            <Field.Field>
              <Field.Label for="break-name">Break name</Field.Label>
              <Input
                id="break-name"
                bind:value={breakLabel}
                maxlength={40}
                placeholder="Break, lunch or recess"
              />
              <Field.Description>
                Breaks never count toward attendance.
              </Field.Description>
            </Field.Field>
          {:else}
            <Field.Field>
              <Choice
                showLabel
                label="Subject"
                bind:value={course}
                items={d.subjects.map((s, value) => ({ label: s.name, value }))}
              />
            </Field.Field>
            <Field.Field>
              <Field.Label for="lecture-location">
                Room or location (optional)
              </Field.Label>
              <Input
                id="lecture-location"
                bind:value={venue}
                maxlength={80}
                placeholder="Room 204, CS Lab or Online"
              />
            </Field.Field>
          {/if}
          <TimePicker label="Start" bind:value={() => from, changeStart} />
          <Field.Field>
            <Field.Label id="duration-label">
              Duration · {duration > 0 ? duration + " min" : "Check end time"}
            </Field.Label>
            <ToggleGroup.Root
              type="single"
              variant="outline"
              spacing={1}
              aria-describedby="duration-label"
              aria-label={recess ? "Break duration" : "Class duration"}
              value={String(duration)}
              onValueChange={(v) => {
                if (v) end = finish(from, Number(v)) ?? end;
              }}
            >
              {#each recess ? [10, 15, 30, 60] : durations as length}
                <ToggleGroup.Item
                  value={String(length)}
                  disabled={!finish(from, length)}
                >
                  {length} min
                </ToggleGroup.Item>
              {/each}
            </ToggleGroup.Root>
          </Field.Field>
          <TimePicker label="End" bind:value={end} />
          {#if once && !recess && editingId}
            {@const slot = editing.find((x) => x.id === editingId)}
            {@const cancelled = d.marks[selected + editingId] === "C"}
            {#if slot}
              <Button
                variant="outline"
                type="button"
                onclick={() => {
                  record(selected, [slot], cancelled ? null : "C");
                  opened = false;
                }}
              >
                <CalendarMinus data-icon="inline-start" />{cancelled
                  ? "Restore class"
                  : "Cancel class"} for {fmt(selected)}
              </Button>
            {/if}
          {/if}
          <div class="flex gap-2">
            {#if editingId}
              <Button
                type="button"
                variant="destructive"
                aria-label={recess ? "Remove break" : "Remove class"}
                onclick={() => {
                  replace(
                    editing.filter((x) => x.id !== editingId),
                    recess ? "Break removed" : "Class removed",
                  );
                  opened = false;
                  editingId = "";
                }}
              >
                <Trash2 />
              </Button>
            {/if}
            <Button class="grow" type="submit">
              {#if !editingId}<Plus data-icon="inline-start" />{/if}
              {editingId ? "Save changes" : recess ? "Add break" : "Add class"}
            </Button>
          </div>
        </Field.Group>
      </form>
    {:else}
      <form
        onsubmit={(e) => {
          e.preventDefault();
          subject();
        }}
      >
        <Field.Group>
          <Field.Field>
            <Field.Label for="Subject">Subject</Field.Label><Input
              id="Subject"
              required
              maxlength={50}
              bind:value={name}
              placeholder="e.g. Linear Algebra"
            />
          </Field.Field>
          <p>
            Enter your totals up to {fmt(shift(d.since, -1))}. Leave out any
            classes you’ve already marked in Rollcall.
          </p>
          <div class="row">
            <Field.Field>
              <Field.Label for="Attended">Attended</Field.Label><Input
                id="Attended"
                type="number"
                min="0"
                max="9999"
                required
                bind:value={p}
              />
            </Field.Field><Field.Field>
              <Field.Label for="Held">Held</Field.Label><Input
                id="Held"
                type="number"
                min="0"
                max="9999"
                required
                bind:value={n}
              />
            </Field.Field>
          </div>
          <Button type="submit">Save subject</Button>
          {#if index >= 0}<Button
              type="button"
              variant="ghost"
              onclick={() => show("Remove subject")}
            >
              Remove subject
            </Button>{/if}
        </Field.Group>
      </form>
    {/if}
    {#if msg}<p role="status">{msg}</p>{/if}
  </Dialog.Content>
</Dialog.Root>

{#snippet preferences()}
  <SwitchField label="Sticky class notification" bind:checked={d.next} />
  {#if d.next}
    <Field.Field>
      <Choice
        showLabel
        label="When to show the notification"
        bind:value={d.reminders.lead}
        items={[0, 5, 10, 15, 30].map((value) => ({
          value,
          label: value ? value + " min before class" : "At class start",
        }))}
      />
    </Field.Field>
    <SwitchField
      label="Keep visible between classes"
      bind:checked={d.reminders.between}
    />
    <SwitchField
      label="Live Updates"
      description="Show time left in class in the status bar on supported Android 16+ phones."
      bind:checked={d.reminders.liveUpdates}
    />
  {/if}
  <SwitchField label="Ask about unmarked classes" bind:checked={d.ask} />
  {#if d.next || d.ask}
    <SwitchField
      label="Show Present and Absent buttons"
      bind:checked={d.reminders.buttons}
    />
  {/if}
  <Separator />
  <Field.Field>
    <Choice
      showLabel
      label="Home screen widget"
      bind:value={d.reminders.preview}
      items={[
        { value: 0, label: "Current or next only" },
        { value: 1, label: "Show one more period" },
        { value: 2, label: "Show two more periods" },
      ]}
    />
  </Field.Field>
  <SwitchField
    label="Mark attendance from widget"
    bind:checked={d.reminders.widgetButtons}
  />
  <SwitchField
    label="Show rooms in widget and notifications"
    bind:checked={d.reminders.rooms}
  />
{/snippet}

{#snippet aiSetup()}
  <Empty.Root>
    <Empty.Header>
      <Empty.Title>Got a timetable photo?</Empty.Title>
      <Empty.Description>
        An AI chat can read your photo or screenshot so you don’t have to type
        in every class.
      </Empty.Description>
    </Empty.Header>
    <Button variant="secondary" onclick={() => show(aiTitle)}>
      <Sparkles data-icon="inline-start" />{aiTitle}
    </Button>
  </Empty.Root>
{/snippet}

{#snippet quickMark(x: Slot)}
  <ToggleGroup.Root
    class="quick-mark"
    type="single"
    variant="outline"
    spacing={1}
    value={d.marks[selected + x.id] ?? ""}
    aria-label={d.subjects[x.subject].name + " attendance"}
    onValueChange={(v) =>
      record(selected, [x], v === "P" || v === "A" ? v : null)}
  >
    <ToggleGroup.Item
      value="P"
      aria-label={"Present " + d.subjects[x.subject].name}
    >
      <UserRoundCheck />
    </ToggleGroup.Item>
    <ToggleGroup.Item
      value="A"
      aria-label={"Absent " + d.subjects[x.subject].name}
    >
      <UserRoundMinus />
    </ToggleGroup.Item>
  </ToggleGroup.Root>
{/snippet}

{#snippet dayOptions()}
  <Popover.Root bind:open={dayMenu}>
    <Popover.Trigger>
      {#snippet child({ props })}
        <Button
          {...props}
          data-slot="button"
          variant="ghost"
          size="icon-lg"
          aria-label="Day options"
        >
          <Ellipsis />
        </Button>
      {/snippet}
    </Popover.Trigger>
    <Popover.Content
      align="end"
      aria-label="Day options"
      class="w-auto min-w-48 gap-1 p-1.5"
      onCloseAutoFocus={(event) => {
        if (opened) event.preventDefault();
      }}
    >
      <Button
        variant="ghost"
        class="justify-start"
        onclick={() => {
          dayMenu = false;
          addOnDate();
        }}
      >
        <Plus data-icon="inline-start" />{d.subjects.length
          ? "Add class"
          : "Add subject"}
      </Button>
      <Button
        variant="ghost"
        class="justify-start"
        onclick={() => {
          dayMenu = false;
          once = true;
          classForm(undefined, true);
        }}
      >
        <Coffee data-icon="inline-start" />Add break
      </Button>
      {#if list.length}
        <Button
          variant="ghost"
          class="justify-start"
          onclick={() => {
            dayMenu = false;
            show("Mark holiday");
          }}
        >
          <CalendarMinus data-icon="inline-start" />Mark holiday
        </Button>
      {/if}
    </Popover.Content>
  </Popover.Root>
{/snippet}
