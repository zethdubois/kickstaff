<!--
  @docs: docs/sop-svelte-and-components.md
  @component: KickagentGlobalActionConfig.svelte
  @faq: docs/guides/KickagentGlobalActionConfig.md
-->
<script lang="ts">
  import type { ActionRowButton } from "./globalActionConfig";

  type Props = {
    open: boolean;
    actions: ActionRowButton[];
    hiddenCommands: string[];
    busy?: boolean;
    error?: string | null;
    onToggle: (command: string, shown: boolean) => void;
    onClose: () => void;
  };

  let {
    open,
    actions,
    hiddenCommands,
    busy = false,
    error = null,
    onToggle,
    onClose,
  }: Props = $props();

  const hidden = $derived(new Set(hiddenCommands));
  const showHint = "Checked shows this button on the action row.";
</script>

<svelte:window
  onkeydown={(event) => {
    if (open && event.key === "Escape") onClose();
  }}
/>

{#if open}
  <form id="global-action-config" class="panel" aria-label="Global action config" onsubmit={(event) => event.preventDefault()}>
    <table class="cols">
      <thead>
        <tr>
          <th scope="col">Action</th>
          <th scope="col" title={showHint}>Show</th>
        </tr>
      </thead>
      <tbody>
        {#each actions as action (action.command)}
          <tr>
            <th scope="row">{action.label}</th>
            <td>
              <input
                type="checkbox"
                title={showHint}
                aria-label={`Show ${action.label}`}
                checked={!hidden.has(action.command)}
                disabled={busy}
                onchange={(event) => onToggle(action.command, event.currentTarget.checked)}
              />
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
    {#if error}
      <p class="err" role="alert">{error}</p>
    {/if}
  </form>
{/if}

<style>
  .panel {
    margin-top: 0.45rem;
    padding: 0.7rem 0.85rem;
    border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
    border-radius: 8px;
    background: color-mix(in srgb, currentColor 3%, transparent);
  }

  .cols {
    width: 100%;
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
  .cols td:nth-child(2) {
    width: 6rem;
    white-space: nowrap;
    text-align: center;
  }

  .err {
    margin: 0.45rem 0 0;
    color: #b71c1c;
    font-size: 0.9rem;
  }
</style>
