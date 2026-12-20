<script lang="ts">
  import { toast } from "svelte-sonner";
  import { onMount } from "svelte";
  import { Button } from "$lib/components/ui/button";
  import * as Dialog from "$lib/components/ui/dialog";
  import { flushSaves, update } from "./storage";

  type AndroidUpdater = {
    updateState(): string;
    checkUpdate(): void;
    installUpdate(tag: string): void;
  };
  type UpdateState = {
    status: "idle" | "checking" | "downloading" | "permission";
    message: string;
    release?: { tag: string; notes: string; apk?: string; size?: number };
  };

  let bridge: AndroidUpdater | undefined;
  let info = $state<UpdateState>({ status: "idle", message: "" });
  let opened = $state(false);
  let dismissed = $state("");
  let manual = false;
  let timer: ReturnType<typeof setTimeout>;
  let saveError = $state("");
  const release = $derived(info.release);
  const busy = $derived(info.status !== "idle");

  function refresh() {
    if (!bridge) return;
    clearTimeout(timer);
    info = JSON.parse(bridge.updateState());
    if (manual && !busy) {
      manual = false;
      if (release) opened = true;
      else toast(info.message || "No update available.");
    }
    if (!release) opened = false;
    if (!document.hidden) timer = setTimeout(refresh, busy ? 600 : 60000);
  }

  onMount(() => {
    bridge = (window as Window & { Rollcall?: AndroidUpdater }).Rollcall;
    if (!bridge?.updateState) {
      bridge = undefined;
      return;
    }
    dismissed = localStorage.getItem("dismissed-release") ?? "";
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  });

  export async function check() {
    if (!bridge) return update();
    if (busy && release) opened = true;
    else {
      manual = true;
      bridge.checkUpdate();
      refresh();
    }
    return "";
  }

  async function install() {
    if (!release?.apk || busy) return;
    saveError = "";
    try {
      await flushSaves();
    } catch {
      saveError = "Your changes haven’t saved yet. Try again before updating.";
      return;
    }
    bridge?.installUpdate(release.tag);
    refresh();
  }
</script>

{#if release}
  {#if dismissed !== release.tag || busy}
    <div class="flex items-center gap-2 py-2" role="status">
      <Button
        class="min-w-0 flex-1"
        variant="secondary"
        onclick={() => (opened = true)}
      >
        {info.status === "downloading"
          ? "Downloading…"
          : "Rollcall " + release.tag + " available"}
      </Button>
      {#if !busy}
        <Button
          variant="ghost"
          onclick={() => {
            dismissed = release.tag;
            localStorage.setItem("dismissed-release", dismissed);
          }}
        >
          Later
        </Button>
      {/if}
    </div>
  {/if}
  <Dialog.Root bind:open={opened}>
    <Dialog.Content>
      <Dialog.Title>Rollcall {release.tag}</Dialog.Title>
      <Dialog.Description>What’s new</Dialog.Description>
      <p class="max-h-[40dvh] overflow-auto whitespace-pre-wrap wrap-anywhere">
        {release.notes || "No release notes provided."}
      </p>
      {#if release.apk}
        <p>
          Android will ask you to confirm. Your attendance and timetable stay on
          this phone.
        </p>
        <Button disabled={busy} onclick={install}>
          {info.status === "downloading"
            ? "Downloading…"
            : info.status === "permission"
              ? "Waiting for permission…"
              : "Download and install"}
        </Button>
      {:else}
        <p>This release doesn’t have a verified ARM64 download yet.</p>
      {/if}
      {#if saveError || info.message}<p role="status">
          {saveError || info.message}
        </p>{/if}
    </Dialog.Content>
  </Dialog.Root>
{/if}
