<!--
  @docs: docs/sop-svelte-and-components.md
  @component: KickagentStructuralAction.svelte
-->
<script lang="ts">
  import { recordFromShowOutcome, recordOutcomeMessage } from "./listDetailForm";
  import {
    manifestCommandLabel,
    type CachedManifestCommand,
    type ManifestCommandParam,
  } from "./manifestCommandCache";
  import { runManifestCommand } from "./runManifestCommand";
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

  let open = $state(false);
  let values = $state<Record<string, string | boolean>>({});
  let touched = $state<Record<string, boolean>>({});
  let busy = $state(false);
  let error = $state<string | null>(null);

  const textParams = $derived(params.filter((param) => param.type !== "boolean"));
  const boolParams = $derived(params.filter((param) => param.type === "boolean"));
  const missing = $derived(firstMissing(params, values, touched));

  function firstMissing(
    fields: ManifestCommandParam[],
    current: Record<string, string | boolean>,
    set: Record<string, boolean>,
  ): string | null {
    for (const param of fields) {
      if (!param.required) continue;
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
    error = null;
  }

  function setText(name: string, value: string) {
    values = { ...values, [name]: value };
  }

  function setBool(name: string, value: boolean) {
    touched = { ...touched, [name]: true };
    values = { ...values, [name]: value };
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (missing || busy) return;
    const built = buildStructuralParamArgs(params, values, new Set(Object.keys(touched)));
    if (!built.ok) {
      error = `${built.missing} is required.`;
      return;
    }
    busy = true;
    error = null;
    try {
      const outcome = await runManifestCommand(command.name, built.args);
      const record = recordFromShowOutcome(outcome, recordKey);
      if (!record) {
        error = recordOutcomeMessage(outcome, recordKey) ?? "Create failed.";
        return;
      }
      onCreated(record);
      reset();
      open = false;
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
    } finally {
      busy = false;
    }
  }
</script>

<div class="action">
  <button
    type="button"
    class="open"
    aria-expanded={open}
    onclick={() => {
      open = !open;
      if (!open) reset();
    }}>{label}</button
  >

  {#if open}
    <form class="form" onsubmit={submit} aria-label={label}>
      {#if textParams.length > 0}
        <div class="grid">
          {#each textParams as param (param.name)}
            <label class="field">
              <span class="name">{param.label}</span>
              {#if param.options && param.options.length > 0}
                <select
                  disabled={busy}
                  value={values[param.name] == null ? "" : String(values[param.name])}
                  onchange={(event) => setText(param.name, event.currentTarget.value)}
                >
                  {#if !param.required}
                    <option value=""></option>
                  {/if}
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
        <button type="submit" class="submit" disabled={busy || missing != null}>
          {busy ? "Saving…" : label}
        </button>
        {#if error}
          <p class="err" role="alert">{error}</p>
        {/if}
      </div>
    </form>
  {/if}
</div>

<style>
  .action {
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
</style>
