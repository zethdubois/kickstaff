<!--
  @docs: docs/sop-svelte-and-components.md
  @component: KickagentListViews.svelte
  @faq: docs/guides/KickagentListViews.md
-->
<script lang="ts">
  import { viewEditorColumns, type ListViewDraft, type ListViewRecord } from "./listViews";
  import type { ManifestListFilter, ManifestResourceColumn } from "./manifestResourceCache";

  type Props = {
    open: boolean;
    columns: ManifestResourceColumn[];
    filters: ManifestListFilter[];
    /** Visibility stays off on All. The hierarchy parent stays hidden until a view checks it. */
    hiddenOnAll?: string[];
    views: ListViewRecord[];
    viewsReady: boolean;
    viewsError?: string | null;
    /** Saved view that is active. Null while All or an unsaved draft is applied. */
    activeViewId: string | null;
    /** Null means the built-in All view is applied. */
    appliedColumnKeys: string[] | null;
    busy?: boolean;
    error?: string | null;
    onSelectAll: () => void;
    onSelectView: (view: ListViewRecord) => void;
    onSave: (draft: ListViewDraft, editingId: string | null) => void;
    onUse: (draft: ListViewDraft, editingId: string | null) => void;
    onDelete: (id: string) => void;
    onClose: () => void;
  };

  let {
    open,
    columns,
    filters,
    hiddenOnAll = [],
    views,
    viewsReady,
    viewsError = null,
    activeViewId,
    appliedColumnKeys,
    busy = false,
    error = null,
    onSelectAll,
    onSelectView,
    onSave,
    onUse,
    onDelete,
    onClose,
  }: Props = $props();

  const choosable = $derived(viewEditorColumns(columns, filters));
  const allVisibleKeys = $derived(
    choosable
      .filter((column) => !hiddenOnAll.includes(column.key))
      .map((column) => column.key),
  );
  const columnFilterHint =
    "Puts a checkbox for this column on the bar. Checked shows the column; unchecked hides it, the same as Visibility.";
  const visibilityHint = "Checked shows this column.";
  const publicHint = "Other signed-in users can select this view. Only you can change it.";
  const allActive = $derived(appliedColumnKeys === null);

  let draftName = $state("");
  let draftColumns = $state<string[]>([]);
  let draftColumnFilters = $state<string[]>([]);
  let draftPublic = $state(false);
  let editingId = $state<string | null>(null);
  let syncToken = $state<string | null>(null);

  const editingView = $derived(
    editingId ? views.find((view) => view.id === editingId) : undefined,
  );
  const readOnly = $derived(editingView != null && !editingView.owned);
  const canWrite = $derived(draftName.trim() !== "" && !busy && !readOnly);

  function draft(): ListViewDraft {
    return {
      name: draftName.trim(),
      columnKeys: [...draftColumns],
      columnFilterKeys: [...draftColumnFilters],
      isPublic: draftPublic,
    };
  }

  function toggleKey(list: string[], key: string, checked: boolean): string[] {
    if (checked) return list.includes(key) ? list : [...list, key];
    return list.filter((item) => item !== key);
  }

  /** All is not a stored id, so returning to it must refill the form here. */
  function chooseAll() {
    editingId = null;
    draftName = "";
    draftColumns = [...allVisibleKeys];
    draftColumnFilters = [];
    draftPublic = false;
    syncToken = "";
    onSelectAll();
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
      draftColumnFilters = view.columnFilterKeys.filter((key) => known.has(key));
      draftPublic = view.isPublic;
      return;
    }
    editingId = null;
    draftName = "";
    draftColumns = [...allVisibleKeys];
    draftColumnFilters = [];
    draftPublic = false;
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
      onclick={chooseAll}>All</button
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
      <div class="nameRow">
        <label class="name">
          <span class="nameLabel">View name</span>
          <input
            bind:value={draftName}
            maxlength="80"
            autocomplete="off"
            disabled={busy || readOnly}
          />
        </label>
        <label class="public" title={publicHint}>
          <input type="checkbox" bind:checked={draftPublic} disabled={busy || readOnly} />
          <span>Public</span>
        </label>
      </div>
      <table class="cols">
        <thead>
          <tr>
            <th scope="col">Column</th>
            <th scope="col" title={columnFilterHint}>Column filter</th>
            <th scope="col" title={visibilityHint}>Visibility</th>
          </tr>
        </thead>
        <tbody>
          {#each choosable as column (column.key)}
            <tr>
              <th scope="row">{column.label}</th>
              <td>
                <input
                  type="checkbox"
                  title={columnFilterHint}
                  aria-label={`Column filter ${column.label}`}
                  checked={draftColumnFilters.includes(column.key)}
                  disabled={busy || readOnly}
                  onchange={(event) =>
                    (draftColumnFilters = toggleKey(
                      draftColumnFilters,
                      column.key,
                      event.currentTarget.checked,
                    ))}
                />
              </td>
              <td>
                <input
                  type="checkbox"
                  title={visibilityHint}
                  aria-label={`Visibility ${column.label}`}
                  checked={draftColumns.includes(column.key)}
                  disabled={busy || readOnly}
                  onchange={(event) =>
                    (draftColumns = toggleKey(
                      draftColumns,
                      column.key,
                      event.currentTarget.checked,
                    ))}
                />
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if error}
        <p class="viewsError" role="alert">{error}</p>
      {/if}
      <div class="editorActions">
        <button
          type="submit"
          class="primary"
          disabled={!canWrite}
          title={readOnly ? "Only the owner can change this view" : undefined}
        >
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" disabled={busy} onclick={() => onUse(draft(), editingId)}>Use</button>
        <button
          type="button"
          class="danger"
          disabled={busy || !editingId || readOnly}
          title={readOnly ? "Only the owner can delete this view" : undefined}
          onclick={() => {
            if (editingId) onDelete(editingId);
          }}>Delete</button
        >
      </div>
    </form>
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
  .editorActions button {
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

  .nameRow {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.85rem 1.1rem;
  }

  .name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
  }

  .public {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.9rem;
  }

  .nameLabel {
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

  .cols {
    width: 100%;
    margin-top: 0.65rem;
    border-collapse: collapse;
    font-size: 0.9rem;
  }

  .cols th,
  .cols td {
    padding: 0.28rem 0.7rem;
    text-align: left;
    border-bottom: 1px solid color-mix(in srgb, currentColor 10%, transparent);
    font-weight: 500;
  }

  .cols thead th {
    font-size: 0.7rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: color-mix(in srgb, currentColor 55%, transparent);
    font-weight: 600;
  }

  .cols th:nth-child(2),
  .cols th:nth-child(3),
  .cols td:nth-child(2),
  .cols td:nth-child(3) {
    width: 9.5rem;
    white-space: nowrap;
    text-align: center;
  }

  .cols tbody th {
    font-weight: 500;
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
  .link:disabled {
    opacity: 0.45;
    cursor: default;
  }
</style>
