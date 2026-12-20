<script lang="ts">
  import * as Field from "$lib/components/ui/field";
  const id = $props.id();
  import Choice from "./Choice.svelte";
  import { clockValue } from "./model";
  let { label, value = $bindable() }: { label: string; value: string } =
    $props();
  const hours = Array.from({ length: 12 }, (_, i) => ({
    label: String(i + 1),
    value: i + 1,
  }));
  const minutes = Array.from({ length: 60 }, (_, i) => {
    const s = String(i).padStart(2, "0");
    return { label: s, value: s };
  });
  const periods = ["AM", "PM"].map((value) => ({ label: value, value }));
  let hour = $derived(Number(value.slice(0, 2)) % 12 || 12),
    minute = $derived(value.slice(3)),
    period = $derived(Number(value.slice(0, 2)) >= 12 ? "PM" : "AM");
</script>

<div class="time-field">
  <Field.Label for={id}>{label}</Field.Label>
  <Choice
    {id}
    label={label + " hour"}
    items={hours}
    bind:value={() => hour, (v) => (value = clockValue(v, minute, period))}
  />
  <Choice
    label={label + " minute"}
    items={minutes}
    bind:value={() => minute, (v) => (value = clockValue(hour, v, period))}
  />
  <Choice
    label={label + " period"}
    items={periods}
    bind:value={() => period, (v) => (value = clockValue(hour, minute, v))}
  />
</div>
