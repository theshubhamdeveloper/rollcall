<script lang="ts">
  import { Coffee } from "@lucide/svelte";
  import { Button } from "$lib/components/ui/button";
  import { clockLabel, type Slot } from "./model";
  let {
    slot,
    name,
    color,
    onclick,
    status = "",
  }: {
    slot: Slot;
    name: string;
    color: string;
    onclick: () => void;
    status?: string;
  } = $props();
</script>

<Button variant="ghost" class="lecture-title grow" {onclick}>
  <span class="stripe" style:background={color}></span>
  <span class="grow">
    {#if slot.breakLabel}<span class="inline-flex items-center gap-1.5">
        <Coffee />{name}
      </span>{:else}{name}{/if}
    <small>
      {clockLabel(slot.start)} – {clockLabel(slot.end)}{slot.location
        ? " · " + slot.location
        : ""}
    </small>
    {#if status}<small class="accent">{status}</small>{/if}
  </span>
</Button>
