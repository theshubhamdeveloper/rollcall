<script lang="ts" generics="T extends string | number">
  import * as Select from "$lib/components/ui/select";
  import * as Field from "$lib/components/ui/field";
  const uid = $props.id();
  let {
    id = uid,
    showLabel = false,
    label,
    value = $bindable(),
    items,
  }: {
    id?: string;
    showLabel?: boolean;
    label: string;
    value: T;
    items: { label: string; value: T }[];
  } = $props();
</script>

{#if showLabel}<Field.Label for={id}>{label}</Field.Label>{/if}
<Select.Root
  type="single"
  value={String(value)}
  onValueChange={(v) => {
    const item = items.find((x) => String(x.value) === v);
    if (item) value = item.value;
  }}
>
  <Select.Trigger
    {id}
    aria-label={showLabel ? undefined : label}
    class="w-full min-w-0"
  >
    <span class="truncate">
      {items.find((x) => x.value === value)?.label ?? label}
    </span>
  </Select.Trigger>
  <Select.Content>
    <Select.Group>
      {#each items as item}
        <Select.Item value={String(item.value)} label={item.label}>
          {item.label}
        </Select.Item>
      {/each}
    </Select.Group>
  </Select.Content>
</Select.Root>
