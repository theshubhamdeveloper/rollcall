<script lang="ts">
  import { Calendar } from "$lib/components/ui/calendar";
  import * as Popover from "$lib/components/ui/popover";
  import { Button } from "$lib/components/ui/button";
  import { CalendarDays, ChevronDown } from "@lucide/svelte";
  import { parseDate } from "@internationalized/date";
  import { date, key } from "./model";
  let {
    selected = $bindable(),
    min,
    compact = false,
  }: { selected: string; min: string; compact?: boolean } = $props();
  let open = $state(false);
</script>

<Popover.Root bind:open>
  <Popover.Trigger>
    {#snippet child({ props })}
      <Button
        {...props}
        variant={compact ? "ghost" : "outline"}
        class={compact ? "min-w-0" : "date-trigger w-full justify-start"}
        aria-label={compact ? "Choose day" : "Date to change"}
      >
        {#if !compact}<CalendarDays
            data-icon="inline-start"
          />{:else if selected === key()}Today ·
        {/if}
        {date(selected).toLocaleDateString("en-GB", {
          weekday: "short",
          month: "short",
          day: "numeric",
          year: compact ? undefined : "numeric",
        })}
        {#if !compact}<ChevronDown data-icon="inline-end" />{/if}
      </Button>
    {/snippet}
  </Popover.Trigger>
  <Popover.Content class="w-auto p-0" align="center">
    <Calendar
      type="single"
      weekStartsOn={1}
      minValue={parseDate(min)}
      value={parseDate(selected)}
      onValueChange={(v) => {
        if (v) {
          selected = v.toString();
          open = false;
        }
      }}
    />
  </Popover.Content>
</Popover.Root>
