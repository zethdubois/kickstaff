<!--
  @docs: docs/sop-svelte-and-components.md
  @component: KickagentStructuralAction.svelte
-->
<script lang="ts">
  import { tick } from "svelte";
  import { outcomeLogText, recordFromShowOutcome, recordOutcomeMessage } from "./listDetailForm";
  import {
    manifestCommandLabel,
    type CachedManifestCommand,
    type ManifestCommandParam,
  } from "./manifestCommandCache";
  import { runManifestCommand, type ManifestRunFile } from "./runManifestCommand";
  import { buildStructuralParamArgs } from "./structuralParams";

  type Props = {
    command: CachedManifestCommand;
    /** `detail.recordKey`. The created record is read from the command result. */
    recordKey: string;
    onCreated: (record: Record<string, unknown>) => void;
  };

  let { command, recordKey, onCreated }: Props = $props();

  const params = $derived(command.params ?? []);
  const label = $derived(manifestCommandLabel(command));
  const fileParams = $derived(params.filter((param) => param.type === "file"));
  const textParams = $derived(
    params.filter((param) => param.type !== "boolean" && param.type !== "file"),
  );
  const boolParams = $derived(params.filter((param) => param.type === "boolean"));
  /** File params only. The toolbar click opens a picker instead of a text form. */
  const fileOnly = $derived(
    fileParams.length > 0 && textParams.length === 0 && boolParams.length === 0,
  );
  const directFile = $derived(fileOnly && fileParams.length === 1);
  const hasFile = $derived(fileParams.some((param) => picked[param.name] != null));

  let open = $state(false);
  let values = $state<Record<string, string | boolean>>({});
  let touched = $state<Record<string, boolean>>({});
  let picked = $state<Record<string, File>>({});
  let busy = $state(false);
  let error = $state<string | null>(null);
  let note = $state<string | null>(null);
  let directInput: HTMLInputElement | null = null;
  let fileInputs: HTMLInputElement[] = [];

  const missing = $derived(firstMissing(params, values, touched, picked));

  function firstMissing(
    fields: ManifestCommandParam[],
    current: Record<string, string | boolean>,
    set: Record<string, boolean>,
    files: Record<string, File>,
  ): string | null {
    for (const param of fields) {
      if (!param.required) continue;
      if (param.type === "file") {
        if (!files[param.name]) return param.label;
        continue;
      }
      if (param.type === "boolean") {
        if (!set[param.name]) return param.label;
        continue;
      }
      if (String(current[param.name] ?? "").trim() === "") return param.label;
    }
    return null;
  }

  function reset() {
    values = {};
    touched = {};
    picked = {};
    error = null;
    note = null;
    if (directInput) directInput.value = "";
    for (const input of fileInputs) {
      if (input) input.value = "";
    }
  }

  function setText(name: string, value: string) {
    values = { ...values, [name]: value };
  }

  function setBool(name: string, value: boolean) {
    touched = { ...touched, [name]: true };
    values = { ...values, [name]: value };
  }

  function setPicked(name: string, list: FileList | null) {
    const file = list?.[0] ?? null;
    const next = { ...picked };
    if (file && file.size <= 0) {
      delete next[name];
      picked = next;
      error = "Empty file.";
      return;
    }
    error = null;
    if (file) next[name] = file;
    else delete next[name];
    picked = next;
  }

  function chosenFiles(): ManifestRunFile[] {
    const out: ManifestRunFile[] = [];
    for (const param of fileParams) {
      const file = picked[param.name];
      if (file) out.push({ flag: param.flag, file });
    }
    return out;
  }

  async function runOutcome(args: string[], uploads: ManifestRunFile[], requireRecord: boolean) {
    busy = true;
    error = null;
    note = null;
    try {
      const outcome = await runManifestCommand(command.name, args, uploads);
      const record = recordFromShowOutcome(outcome, recordKey);
      if (record) {
        onCreated(record);
        reset();
        open = false;
        return;
      }
      const message = outcomeLogText(outcome) ?? recordOutcomeMessage(outcome, recordKey);
      if (requireRecord || outcome.level === "error") error = message ?? "Command failed.";
      else note = message;
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
    } finally {
      busy = false;
    }
  }

  function openDirectPicker() {
    if (busy) return;
    directInput?.click();
  }

  async function onDirectFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = "";
    const param = fileParams[0];
    if (!file || !param || busy) return;
    if (file.size <= 0) {
      error = "Empty file.";
      return;
    }
    await runOutcome([], [{ flag: param.flag, file }], false);
  }

  async function openFileForm() {
    if (busy) return;
    open = true;
    await tick();
    fileInputs[0]?.click();
  }

  function toggleForm() {
    open = !open;
    if (!open) reset();
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (missing || busy) return;
    const uploads = chosenFiles();
    if (fileOnly && uploads.length === 0) return;
    const built = buildStructuralParamArgs(
      params.filter((param) => param.type !== "file"),
      values,
      new Set(Object.keys(touched)),
    );
    if (!built.ok) {
      error = `${built.missing} is required.`;
      return;
    }
    await runOutcome(built.args, uploads, uploads.length === 0);
  }
</script>

{#if params.length > 0}
  <div class="action">
    {#if directFile}
      <button type="button" class="open" disabled={busy} onclick={openDirectPicker}>
        {busy ? "Running…" : label}
      </button>
      <input
        bind:this={directInput}
        class="picker"
        type="file"
        tabindex="-1"
        aria-hidden="true"
        disabled={busy}
        onchange={onDirectFile}
      />
      {#if error}
        <p class="err" role="alert">{error}</p>
      {:else if note}
        <p class="note">{note}</p>
      {/if}
    {:else}
      <button
        type="button"
        class="open"
        aria-expanded={open}
        disabled={busy}
        onclick={fileOnly ? openFileForm : toggleForm}>{label}</button
      >
    {/if}

    {#if open}
      <form class="form" onsubmit={submit} aria-label={label}>
        {#if fileParams.length > 0 || textParams.length > 0}
          <div class="grid">
            {#each fileParams as param, index (param.name)}
              <label class="field">
                <span class="name">{param.label}</span>
                <input
                  bind:this={fileInputs[index]}
                  type="file"
                  disabled={busy}
                  required={param.required}
                  onchange={(event) => setPicked(param.name, event.currentTarget.files)}
                />
                {#if picked[param.name]}
                  <span class="picked">{picked[param.name].name}</span>
                {/if}
              </label>
            {/each}
            {#each textParams as param (param.name)}
              <label class="field">
                <span class="name">{param.label}</span>
                {#if param.options && param.options.length > 0}
                  <select
                    disabled={busy}
                    value={values[param.name] == null ? "" : String(values[param.name])}
                    onchange={(event) => setText(param.name, event.currentTarget.value)}
                  >
                    <option value=""></option>
                    {#each param.options as option (option)}
                      <option value={option}>{option}</option>
                    {/each}
                  </select>
                {:else}
                  <input
                    type={param.type === "integer" || param.type === "number" ? "number" : "text"}
                    disabled={busy}
                    required={param.required}
                    value={values[param.name] == null ? "" : String(values[param.name])}
                    oninput={(event) => setText(param.name, event.currentTarget.value)}
                  />
                {/if}
              </label>
            {/each}
          </div>
        {/if}

        {#if boolParams.length > 0}
          <ul class="checks">
            {#each boolParams as param (param.name)}
              <li>
                <label class="check">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={values[param.name] === true}
                    onchange={(event) => setBool(param.name, event.currentTarget.checked)}
                  />
                  <span>{param.label}</span>
                </label>
              </li>
            {/each}
          </ul>
        {/if}

        <div class="submitRow">
          <button type="submit" class="submit" disabled={busy || missing != null || (fileOnly && !hasFile)}>
            {busy ? "Saving…" : label}
          </button>
          {#if error}
            <p class="err" role="alert">{error}</p>
          {:else if note}
            <p class="note">{note}</p>
          {/if}
        </div>
      </form>
    {/if}
  </div>
{/if}

<style>
  .action {
    position: relative;
    margin: 0.35rem 0 0;
  }

  .open,
  .submit {
    font: inherit;
    font-size: 0.85rem;
    padding: 0.35rem 0.7rem;
    border-radius: 6px;
    border: 1px solid color-mix(in srgb, currentColor 28%, transparent);
    background: color-mix(in srgb, currentColor 8%, transparent);
    cursor: pointer;
  }

  .open[aria-expanded="true"] {
    background: color-mix(in srgb, currentColor 14%, transparent);
  }

  .submit:disabled,
  .open:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .picker {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }

  .form {
    margin-top: 0.45rem;
    padding: 0.65rem 0.85rem;
    border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
    border-radius: 8px;
    background: color-mix(in srgb, currentColor 3%, transparent);
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: 0.55rem 0.75rem;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    min-width: 0;
  }

  .name,
  .check span {
    font-size: 0.75rem;
    color: color-mix(in srgb, currentColor 68%, transparent);
  }

  .picked {
    font-size: 0.75rem;
    color: color-mix(in srgb, currentColor 70%, transparent);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  input,
  select {
    font: inherit;
    font-size: 0.85rem;
    padding: 0.28rem 0.4rem;
    border-radius: 4px;
    border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
    background: transparent;
    color: inherit;
  }

  .checks {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem 0.9rem;
    margin: 0.65rem 0 0;
    padding: 0;
    list-style: none;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }

  .submitRow {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-top: 0.75rem;
  }

  .err {
    margin: 0;
    color: #b71c1c;
    font-size: 0.85rem;
  }

  .action > .err,
  .note {
    margin: 0.35rem 0 0;
  }

  .note {
    font-size: 0.85rem;
    color: color-mix(in srgb, currentColor 70%, transparent);
  }
</style>
