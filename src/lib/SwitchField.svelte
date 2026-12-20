<script lang="ts">
  import * as Field from "$lib/components/ui/field";
  import { Switch } from "$lib/components/ui/switch";

  const id = $props.id();
  let {
    label,
    checked = $bindable(),
    description,
  }: {
    label: string;
    checked: boolean;
    description?: string;
  } = $props();
</script>

<Field.Field orientation="horizontal">
  <Field.Content>
    <Field.Label class="w-full cursor-pointer py-1" for={id}>
      {label}
    </Field.Label>
    {#if description}
      <Field.Description id={id + "-description"}>
        {description}
      </Field.Description>
    {/if}
  </Field.Content>
  <Switch
    {id}
    bind:checked
    aria-describedby={description ? id + "-description" : undefined}
    class="self-start mt-1"
  />
</Field.Field>
