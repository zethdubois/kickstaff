<!--
  @docs: docs/guides/ops-accounts-ui-map.md
-->
<script lang="ts">
  import { browser } from "$app/environment";
  import { invalidateAll } from "$app/navigation";
  import { onMount, untrack } from "svelte";
  import { saveShowViewGears as persistShowViewGears } from "$lib/client/globalAppSettingsApi";
  import { saveGlobalActionConfig as persistActionConfig } from "$lib/client/globalActionConfigApi";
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
  import KickagentGlobalActionConfig from "$lib/kickagent/KickagentGlobalActionConfig.svelte";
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
    columnBarChecked,
    columnBarFiltersForView,
    columnsForView,
    filterValuesWithPresence,
    presenceFromFilterValues,
    upsertListView,
    type ListViewDraft,
    type ListViewRecord,
  } from "$lib/kickagent/listViews";
  import {
    getManifestCommands,
    manifestCommandLabel,
    structuralActionsForResource,
  } from "$lib/kickagent/manifestCommandCache";
  import {
    hiddenActionLabel,
    withoutListCommand,
    type ActionRowButton,
  } from "$lib/kickagent/globalActionConfig";
  import {
    getListDetailResource,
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
  let columnBarFilters = $state<Record<string, string>>({});
  let sort = $state<ListSort | null>(null);
  /** Stored visibility overrides. Column visibility comes from the view. */
  let displayToggles = $state<Record<string, boolean>>({});
  /** Saved view id. Null is the built-in All view. */
  let activeViewId = $state<string | null>(null);
  /** Null = All (ordinary columns visible, hierarchy parent off). */
  let viewColumnKeys = $state<string[] | null>(null);
  /** Null = All (no show/hide checkboxes on the bar). An array is the membership. */
  let viewColumnFilterKeys = $state<string[] | null>(null);
  let savedViews = $state<ListViewRecord[]>([]);
  let viewsReady = $state(false);
  let viewsError = $state<string | null>(null);
  let editorOpen = $state(false);
  let actionConfigOpen = $state(false);
  let actionHidden = $state<string[]>(
    withoutListCommand(data.actionConfig?.hiddenCommands ?? [], data.manifest.resources?.listDetail[data.resourceName]?.list.command),
  );
  let actionConfigBusy = $state(false);
  let actionConfigError = $state<string | null>(null);
  let actionConfigBoundTo = $state<string | null>(data.resourceName);
  let showViewGears = $state(data.showViewGears !== false);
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
      normalizeListPrefs({
        filterValues,
        columnFilters,
        columnBarFilters,
        sort,
        activeViewId,
        displayToggles,
      }),
    ),
  );

  const datasetName = $derived(devConsole.dbStatus?.target ?? null);
  const structuralActions = $derived(
    structuralActionsForResource(
      getManifestCommands() ?? data.manifest.commands ?? [],
      resourceName,
    ),
  );
  const actionButtons = $derived.by((): ActionRowButton[] =>
    structuralActions.map((action) => ({
      command: action.name,
      label: manifestCommandLabel(action),
      side: "write",
    })),
  );
  const hiddenSet = $derived(new Set(withoutListCommand(actionHidden, schema?.command)));
  const visibleWrites = $derived(
    structuralActions.filter((action) => !hiddenSet.has(action.name)),
  );
  const hiddenCount = $derived(
    actionButtons.filter((action) => hiddenSet.has(action.command)).length,
  );
  const serverArgs = $derived(
    schema ? buildListFilterArgs(schema.filters, filterValues) : [],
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

  /** Full-schema parent key. All leaves it hidden; a view can show it. The jump still reads the value. */
  const hierarchyParentKey = $derived(
    schema
      ? resolveHierarchyParentKey(schema.columns, schema.hierarchy ?? null)
      : null,
  );

  const columnBar = $derived(
    schema ? columnBarFiltersForView(schema.columns, schema.filters, viewColumnFilterKeys) : [],
  );
  const columnShown = $derived.by(() => {
    const hidden = hierarchyParentKey ? [hierarchyParentKey] : [];
    const out: Record<string, boolean> = {};
    for (const item of columnBar) {
      out[item.key] = columnBarChecked(item.key, viewColumnKeys, hidden, displayToggles);
    }
    return out;
  });

  function setColumnShown(key: string, shown: boolean) {
    const hidden = hierarchyParentKey ? [hierarchyParentKey] : [];
    const baseline = columnBarChecked(key, viewColumnKeys, hidden, {});
    const next = { ...displayToggles };
    if (shown === baseline) delete next[key];
    else next[key] = shown;
    displayToggles = next;
  }

  const displayModel = $derived<ResourceTableModel | null>(
    table && schema
      ? {
          ...table,
          columns: columnsForView(table.columns, schema.filters, filterValues, viewColumnKeys, {
            hiddenOnAll: hierarchyParentKey ? [hierarchyParentKey] : undefined,
            displayToggles,
          }),
        }
      : null,
  );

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
    columnBarFilters = { ...saved.columnBarFilters };
    sort = saved.sort;
    displayToggles = { ...saved.displayToggles };
    activeViewId = saved.activeViewId;
    viewColumnKeys = null;
    viewColumnFilterKeys = null;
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
    const name = resourceName;
    const stored = withoutListCommand(
      data.actionConfig?.hiddenCommands ?? [],
      data.manifest.resources?.listDetail[name]?.list.command,
    );
    if (actionConfigBoundTo === name) return;
    actionHidden = stored;
    actionConfigOpen = false;
    actionConfigError = null;
    actionConfigBoundTo = name;
  });

  async function setActionShown(command: string, shown: boolean) {
    const previous = actionHidden;
    const next = withoutListCommand(
      shown
        ? previous.filter((item) => item !== command)
        : previous.includes(command)
          ? previous
          : [...previous, command],
      schema?.command,
    );
    actionHidden = next;
    actionConfigBusy = true;
    actionConfigError = null;
    const result = await persistActionConfig(resourceName, next);
    actionConfigBusy = false;
    if (!result.ok) {
      actionHidden = previous;
      actionConfigError = result.message;
      return;
    }
    actionHidden = withoutListCommand(result.config.hiddenCommands, schema?.command);
  }

  async function setShowViewGears(on: boolean) {
    const previous = showViewGears;
    showViewGears = on;
    if (!on) {
      actionConfigOpen = false;
      editorOpen = false;
    }
    const result = await persistShowViewGears(on);
    if (!result.ok) showViewGears = previous;
    else showViewGears = result.showViewGears;
  }

  $effect(() => {
    if (!prefsReady || prefsBoundTo !== prefsKey) return;
    saveListPrefs(prefsKey, {
      filterValues: $state.snapshot(filterValues),
      columnFilters: $state.snapshot(columnFilters),
      columnBarFilters: $state.snapshot(columnBarFilters),
      sort: $state.snapshot(sort),
      activeViewId,
      displayToggles: $state.snapshot(displayToggles),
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
          viewColumnFilterKeys = null;
        }
      } else {
        savedViews = loaded.views;
        viewsError = null;
        if (id) {
          const view = loaded.views.find((item) => item.id === id);
          if (view) {
            viewColumnKeys = [...view.columnKeys];
            viewColumnFilterKeys = [...view.columnFilterKeys];
          } else {
            activeViewId = null;
            viewColumnKeys = null;
            viewColumnFilterKeys = null;
          }
        }
      }
      viewsReady = true;
    })();
    return () => {
      cancelled = true;
    };
  });

  function clearDisplayToggles() {
    displayToggles = {};
  }

  function selectAllView() {
    activeViewId = null;
    viewColumnKeys = null;
    viewColumnFilterKeys = null;
    clearDisplayToggles();
  }

  function selectSavedView(view: ListViewRecord) {
    if (!schema) return;
    activeViewId = view.id;
    viewColumnKeys = [...view.columnKeys];
    viewColumnFilterKeys = [...view.columnFilterKeys];
    filterValues = filterValuesWithPresence(filterValues, schema.filters, view.presence);
    clearDisplayToggles();
  }

  function useDraft(draft: ListViewDraft, editingId: string | null) {
    editorError = null;
    viewColumnKeys = [...draft.columnKeys];
    viewColumnFilterKeys = [...draft.columnFilterKeys];
    activeViewId = editingId;
    clearDisplayToggles();
  }

  async function saveDraft(draft: ListViewDraft, editingId: string | null) {
    if (!schema) return;
    viewsBusy = true;
    editorError = null;
    const result = await saveListView(editingId, {
      resource: resourceName,
      name: draft.name,
      columnKeys: draft.columnKeys,
      columnFilterKeys: draft.columnFilterKeys,
      presence: presenceFromFilterValues(schema.filters, filterValues),
      isPublic: draft.isPublic,
    });
    viewsBusy = false;
    if (!result.ok) {
      editorError = result.message;
      return;
    }
    savedViews = upsertListView(savedViews, result.view);
    activeViewId = result.view.id;
    viewColumnKeys = [...result.view.columnKeys];
    viewColumnFilterKeys = [...result.view.columnFilterKeys];
    clearDisplayToggles();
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

  /** Clear: filters, header filters, sort, and the active view; reload if the query changed. */
  async function clearAll() {
    const queryChanged = !!schema && buildListFilterArgs(schema.filters, filterValues).length > 0;
    filterValues = {};
    columnFilters = {};
    columnBarFilters = {};
    sort = null;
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
    <OpsResourceNav
      links={data.opsLinks}
      current={resourceName}
      {showViewGears}
      onShowViewGears={setShowViewGears}
    />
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
      {#if error}
        <p class="ops__err" role="alert">{error}</p>
      {/if}

      {#if notice}
        <p class="ops__empty">{notice}</p>
      {/if}

      <div class="ops__bar">
      <div class="ops__create">
        <div class="ops__writes">
          {#if showViewGears}
            <KickagentListViewGear
              open={actionConfigOpen}
              label="Global action config"
              controlsId="global-action-config"
              onToggle={() => (actionConfigOpen = !actionConfigOpen)}
            />
          {/if}
          {#each visibleWrites as action (action.name)}
            <KickagentStructuralAction
              command={action}
              recordKey={resource.detail.recordKey}
              onCreated={onCreated}
            />
          {/each}
          {#if hiddenCount > 0}
            <span class="ops__sep" aria-hidden="true"></span>
            <span class="ops__hidden">{hiddenActionLabel(hiddenCount)}</span>
          {/if}
        </div>
        <button
          type="button"
          class="ops__read"
          disabled={loading}
          title={schema.command}
          onclick={() => runList(serverArgs)}
        >
          {loading ? "Loading…" : schema.label}
          <span
            class="ops__info"
            title={`resources.${resourceName} list-detail. Filters, columns, and save flags come from the manifest.`}
            aria-hidden="true">i</span
          >
        </button>
      </div>
      <KickagentGlobalActionConfig
        open={showViewGears && actionConfigOpen}
        actions={actionButtons}
        hiddenCommands={actionHidden}
        busy={actionConfigBusy}
        error={actionConfigError}
        onToggle={setActionShown}
        onClose={() => (actionConfigOpen = false)}
      />
      <KickagentListFilters
        filters={schema.filters}
        command={schema.command}
        commandLabel={schema.label}
        {loading}
        onRun={runList}
        bind:values={filterValues}
        statusGroup
        autoRunPresence
        canClear={hasPrefs}
        onClear={clearAll}
        columnBar={columnBar}
        {columnShown}
        onColumnShown={setColumnShown}
        hideRun
      >
        {#snippet trailing()}
          {#if showViewGears}
            <KickagentListViewGear
              open={editorOpen}
              disabled={!viewsReady}
              onToggle={() => (editorOpen = !editorOpen)}
            />
          {/if}
        {/snippet}
      </KickagentListFilters>
      </div>

      <KickagentListViews
        open={showViewGears && editorOpen}
        columns={schema.columns}
        filters={schema.filters}
        hiddenOnAll={hierarchyParentKey ? [hierarchyParentKey] : []}
        views={savedViews}
        {viewsReady}
        {viewsError}
        {activeViewId}
        appliedColumnKeys={viewColumnKeys}
        busy={viewsBusy}
        error={editorError}
        onSelectAll={selectAllView}
        onSelectView={selectSavedView}
        onSave={saveDraft}
        onUse={useDraft}
        onDelete={deleteDraft}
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

  .ops__bar {
    display: flex;
    flex-direction: column;
    align-items: stretch;
  }

  .ops__create {
    display: flex;
    align-items: flex-start;
    gap: 0.65rem;
    margin-top: 0.5rem;
  }

  .ops__writes {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 0.65rem;
    min-width: 0;
  }

  .ops__sep {
    align-self: center;
    width: 1px;
    height: 1.35rem;
    background: color-mix(in srgb, currentColor 35%, transparent);
  }

  .ops__hidden {
    align-self: center;
    font-size: 0.85rem;
    font-weight: 400;
    color: color-mix(in srgb, currentColor 62%, transparent);
    white-space: nowrap;
  }

  .ops__create :global(.action) {
    margin: 0;
  }

  .ops__read {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    margin-left: auto;
    flex: 0 0 auto;
    font: inherit;
    font-size: 0.85rem;
    padding: 0.35rem 0.7rem;
    border-radius: 6px;
    border: 1px solid color-mix(in srgb, currentColor 28%, transparent);
    background: color-mix(in srgb, currentColor 8%, transparent);
    cursor: pointer;
  }

  .ops__read:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .ops__info {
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
