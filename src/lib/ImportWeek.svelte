<script lang="ts">
  import {
    promptText,
    editPrompt,
    reviewEdits,
    parseWeek,
    type ImportedWeek,
    type WeekEdit,
  } from "./timetable";
  import { days, clockLabel, type Data } from "./model";
  import { Textarea } from "$lib/components/ui/textarea";
  import { Button } from "$lib/components/ui/button";
  import * as Field from "$lib/components/ui/field";
  import * as Alert from "$lib/components/ui/alert";
  import { Copy } from "@lucide/svelte";
  let {
    planner,
    accept,
  }: { planner: Data; accept: (rows: ImportedWeek, edit?: WeekEdit) => void } =
    $props();
  const hasWeek = $derived(planner.week.some((day) => day.length));
  let replace = $state(false);
  const editing = $derived(hasWeek && !replace);
  const prompt = $derived(editing ? editPrompt(planner) : promptText);
  let changes = $state<WeekEdit>();
  let raw = $state(""),
    error = $state(""),
    copied = $state(false),
    manual = $state(false),
    rows = $state<ImportedWeek>([]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      copied = true;
    } catch {
      manual = true;
    }
  }
  function review() {
    try {
      changes = editing ? reviewEdits(planner, raw) : undefined;
      rows = changes?.rows ?? parseWeek(raw);
      error = "";
    } catch (e) {
      error = e instanceof Error ? e.message : "Check your timetable.";
    }
  }
</script>

{#if !rows.length && !changes}
  <p>Send the prompt and your timetable photo to an AI chat.</p>
  {#if replace}
    <Alert.Root>
      <Alert.Title>Replacing the entire week</Alert.Title>
      <Alert.Description>
        Days missing from the photo will be cleared.
      </Alert.Description>
    </Alert.Root>
  {/if}
  <Button variant="secondary" onclick={copy}>
    <Copy data-icon="inline-start" />{copied
      ? "Prompt copied"
      : "Copy AI prompt"}
  </Button>
  {#if editing}<small>
      The prompt includes your weekly schedule and rooms.
    </small>{/if}
  {#if manual}<Textarea
      aria-label="Prompt to copy"
      readonly
      value={prompt}
      class="max-h-32"
      onfocus={(e) => e.currentTarget.select()}
    />{/if}
  <Field.Field data-invalid={!!error}>
    <Field.Label for="schedule-json">Paste the AI reply</Field.Label>
    <Textarea
      id="schedule-json"
      class="min-h-28 max-h-52"
      bind:value={raw}
      aria-invalid={!!error}
      oninput={() => (error = "")}
      placeholder="Paste the JSON after you confirm"
    />
    {#if error}<Field.Error>{error}</Field.Error>{/if}
  </Field.Field>
  <Button disabled={!raw.trim()} onclick={review}>Review timetable</Button>
  {#if hasWeek && !raw.trim()}
    <Button
      variant="link"
      size="sm"
      onclick={() => {
        replace = !replace;
        copied = manual = false;
        error = "";
      }}
    >
      {replace ? "Back to editing" : "Replace entire week…"}
    </Button>
  {/if}
{:else}
  {#if changes}
    <Alert.Root>
      <Alert.Title>Review changes</Alert.Title>
      <Alert.Description>Everything else stays the same.</Alert.Description>
    </Alert.Root>
    <div class="flex flex-col gap-3 max-h-[42dvh] overflow-auto">
      {#each rows as row}
        {@const old = changes.before.find((x) => x.ref === row.replaces)}
        <div>
          <h3>{old ? "Update" : "Add"} · {row.name}</h3>
          {#if old}<small>
              Was {old.subject} · {old.day}
              {clockLabel(old.start)} – {clockLabel(old.end)}
              {old.location}
            </small>{/if}
          {days[row.day]}
          {clockLabel(row.start)} – {clockLabel(row.end)}
          {row.location}
        </div>
      {/each}
      {#each changes.removed as old}
        <div>
          <h3>Remove · {old.subject}</h3>
          <small>
            {old.day}
            {clockLabel(old.start)} – {clockLabel(old.end)}
            {old.location}
          </small>
        </div>
      {/each}
    </div>
    <Button onclick={() => accept(rows, changes)}>Save changes</Button>
  {:else}
    {@const classes = rows.filter((r) => !r.recess).length}
    {@const breaks = rows.length - classes}
    {@const dayCount = new Set(rows.map((r) => r.day)).size}
    <Alert.Root>
      <Alert.Title>
        {classes}
        {classes === 1 ? "class" : "classes"}{#if breaks}
          · {breaks} {breaks === 1 ? "break" : "breaks"}{/if} · {dayCount}
        {dayCount === 1 ? "day" : "days"}
      </Alert.Title>
      {#if replace}
        <Alert.Description>
          This replaces the whole week. Missing days will be cleared.
        </Alert.Description>
      {/if}
    </Alert.Root>
    <div class="grid gap-2 max-h-[42dvh] overflow-auto">
      {#each rows as row, i}
        {#if row.day !== rows[i - 1]?.day}<h3>{days[row.day]}</h3>{/if}
        <div class="row">
          <span class="grow">
            {row.recess ? "Break · " : ""}{row.name}{#if row.location}<small>
                {row.location}
              </small>{/if}
          </span><small>
            {clockLabel(row.start)} – {clockLabel(row.end)}
          </small>
        </div>
      {/each}
    </div>
    <Button onclick={() => accept(rows)}>
      {replace ? "Replace entire week" : "Use this timetable"}
    </Button>
  {/if}
  <Button
    variant="secondary"
    onclick={() => {
      rows = [];
      changes = undefined;
    }}
  >
    Edit reply
  </Button>
{/if}
