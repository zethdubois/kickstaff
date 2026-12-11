<!--
  @docs: docs/guides/ops-accounts-ui-map.md
  @component: OpsResourceNav.svelte
  One link per manifest resource that has an ops page.
-->
<script lang="ts">
  import type { OpsResourceLink } from "./opsResources";

  type Props = {
    links: OpsResourceLink[];
    current: string;
    /** App-wide. Checked shows every view-setting gear. */
    showViewGears?: boolean;
    onShowViewGears?: (on: boolean) => void;
  };

  let { links, current, showViewGears = true, onShowViewGears }: Props = $props();
</script>

<nav class="ops__nav" aria-label="Ops">
  <span class="ops__navCategory">Operations:</span>
  {#each links as link, i (link.name)}
    {#if i > 0}
      <span class="ops__navSep" aria-hidden="true">·</span>
    {/if}
    {#if link.name === current}
      <span class="ops__navCurrent">{link.shortLabel}</span>
    {:else}
      <a class="ops__navLink" href={link.href}>{link.shortLabel}</a>
    {/if}
  {/each}
  <label class="ops__gears" title="Config views">
    <input
      type="checkbox"
      checked={showViewGears}
      aria-label="Config views"
      onchange={(event) => onShowViewGears?.(event.currentTarget.checked)}
    />
    <span>Config views</span>
  </label>
</nav>

<style>
  .ops__nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 0.75rem;
    font-size: 0.88rem;
    color: color-mix(in srgb, currentColor 65%, transparent);
  }

  .ops__gears {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    margin-left: auto;
    font-weight: 600;
    color: color-mix(in srgb, currentColor 88%, transparent);
    white-space: nowrap;
  }

  .ops__navCategory {
    font-weight: 700;
    color: color-mix(in srgb, currentColor 88%, transparent);
    margin-right: 0.45rem;
  }

  .ops__navLink {
    color: inherit;
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 0.12em;
  }

  .ops__navSep {
    margin: 0 0.35rem;
  }

  .ops__navCurrent {
    font-weight: 600;
  }
</style>
