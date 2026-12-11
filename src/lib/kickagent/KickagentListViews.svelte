<!--
  @docs: docs/sop-svelte-and-components.md
  @component: KickagentListViews.svelte
  @faq: docs/guides/KickagentListViews.md
-->
<script lang="ts">
  import { columnGate } from "./listTable";
  import {
    columnsForView,
    viewEditorColumns,
    type BooleanChipModel,
    type ChipTriState,
    type ListViewDraft,
    type ListViewRecord,
  } from "./listViews";
  import type { ListFilterValues } from "./listDetailForm";
  import type { ManifestListFilter, ManifestResourceColumn } from "./manifestResourceCache";

  type Props = {
    open: boolean;
    columns: ManifestResourceColumn[];
    filters: ManifestListFilter[];
    filterValues: ListFilterValues;
    hideKeys?: string[];
    views: ListViewRecord[];
    viewsReady: boolean;
    viewsError?: string | null;
    /** Saved view that is active. Null while All or an unsaved draft is applied. */
    activeViewId: string | null;
    /** Null means the built-in All view is applied. */
    appliedColumnKeys: string[] | null;
    chips: BooleanChipModel[];
    chipFilters: Record<string, "yes" | "no">;
    busy?: boolean;
    error?: string | null;
    onSelectAll: () => void;
    onSelectView: (view: ListViewRecord) => void;
    onSave: (draft: ListViewDraft, editingId: string | null) => void;
    onUse: (draft: ListViewDraft, editingId: string | null) => void;
    onDelete: (id: string) => void;
    onChip: (key: string, state: ChipTriState) => void;
    onClose: () => void;
  };

  let {
    open,
    columns,
    filters,
    filterValues,
    hideKeys = [],
    views,
    viewsReady,
    viewsError = null,
    activeViewId,
    appliedColumnKeys,
    chips,
    chipFilters,
    busy = false,
    error = null,
    onSelectAll,
    onSelectView,
    onSave,
    onUse,
    onDelete,
    onChip,
    onClose,
  }: Props = $props();

  const choosable = $derived(viewEditorColumns(columns, hideKeys));
  const allActive = $derived(appliedColumnKeys === null);

  let draftName = $state("");
  let draftColumns = $state<string[]>([]);
  let draftQuick = $state<string[]>([]);
  let editingId = $state<string | null>(null);
  let syncToken = $state<string | null>(null);

  const canWrite = $derived(draftName.trim() !== "" && draftColumns.length > 0 && !busy);

  function chipState(key: string): ChipTriState {
    return chipFilters[key] ?? "any";
  }

  function draft(): ListViewDraft {
    const shown = new Set(draftColumns);
    return {
      name: draftName.trim(),
      columnKeys: [...draftColumns],
      quickFilterKeys: draftQuick.filter((key) => shown.has(key)),
    };
  }

  function toggleShow(key: string, checked: boolean) {
    if (checked) {
      if (!draftColumns.includes(key)) draftColumns = [...draftColumns, key];
      return;
    }
    draftColumns = draftColumns.filter((item) => item !== key);
    draftQuick = draftQuick.filter((item) => item !== key);
  }

  function toggleQuick(key: string, checked: boolean) {
    if (!draftColumns.includes(key)) return;
    if (checked) {
      if (!draftQuick.includes(key)) draftQuick = [...draftQuick, key];
      return;
    }
    draftQuick = draftQuick.filter((item) => item !== key);
  }

  function gateTitle(column: ManifestResourceColumn): string | undefined {
    const gate = columnGate(column, filters);
    if (!gate) return undefined;
    const filter = filters.find((item) => item.key === gate);
    const label = filter?.label?.trim();
    return label ? `Shows while ${label} is checked` : undefined;
  }

  $effect(() => {
    if (!open) {
      syncToken = null;
      return;
    }
    if (!viewsReady) return;
    const token = activeViewId ?? "";
    if (syncToken === token) return;
    syncToken = token;
    const known = new Set(choosable.map((column) => column.key));
    const view = activeViewId ? views.find((item) => item.id === activeViewId) : undefined;
    if (view) {
      editingId = view.id;
      draftName = view.name;
      draftColumns = view.columnKeys.filter((key) => known.has(key));
      const shown = new Set(draftColumns);
      draftQuick = view.quickFilterKeys.filter((key) => shown.has(key));
      return;
    }
    const painted = columnsForView(columns, filters, filterValues, null, { hideKeys });
    editingId = null;
    draftName = "";
    draftColumns = painted.map((column) => column.key);
    draftQuick = painted.filter((column) => column.type !== "boolean").map((column) => column.key);
  });
</script>

<svelte:window
  onkeydown={(event) => {
    if (open && event.key === "Escape") onClose();
  }}
/>

<div class="views">
  {#if viewsError}
    <p class="viewsError" role="alert">{viewsError}</p>
  {/if}

  <nav class="links" aria-label="List views">
    <button
      type="button"
      class="link"
      aria-current={allActive ? "true" : undefined}
      onclick={onSelectAll}>All</button
    >
    {#each views as view (view.id)}
      <button
        type="button"
        class="link"
        aria-current={!allActive && view.id === activeViewId ? "true" : undefined}
        onclick={() => onSelectView(view)}>{view.name}</button
      >
    {/each}
  </nav>

  {#if open}
    <form
      id="list-view-editor"
      class="editor"
      aria-label="List view"
      onsubmit={(event) => {
        event.preventDefault();
        if (canWrite) onSave(draft(), editingId);
      }}
    >
      <label class="name">
        <span class="nameLabel">View name</span>
        <input bind:value={draftName} maxlength="80" autocomplete="off" disabled={busy} />
      </label>
      <p class="help">
        Boolean quick filters are chips under this list (any, yes, or no) and only narrow rows
        already loaded. Other columns keep a filter box in the header. The include checkboxes in
        the filter row stay there. Save remembers which of them are checked.
      </p>
      <div class="cols" role="group" aria-label="Columns">
        <div class="col col--head" aria-hidden="true">
          <span>Column</span>
          <span>Quick filter</span>
        </div>
        {#each choosable as column (column.key)}
          <div class="col">
            <label class="check" title={gateTitle(column)}>
              <input
                type="checkbox"
                checked={draftColumns.includes(column.key)}
                disabled={busy}
                onchange={(event) => toggleShow(column.key, event.currentTarget.checked)}
              />
              <span>{column.label}</span>
            </label>
            <label class="check quick">
              <input
                type="checkbox"
                aria-label={`Quick filter ${column.label}`}
                checked={draftQuick.includes(column.key)}
                disabled={busy || !draftColumns.includes(column.key)}
                onchange={(event) => toggleQuick(column.key, event.currentTarget.checked)}
              />
              <span>Quick filter</span>
            </label>
          </div>
        {/each}
      </div>
      {#if error}
        <p class="viewsError" role="alert">{error}</p>
      {/if}
      <div class="editorActions">
        <button type="submit" class="primary" disabled={!canWrite}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          disabled={busy || draftColumns.length === 0}
          onclick={() => onUse(draft(), editingId)}>Use</button
        >
        <button
          type="button"
          class="danger"
          disabled={busy || !editingId}
          onclick={() => {
            if (editingId) onDelete(editingId);
          }}>Delete</button
        >
      </div>
    </form>
  {/if}

  {#if chips.length > 0}
    <div class="chips" aria-label="Boolean filters">
      {#each chips as chip (chip.key)}
        <div
          class="chip"
          class:chip--off={chip.disabled}
          role="group"
          aria-label={`${chip.label} filter`}
        >
          <span class="chipLabel">{chip.label}</span>
          {#each [{ state: "any", label: "Any" }, { state: "yes", label: "Yes" }, { state: "no", label: "No" }] as option (option.state)}
            <button
              type="button"
              disabled={chip.disabled}
              aria-pressed={chipState(chip.key) === option.state}
              title={chip.disabled ? (chip.disabledTitle ?? undefined) : undefined}
              onclick={() => onChip(chip.key, option.state as ChipTriState)}
            >
              {option.label}
            </button>
          {/each}
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .views {
    margin: 0.35rem 0 0.15rem;
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    align-items: center;
  }

  .link,
  .editorActions button,
  .chip button {
    font: inherit;
    font-size: 0.85rem;
    padding: 0.2rem 0.55rem;
    border-radius: 4px;
    border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  .link[aria-current="true"] {
    font-weight: 700;
    background: color-mix(in srgb, currentColor 14%, transparent);
  }

  .viewsError {
    margin: 0 0 0.4rem;
    color: #b71c1c;
    font-size: 0.9rem;
  }

  .editor {
    margin-top: 0.45rem;
    padding: 0.7rem 0.85rem;
    border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
    border-radius: 8px;
    background: color-mix(in srgb, currentColor 3%, transparent);
  }

  .name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
  }

  .nameLabel,
  .col--head {
    font-size: 0.7rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: color-mix(in srgb, currentColor 55%, transparent);
  }

  .name input {
    font: inherit;
    font-size: 0.9rem;
    padding: 0.3rem 0.5rem;
    min-width: 12rem;
    border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
    border-radius: 4px;
    background: var(--resource-filter-input-bg, #fff);
    color: inherit;
  }

  .help {
    margin: 0.45rem 0 0.55rem;
    font-size: 0.82rem;
    color: color-mix(in srgb, currentColor 70%, transparent);
    max-width: 42rem;
  }

  .cols {
    display: flex;
    flex-direction: column;
    gap: 0.28rem;
    max-height: 16rem;
    overflow: auto;
    padding-right: 0.2rem;
  }

  .col {
    display: grid;
    grid-template-columns: minmax(8rem, 1fr) auto;
    gap: 0.5rem 1rem;
    align-items: center;
  }

  .col--head {
    padding-bottom: 0.15rem;
  }

  .check {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.9rem;
  }

  .quick {
    justify-self: end;
    color: color-mix(in srgb, currentColor 75%, transparent);
    font-size: 0.8rem;
  }

  .editorActions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.7rem;
  }

  .primary {
    font-weight: 650;
    background: color-mix(in srgb, currentColor 8%, transparent);
  }

  .danger {
    margin-left: auto;
  }

  .editorActions button:disabled,
  .chip button:disabled,
  .link:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem 0.75rem;
    margin-top: 0.45rem;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }

  .chipLabel {
    font-size: 0.85rem;
    margin-right: 0.15rem;
  }

  .chip button[aria-pressed="true"] {
    font-weight: 700;
    background: color-mix(in srgb, currentColor 14%, transparent);
  }

  .chip--off .chipLabel {
    color: color-mix(in srgb, currentColor 45%, transparent);
  }
</style>
