<!--
  @docs: docs/guides/ops-accounts-ui-map.md
-->
<script lang="ts">
  import { browser } from "$app/environment";
  import { invalidateAll } from "$app/navigation";
  import { onMount, untrack } from "svelte";
  import { deleteListView, fetchListViews, saveListView } from "$lib/client/listViewsApi";
  import {
    insertOpsListRow,
    patchOpsListRow,
    opsListEpoch,
    peekOpsList,
    putOpsList,
    readOpsList,
  } from "$lib/client/opsListCache.svelte";
  import {
    clearListPrefs,
    getListPrefs,
    saveListPrefs,
  } from "$lib/client/uiSettings.svelte";
  import { devConsole } from "$lib/devConsole/state.svelte";
  import OpsResourceNav from "$lib/kickagent/OpsResourceNav.svelte";
  import KickagentListDetailSplitView from "$lib/kickagent/KickagentListDetailSplitView.svelte";
  import KickagentListFilters from "$lib/kickagent/KickagentListFilters.svelte";
  import KickagentListViewGear from "$lib/kickagent/KickagentListViewGear.svelte";
  import KickagentListViews from "$lib/kickagent/KickagentListViews.svelte";
  import KickagentStructuralAction from "$lib/kickagent/KickagentStructuralAction.svelte";
  import {
    buildListFilterArgs,
    outcomeLogText,
    type ListFilterValues,
  } from "$lib/kickagent/listDetailForm";
  import {
    isEmptyListPrefs,
    normalizeListPrefs,
    type ListSort,
  } from "$lib/kickagent/listPrefs";
  import { resolveHierarchyParentKey } from "$lib/kickagent/listTable";
  import {
    booleanChipsForView,
    columnsForView,
    filterValuesWithPresence,
    presenceFromFilterValues,
    upsertListView,
    type ChipTriState,
    type ListViewDraft,
    type ListViewRecord,
  } from "$lib/kickagent/listViews";
  import {
    getManifestCommands,
    structuralActionsForResource,
  } from "$lib/kickagent/manifestCommandCache";
  import {
    getListDetailResource,
    type ManifestListFilter,
    setManifestResourceCache,
  } from "$lib/kickagent/manifestResourceCache";
  import { reloadKickagentPluginFromManifest } from "$lib/kickagent/loadPluginFromManifest";
  import {
    outcomeToTableModel,
    tableOutcomeMissingHint,
    type ResourceTableModel,
  } from "$lib/kickagent/outcomeToTableModel";
  import { runManifestCommand } from "$lib/kickagent/runManifestCommand";
  import { usePageLocation, usePageLocationNote } from "$lib/client/pageLocation.svelte";

  let { data } = $props();

  const resourceName = $derived(data.resourceName);
  const pageTitle = $derived(
    data.opsLinks.find((link) => link.name === resourceName)?.label || resourceName,
  );
  usePageLocation(() => pageTitle);
  const resource = $derived(
    data.manifest.resources?.listDetail[resourceName] ??
      getListDetailResource(resourceName),
  );
  const schema = $derived(resource?.list ?? null);

  let loading = $state(false);
  let reloadingManifest = $state(false);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);
  /** Last server-args key we already tried, so a miss does not refetch in a loop. */
  let fetchedKey = $state<string | null>(null);
  /** List generation that `fetchedKey` belongs to. A write bumps the generation. */
  let fetchedEpoch = $state<number | null>(null);

  // Saved in the browser (uiSettings.listPrefs[resource]); empty = defaults.
  const prefsKey = $derived(resourceName);
  let filterValues = $state<ListFilterValues>({});
  let columnFilters = $state<Record<string, string>>({});
  let sort = $state<ListSort | null>(null);
  let chipFilters = $state<Record<string, "yes" | "no">>({});
  /** Saved view id. Null is the built-in All view. */
  let activeViewId = $state<string | null>(null);
  /** Null = All. A saved or unsaved view lists the column keys to show. */
  let viewColumnKeys = $state<string[] | null>(null);
  let viewQuickFilterKeys = $state<string[] | null>(null);
  let savedViews = $state<ListViewRecord[]>([]);
  let viewsReady = $state(false);
  let viewsError = $state<string | null>(null);
  let editorOpen = $state(false);
  let editorError = $state<string | null>(null);
  let viewsBusy = $state(false);
  let visibleCount = $state(0);
  /** Account returned by a structural command. The detail pane opens this record. */
  let revealRecord = $state<Record<string, unknown> | null>(null);
  let prefsReady = $state(false);
  /** Resource name whose prefs are currently in the controls. */
  let prefsBoundTo = $state<string | null>(null);

  const hasPrefs = $derived(
    !isEmptyListPrefs(
      normalizeListPrefs({ filterValues, columnFilters, sort, activeViewId, chipFilters }),
    ),
  );

  const datasetName = $derived(devConsole.dbStatus?.target ?? null);
  const structuralActions = $derived(
    structuralActionsForResource(
      getManifestCommands() ?? data.manifest.commands ?? [],
      resourceName,
    ),
  );
  const serverArgs = $derived(
    schema ? buildListFilterArgs(presenceFilters(schema.filters), filterValues) : [],
  );
  const table = $derived(
    schema && datasetName ? peekOpsList(resourceName, datasetName) : null,
  );
  const rowNote = $derived(
    !table
      ? ""
      : visibleCount === table.rows.length
        ? `${table.rows.length} shown`
        : `${visibleCount} of ${table.rows.length} shown`,
  );
  usePageLocationNote(() => rowNote);

  /** Full-schema parent key; hide that column from the list (value stays on rows / detail). */
  const hierarchyParentKey = $derived(
    schema
      ? resolveHierarchyParentKey(schema.columns, schema.hierarchy ?? null)
      : null,
  );

  const displayModel = $derived<ResourceTableModel | null>(
    table && schema
      ? {
          ...table,
          columns: columnsForView(
            table.columns,
            schema.filters,
            filterValues,
            viewColumnKeys,
            {
              hideKeys: hierarchyParentKey ? [hierarchyParentKey] : undefined,
            },
          ),
        }
      : null,
  );

  const booleanChips = $derived(
    schema
      ? booleanChipsForView(
          schema.columns,
          schema.filters,
          filterValues,
          viewColumnKeys,
          viewQuickFilterKeys,
        )
      : [],
  );

  /** Text/range filters are replaced by column quick filters; only checkboxes reach the command. */
  function presenceFilters(filters: ManifestListFilter[]): ManifestListFilter[] {
    return filters.filter((f) => f.match === "presence");
  }

  function syncServerSchemaToClientCache(): void {
    if (!browser || !data.manifest.resources) return;
    if (getListDetailResource(resourceName)) return;
    setManifestResourceCache(data.manifest.resources);
  }

  onMount(() => {
    syncServerSchemaToClientCache();
  });

  // Switching /ops/gl → /ops/sites reuses this page; rebind prefs and reload.
  $effect(() => {
    const name = resourceName;
    if (!browser || prefsBoundTo === name) return;
    const saved = getListPrefs(name);
    filterValues = { ...saved.filterValues };
    columnFilters = { ...saved.columnFilters };
    sort = saved.sort;
    chipFilters = { ...saved.chipFilters };
    activeViewId = saved.activeViewId;
    viewColumnKeys = null;
    viewQuickFilterKeys = null;
    savedViews = [];
    viewsReady = false;
    viewsError = null;
    editorError = null;
    editorOpen = false;
    notice = null;
    error = data.manifest.error && !getListDetailResource(name) ? data.manifest.error : null;
    fetchedKey = null;
    prefsBoundTo = name;
    prefsReady = true;
  });

  $effect(() => {
    if (!prefsReady || prefsBoundTo !== prefsKey) return;
    saveListPrefs(prefsKey, {
      filterValues: $state.snapshot(filterValues),
      columnFilters: $state.snapshot(columnFilters),
      sort: $state.snapshot(sort),
      activeViewId,
      chipFilters: $state.snapshot(chipFilters),
    });
  });

  // View bodies come from the product DB. The active id is already in list prefs.
  $effect(() => {
    const name = resourceName;
    if (!browser || prefsBoundTo !== name) return;
    let cancelled = false;
    void (async () => {
      const loaded = await fetchListViews(name);
      if (cancelled || prefsBoundTo !== name) return;
      const id = untrack(() => activeViewId);
      if (!loaded.ok) {
        savedViews = [];
        viewsError = loaded.message;
        if (id) {
          activeViewId = null;
          viewColumnKeys = null;
          viewQuickFilterKeys = null;
        }
      } else {
        savedViews = loaded.views;
        viewsError = null;
        if (id) {
          const view = loaded.views.find((item) => item.id === id);
          if (view) {
            viewColumnKeys = [...view.columnKeys];
            viewQuickFilterKeys = [...view.quickFilterKeys];
          } else {
            activeViewId = null;
            viewColumnKeys = null;
            viewQuickFilterKeys = null;
          }
        }
      }
      viewsReady = true;
    })();
    return () => {
      cancelled = true;
    };
  });

  function selectAllView() {
    activeViewId = null;
    viewColumnKeys = null;
    viewQuickFilterKeys = null;
  }

  function selectSavedView(view: ListViewRecord) {
    if (!schema) return;
    activeViewId = view.id;
    viewColumnKeys = [...view.columnKeys];
    viewQuickFilterKeys = [...view.quickFilterKeys];
    filterValues = filterValuesWithPresence(filterValues, schema.filters, view.presence);
  }

  function useDraft(draft: ListViewDraft, editingId: string | null) {
    editorError = null;
    viewColumnKeys = [...draft.columnKeys];
    viewQuickFilterKeys = [...draft.quickFilterKeys];
    activeViewId = editingId;
  }

  async function saveDraft(draft: ListViewDraft, editingId: string | null) {
    if (!schema) return;
    viewsBusy = true;
    editorError = null;
    const result = await saveListView(editingId, {
      resource: resourceName,
      name: draft.name,
      columnKeys: draft.columnKeys,
      quickFilterKeys: draft.quickFilterKeys,
      presence: presenceFromFilterValues(schema.filters, filterValues),
    });
    viewsBusy = false;
    if (!result.ok) {
      editorError = result.message;
      return;
    }
    savedViews = upsertListView(savedViews, result.view);
    activeViewId = result.view.id;
    viewColumnKeys = [...result.view.columnKeys];
    viewQuickFilterKeys = [...result.view.quickFilterKeys];
  }

  async function deleteDraft(id: string) {
    viewsBusy = true;
    editorError = null;
    const result = await deleteListView(id);
    viewsBusy = false;
    if (!result.ok) {
      editorError = result.message;
      return;
    }
    savedViews = savedViews.filter((view) => view.id !== id);
    if (activeViewId === id) selectAllView();
    editorOpen = false;
  }

  function setChip(key: string, state: ChipTriState) {
    const next = { ...chipFilters };
    if (state === "any") delete next[key];
    else next[key] = state;
    chipFilters = next;
  }

  /** Clear: filters, quick filters, sort, chips, and the active view; reload if the query changed. */
  async function clearAll() {
    const queryChanged =
      !!schema && buildListFilterArgs(presenceFilters(schema.filters), filterValues).length > 0;
    filterValues = {};
    columnFilters = {};
    sort = null;
    chipFilters = {};
    selectAllView();
    clearListPrefs(prefsKey);
    if (queryChanged) await runList([]);
  }

  let listGen = 0;

  async function runList(args: string[]) {
    const listSchema = schema;
    if (!listSchema) {
      error =
        data.manifest.error ??
        `${pageTitle} list schema not loaded. Reload the kickagent manifest.`;
      return;
    }
    const dataset = datasetName;
    if (!dataset) return;
    const gen = ++listGen;
    loading = true;
    error = null;
    notice = null;
    const name = resourceName;
    try {
      const outcome = await runManifestCommand(listSchema.command, args);
      if (gen !== listGen) return;
      const model = outcomeToTableModel(outcome, listSchema);
      if (model) {
        putOpsList(name, dataset, args, model);
        return;
      }
      if (!outcome.data && !outcome.presentationRef) {
        notice = outcomeLogText(outcome) ?? "No rows found.";
        return;
      }
      error =
        tableOutcomeMissingHint(outcome, listSchema) ??
        outcomeLogText(outcome) ??
        "No table data in response.";
    } catch (caught) {
      if (gen !== listGen) return;
      error = caught instanceof Error ? caught.message : String(caught);
    } finally {
      if (gen === listGen) loading = false;
    }
  }

  async function reloadManifest() {
    reloadingManifest = true;
    error = null;
    try {
      const result = await reloadKickagentPluginFromManifest({ force: true });
      if (!result.ok) {
        error = result.error;
        return;
      }
      if (!getListDetailResource(resourceName)) {
        error = `kickagent ${result.version} loaded but manifest has no list-detail resources.${resourceName}`;
        return;
      }
      await invalidateAll();
      fetchedKey = null;
    } catch (caught) {
      error = caught instanceof Error ? caught.message : String(caught);
    } finally {
      reloadingManifest = false;
    }
  }

  function onCreated(record: Record<string, unknown>) {
    const dataset = datasetName;
    const listSchema = schema;
    if (!dataset || !listSchema) return;
    if (peekOpsList(resourceName, dataset)) {
      insertOpsListRow(resourceName, dataset, record);
    } else {
      putOpsList(resourceName, dataset, serverArgs, {
        presentationRef: `${resourceName}.list`,
        columns: listSchema.columns,
        primaryKey: listSchema.primaryKey,
        rows: [record],
        meta: { count: 1 },
      });
    }
    revealRecord = record;
  }

  function onRecordUpdated(record: Record<string, unknown>) {
    if (!datasetName) return;
    patchOpsListRow(resourceName, datasetName, record);
  }

  $effect(() => {
    const name = resourceName;
    const dataset = datasetName;
    const epoch = opsListEpoch(name);
    if (!schema || !dataset || !prefsReady || prefsBoundTo !== name) return;
    const args = untrack(() => serverArgs);
    if (readOpsList(name, dataset, args)) return;
    const key = `${name}\0${dataset}\0${args.join("\u0000")}`;
    if (fetchedKey === key && fetchedEpoch === epoch) return;
    fetchedKey = key;
    fetchedEpoch = epoch;
    void runList(args);
  });
</script>

<svelte:head>
  <title>{pageTitle}</title>
</svelte:head>

<div class="ops">
  <div class="ops__chrome">
    <OpsResourceNav links={data.opsLinks} current={resourceName} />
  </div>

  {#if !resource || !schema}
    <div class="ops__errBlock" role="alert">
      <p class="ops__err">
        {#if data.manifest.error}
          {data.manifest.error}
        {:else}
          Manifest <code>resources.{resourceName}</code> list-detail is not available.
        {/if}
      </p>
      <button
        type="button"
        class="ops__btn"
        disabled={reloadingManifest}
        onclick={reloadManifest}
      >
        {reloadingManifest ? "Reloading…" : "Reload kickagent manifest"}
      </button>
    </div>
  {:else}
    <div class="ops__chrome">
      {#each structuralActions as action (action.name)}
        <KickagentStructuralAction
          command={action}
          recordKey={resource.detail.recordKey}
          onCreated={onCreated}
        />
      {/each}

      {#if error}
        <p class="ops__err" role="alert">{error}</p>
      {/if}

      {#if notice}
        <p class="ops__empty">{notice}</p>
      {/if}

      <KickagentListFilters
        filters={schema.filters}
        command={schema.command}
        commandLabel={schema.label}
        {loading}
        onRun={runList}
        bind:values={filterValues}
        presenceOnly
        autoRunPresence
        canClear={hasPrefs}
        onClear={clearAll}
        info={`resources.${resourceName} list-detail. Filters, columns, and save flags come from the manifest.`}
      >
        {#snippet trailing()}
          <KickagentListViewGear
            open={editorOpen}
            disabled={!viewsReady}
            onToggle={() => (editorOpen = !editorOpen)}
          />
        {/snippet}
      </KickagentListFilters>

      <KickagentListViews
        open={editorOpen}
        columns={schema.columns}
        filters={schema.filters}
        {filterValues}
        hideKeys={hierarchyParentKey ? [hierarchyParentKey] : []}
        views={savedViews}
        {viewsReady}
        {viewsError}
        {activeViewId}
        appliedColumnKeys={viewColumnKeys}
        chips={booleanChips}
        {chipFilters}
        busy={viewsBusy}
        error={editorError}
        onSelectAll={selectAllView}
        onSelectView={selectSavedView}
        onSave={saveDraft}
        onUse={useDraft}
        onDelete={deleteDraft}
        onChip={setChip}
        onClose={() => (editorOpen = false)}
      />
    </div>

    {#if displayModel}
      <KickagentListDetailSplitView
        model={displayModel}
        {resource}
        resourceName={resourceName}
        dataset={datasetName}
        title={pageTitle}
        {onRecordUpdated}
        bind:sort
        bind:columnFilters
        quickFilterKeys={viewQuickFilterKeys}
        chips={booleanChips}
        {chipFilters}
        bind:visibleCount
        {revealRecord}
      />
    {:else if !loading && !error && !notice}
      <p class="ops__empty">No rows returned.</p>
    {/if}
  {/if}
</div>

<style>
  .ops {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 100%;
    max-width: var(--ks-shell-max, 72rem);
    width: 100%;
    margin: 0 auto;
    padding: 1.25rem var(--ks-shell-pad-x, 1.25rem) 1rem;
    overflow: hidden;
  }

  /* List is at its floor and detail still does not fit: let main scroll. */
  :global(.ops:has(.split--pageScroll)) {
    height: auto;
    overflow: visible;
  }

  .ops__chrome {
    flex: 0 0 auto;
  }

  .ops__errBlock {
    margin-top: 1rem;
  }

  .ops__err {
    margin: 0 0 0.65rem;
    padding: 0.65rem 0.85rem;
    border-radius: 6px;
    background: color-mix(in srgb, #c62828 12%, transparent);
    color: #b71c1c;
    font-size: 0.95rem;
  }

  .ops__btn {
    font: inherit;
    font-size: 0.9rem;
    padding: 0.4rem 0.75rem;
    border-radius: 6px;
    border: 1px solid color-mix(in srgb, currentColor 25%, transparent);
    background: color-mix(in srgb, currentColor 8%, transparent);
    cursor: pointer;
  }

  .ops__btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .ops__empty {
    margin: 0.5rem 0 0;
    color: color-mix(in srgb, currentColor 60%, transparent);
  }
</style>
