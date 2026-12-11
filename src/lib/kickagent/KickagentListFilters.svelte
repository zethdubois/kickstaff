<!--
  @docs: docs/sop-svelte-and-components.md
  @component: KickagentListFilters.svelte
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import {
    buildListFilterArgs,
    type ListFilterValues,
  } from "./listDetailForm";
  import type { ManifestListFilter } from "./manifestResourceCache";
  import { presenceDisplayLabel, type ColumnBarFilter } from "./listViews";

  type Props = {
    filters: ManifestListFilter[];
    command?: string;
    /** Visible text for the run button. `commands[].label` for this list command. */
    commandLabel?: string;
    onRun: (args: string[]) => Promise<void>;
    loading?: boolean;
    variant?: "console" | "page";
    /** Control values; bind to persist them. Uncontrolled when not bound. */
    values?: ListFilterValues;
    /** Show only presence (checkbox) filters. Header filters live in the table. */
    presenceOnly?: boolean;
    /** Re-run the command as soon as a presence box or an option select changes. */
    autoRunPresence?: boolean;
    /** Whether Clear is enabled. Default: any control has a value. */
    canClear?: boolean;
    /** Replaces the default clear (reset controls); use to also reset sort/prefs and reload. */
    onClear?: () => void | Promise<void>;
    /** Help note drawn inside the submit button. */
    info?: string;
    /** Saved-view gear. On the status-group row it leads, then Clear. */
    trailing?: Snippet;
    /** The list command is a toolbar button, so this row does not repeat it. */
    hideRun?: boolean;
    /**
     * List-detail filter row: gear, Clear, column show/hide checkboxes,
     * then the status group and exact-option selects.
     */
    statusGroup?: boolean;
    /** Columns opted onto this bar. Each is a show/hide checkbox, not a value filter. */
    columnBar?: ColumnBarFilter[];
    /** Checked means that column is shown. */
    columnShown?: Record<string, boolean>;
    onColumnShown?: (key: string, shown: boolean) => void;
  };

  let {
    filters,
    command = "list",
    commandLabel = "",
    onRun,
    loading = false,
    variant = "page",
    values = $bindable({}),
    presenceOnly = false,
    autoRunPresence = false,
    canClear,
    onClear,
    info = "",
    trailing,
    hideRun = false,
    statusGroup = false,
    columnBar = [],
    columnShown = {},
    onColumnShown,
  }: Props = $props();

  const shown = $derived(
    statusGroup ? filters : presenceOnly ? filters.filter((f) => f.match === "presence") : filters,
  );
  const presenceFilters = $derived(shown.filter((filter) => filter.match === "presence"));
  const optionFilters = $derived(
    shown.filter(
      (filter) => filter.match === "exact" && (filter.options?.length ?? 0) > 0,
    ),
  );

  const hasValues = $derived(
    Object.values(values).some((v) => v === true || (typeof v === "string" && v !== "")),
  );
  const clearEnabled = $derived(canClear ?? hasValues);
  const runLabel = $derived(commandLabel.trim() || command);
  const infoText = $derived(info.trim());

    async function submit(e: SubmitEvent) {
    e.preventDefault();
    await onRun(buildListFilterArgs(filters, values));
  }

  async function togglePresence(key: string, checked: boolean) {
    const next = { ...values, [key]: checked };
    values = next;
    if (autoRunPresence) await onRun(buildListFilterArgs(filters, next));
  }

  async function chooseOption(key: string, value: string) {
    const next = { ...values };
    if (value.trim() === "") delete next[key];
    else next[key] = value;
    values = next;
    if (autoRunPresence) await onRun(buildListFilterArgs(filters, next));
  }

  async function clearFilters() {
    if (onClear) {
      await onClear();
      return;
    }
    values = {};
  }
</script>

{#if shown.length > 0 || columnBar.length > 0 || onClear}
  <form
    class="filters"
    class:filters--console={variant === "console"}
    onsubmit={submit}
    aria-label="column filter bar"
  >
    <div class="filterRow">
      {#if statusGroup}
        <div class="barMain">
          {#if trailing}
            {@render trailing()}
          {/if}
          <button
            type="button"
            class="clear"
            disabled={loading || !clearEnabled}
            title="Reset filters, sort, and saved preferences to defaults"
            onclick={clearFilters}>Clear</button
          >
          {#if !hideRun}
            {@render runButton()}
          {/if}
          {#each columnBar as item (item.key)}
            <label class="check" title={item.label}>
              <input
                type="checkbox"
                disabled={loading}
                checked={columnShown[item.key] === true}
                aria-label={item.label}
                onchange={(event) => onColumnShown?.(item.key, event.currentTarget.checked)}
              />
              <span class="label">{item.label}</span>
            </label>
          {/each}
        </div>
        {#if presenceFilters.length > 0 || optionFilters.length > 0}
          <div class="specials">
            {#if presenceFilters.length > 0}
              <div class="status" role="group" aria-label="Status">
                <span class="statusLabel">status</span>
                {#each presenceFilters as filter (filter.key)}
                  {@render filterControl(filter)}
                {/each}
              </div>
            {/if}
            {#each optionFilters as filter (filter.key)}
              {@render filterControl(filter)}
            {/each}
          </div>
        {/if}
      {:else}
        {#each shown as filter (filter.key)}
          {@render filterControl(filter)}
        {/each}
        <div class="actions actions--end">
          {@render runButton()}
          <button
            type="button"
            class="clear"
            disabled={loading || !clearEnabled}
            title="Reset filters, sort, and saved preferences to defaults"
            onclick={clearFilters}>Clear</button
          >
          {#if trailing}
            {@render trailing()}
          {/if}
        </div>
      {/if}
    </div>
  </form>
{/if}

{#snippet runButton()}
  {#if !hideRun}
    <button
      type="submit"
      class="run"
      class:run--withInfo={infoText.length > 0}
      disabled={loading}
      title={command}
    >
      {loading ? "Loading…" : runLabel}
      {#if infoText}
        <span class="info" title={infoText} aria-hidden="true">i</span>
      {/if}
    </button>
  {/if}
{/snippet}

{#snippet filterControl(filter: ManifestListFilter)}
  {#if filter.match === "presence"}
    <label class="check">
      <input
        type="checkbox"
        disabled={loading}
        checked={values[filter.key] === true}
        onchange={(event) => togglePresence(filter.key, event.currentTarget.checked)}
      />
      <span
        class="label"
        title={filter.label.trim() === presenceDisplayLabel(filter.label)
          ? undefined
          : filter.label}>{presenceDisplayLabel(filter.label)}</span
      >
    </label>
  {:else if filter.match === "exact" && filter.options && filter.options.length > 0}
    <label class="field">
      <span class="label">{presenceDisplayLabel(filter.label)}</span>
      <select
        disabled={loading}
        aria-label={filter.label}
        value={String(values[filter.key] ?? "")}
        onchange={(event) => chooseOption(filter.key, event.currentTarget.value)}
      >
        <option value="">Any</option>
        {#each filter.options as option (option)}
          <option value={option}>{option}</option>
        {/each}
      </select>
    </label>
  {:else if !statusGroup}
    <label class="field">
      <span class="label">{presenceDisplayLabel(filter.label)}</span>
      <input
        type="text"
        placeholder={filter.match === "wildcard" ? "*pattern*" : ""}
        disabled={loading}
        bind:value={
          () => String(values[filter.key] ?? ""),
          (v) => {
            values = { ...values, [filter.key]: v };
          }
        }
      />
    </label>
  {/if}
{/snippet}

<style>
  .filters {
    margin: 0.5rem 0;
    padding: 0.55rem 0.85rem;
    border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
    border-radius: 8px;
    background: color-mix(in srgb, currentColor 3%, transparent);
  }

  .filters--console {
    margin: 0.35rem 0;
    padding: 0.35rem 0.5rem;
    border-color: #2a3548;
    border-radius: 6px;
    background: #0e1219;
  }

  .filterRow {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.55rem 0.9rem;
  }

  .field {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-width: 0;
  }

  .check {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.9rem;
    white-space: nowrap;
  }

  .label {
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: color-mix(in srgb, currentColor 55%, transparent);
    white-space: nowrap;
  }

  .check .label {
    text-transform: none;
    letter-spacing: 0;
    font-size: 0.9rem;
    color: inherit;
  }

  .filters--console .check {
    font-size: 0.8rem;
  }

  .filters--console .label {
    font-size: 0.52rem;
    color: #7a8496;
  }

  .filters--console .check .label {
    font-size: 0.68rem;
    color: #d6d8de;
  }

  .field input,
  .field select {
    font: inherit;
    font-size: 0.875rem;
    padding: 0.3rem 0.5rem;
    min-width: 7rem;
    border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
    border-radius: 4px;
    background: var(--resource-filter-input-bg, #fff);
    color: inherit;
  }

  .filters--console .run,
  .filters--console .clear {
    font-size: 0.775rem;
  }

  .filters--console .field input,
  .filters--console .field select {
    font-size: 0.62rem;
    padding: 0.2rem 0.35rem;
    min-width: 5rem;
    border-color: #2a3548;
    background: #0b0d11;
    color: #d6d8de;
  }

  .barMain {
    display: flex;
    flex: 1 1 auto;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.55rem 0.9rem;
    min-width: min(100%, max-content);
  }

  .specials {
    display: flex;
    flex: 0 0 auto;
    flex-wrap: nowrap;
    align-items: center;
    gap: 0.55rem 0.75rem;
    max-width: 100%;
  }

  .status {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem 0.75rem;
    padding: 0.28rem 0.65rem;
    border: 1px solid color-mix(in srgb, currentColor 34%, transparent);
    border-radius: 6px;
    background: color-mix(in srgb, currentColor 7%, transparent);
  }

  .statusLabel {
    font-size: 0.68rem;
    letter-spacing: 0.08em;
    text-transform: lowercase;
    color: color-mix(in srgb, currentColor 55%, transparent);
  }

  .status .check,
  .status .check .label {
    font-size: 0.9rem;
    font-weight: 400;
  }

  .specials .field select {
    min-width: 8rem;
    background: var(--resource-filter-input-bg, #fff);
  }

  .actions {
    display: inline-flex;
    gap: 0.4rem;
  }

  .actions--end {
    margin-left: auto;
  }

  .run,
  .clear {
    font: inherit;
    font-size: 0.875rem;
    padding: 0.3rem 0.7rem;
    border-radius: 4px;
    cursor: pointer;
    border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
    white-space: nowrap;
  }

  .run {
    background: color-mix(in srgb, currentColor 8%, transparent);
    font-weight: 600;
  }

  .run--withInfo {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }

  .info {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.05rem;
    height: 1.05rem;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, currentColor 35%, transparent);
    color: color-mix(in srgb, currentColor 55%, transparent);
    font-size: 0.72rem;
    font-weight: 700;
    font-style: italic;
    line-height: 1;
    cursor: help;
    user-select: none;
  }

  .info:hover {
    color: inherit;
    border-color: color-mix(in srgb, currentColor 55%, transparent);
  }

  .clear {
    background: transparent;
    color: color-mix(in srgb, currentColor 65%, transparent);
  }

  .run:disabled,
  .clear:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  .clear:disabled {
    opacity: 0.4;
    cursor: default;
  }
</style>
