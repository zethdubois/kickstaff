<!--
  @docs: docs/guides/ops-units-ui-map.md
-->
<script lang="ts">
  import { browser } from "$app/environment";
  import { invalidateAll } from "$app/navigation";
  import { onMount } from "svelte";
  import { opsListEpoch, peekOpsList, putOpsList, readOpsList } from "$lib/client/opsListCache.svelte";
  import { devConsole } from "$lib/devConsole/state.svelte";
  import OpsResourceNav from "$lib/kickagent/OpsResourceNav.svelte";
  import KickagentListFilters from "$lib/kickagent/KickagentListFilters.svelte";
  import KickagentUnitsSplitView from "$lib/kickagent/KickagentUnitsSplitView.svelte";
  import {
    getUnitsDetailSchema,
    getUnitsListSchema,
    setManifestResourceCache,
  } from "$lib/kickagent/manifestResourceCache";
  import { reloadKickagentPluginFromManifest } from "$lib/kickagent/loadPluginFromManifest";
  import {
    outcomeToTableModel,
    tableOutcomeMissingHint,
  } from "$lib/kickagent/outcomeToTableModel";
  import { runManifestCommand } from "$lib/kickagent/runManifestCommand";
  import { usePageLocation } from "$lib/client/pageLocation.svelte";
  import { saveShowViewGears as persistShowViewGears } from "$lib/client/globalAppSettingsApi";

  let { data } = $props();
  let showViewGears = $state(data.showViewGears !== false);

  async function setShowViewGears(on: boolean) {
    const previous = showViewGears;
    showViewGears = on;
    const result = await persistShowViewGears(on);
    if (!result.ok) showViewGears = previous;
    else showViewGears = result.showViewGears;
  }

  /** Prefer server-loaded schema (no race with layout reload); fall back to client cache. */
  const schema = $derived(
    data.manifest.unitsList ?? getUnitsListSchema(),
  );

  const detailSchema = $derived(
    data.manifest.unitsDetail ?? getUnitsDetailSchema(),
  );
  const pageTitle = $derived(
    data.opsLinks.find((link) => link.name === "units")?.label || "units",
  );
  usePageLocation(() => pageTitle);

  let loading = $state(false);
  let reloadingManifest = $state(false);
  let error = $state<string | null>(null);
  let serverArgs = $state<string[]>([]);
  let fetchedKey = $state<string | null>(null);
  /** List generation that `fetchedKey` belongs to. A write bumps the generation. */
  let fetchedEpoch = $state<number | null>(null);

  const datasetName = $derived(devConsole.dbStatus?.target ?? null);
  const table = $derived(datasetName ? peekOpsList("units", datasetName) : null);

  function syncServerSchemaToClientCache(): void {
    if (!browser || !data.manifest.resources) return;
    if (getUnitsListSchema()) return;
    setManifestResourceCache(data.manifest.resources);
  }

  onMount(() => {
    syncServerSchemaToClientCache();
    if (data.manifest.error) error = data.manifest.error;
  });

  let listGen = 0;

  async function runList(args: string[]) {
    const listSchema = schema;
    if (!listSchema) {
      error =
        data.manifest.error ??
        "Manifest resources.units.list is not loaded. Reload the kickagent manifest.";
      return;
    }
    const dataset = datasetName;
    if (!dataset) return;
    const gen = ++listGen;
    loading = true;
    error = null;
    serverArgs = args;
    try {
      const outcome = await runManifestCommand(listSchema.command, args);
      if (gen !== listGen) return;
      const model = outcomeToTableModel(outcome, listSchema);
      if (model) {
        putOpsList("units", dataset, args, model);
      } else {
        error =
          tableOutcomeMissingHint(outcome, listSchema) ??
          "No table data in response.";
      }
    } catch (e) {
      if (gen !== listGen) return;
      error = e instanceof Error ? e.message : String(e);
    } finally {
      if (gen === listGen) loading = false;
    }
  }

  async function reloadManifest() {
    reloadingManifest = true;
    error = null;
    try {
      const r = await reloadKickagentPluginFromManifest({ force: true });
      if (!r.ok) {
        error = r.error;
        return;
      }
      if (!r.resourcesCached) {
        error = `kickagent ${r.version} loaded but manifest has no resources.units.list — deploy kickagent ≥ 0.0.3`;
        return;
      }
      await invalidateAll();
      fetchedKey = null;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      reloadingManifest = false;
    }
  }

  $effect(() => {
    const dataset = datasetName;
    const epoch = opsListEpoch("units");
    if (!schema || !dataset) return;
    if (readOpsList("units", dataset, [])) return;
    if (fetchedKey === dataset && fetchedEpoch === epoch) return;
    fetchedKey = dataset;
    fetchedEpoch = epoch;
    void runList([]);
  });
</script>

<svelte:head>
  <title>{pageTitle}</title>
</svelte:head>

<div class="ops">
  <OpsResourceNav
    links={data.opsLinks}
    current="units"
    {showViewGears}
    onShowViewGears={setShowViewGears}
  />

  <header class="ops__header">
    <p class="ops__lead">
      Operations units from kickagent. Select a unit in the list to load its detail form.
      ↑↓ navigate · Space menu.
    </p>
    {#if data.manifest.manifestVersion}
      <p class="ops__meta">
        Manifest v{data.manifest.manifestVersion}
        {#if data.manifest.manifestUrl}
          · <code>{data.manifest.manifestUrl}</code>
        {/if}
      </p>
    {/if}
  </header>

  {#if !schema}
    <div class="ops__errBlock" role="alert">
      <p class="ops__err">
        {#if data.manifest.error}
          {data.manifest.error}
        {:else}
          Manifest <code>resources.units.list</code> is not available.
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
    <KickagentListFilters
      filters={schema.filters}
      command={schema.command}
      commandLabel={schema.label}
      {loading}
      onRun={runList}
    />

    {#if error}
      <p class="ops__err" role="alert">{error}</p>
    {/if}

    {#if table}
      <KickagentUnitsSplitView
        model={table}
        detailSchema={detailSchema}
        title={pageTitle}
      />
    {:else if !loading && !error}
      <p class="ops__empty">No rows returned.</p>
    {/if}
  {/if}
</div>

<style>
  .ops {
    box-sizing: border-box;
    max-width: var(--ks-shell-max, 72rem);
    width: 100%;
    margin: 0 auto;
    padding: 1.25rem var(--ks-shell-pad-x, 1.25rem) 2rem;
  }

  .ops__header {
    margin-bottom: 1rem;
  }

  .ops__lead {
    margin: 0;
    color: color-mix(in srgb, currentColor 70%, transparent);
    line-height: 1.45;
    max-width: 42rem;
  }

  .ops__meta {
    margin: 0.5rem 0 0;
    font-size: 0.82rem;
    color: color-mix(in srgb, currentColor 55%, transparent);
  }

  .ops__meta code {
    font-size: 0.92em;
    word-break: break-all;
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
    margin: 1rem 0 0;
    color: color-mix(in srgb, currentColor 60%, transparent);
  }
</style>
