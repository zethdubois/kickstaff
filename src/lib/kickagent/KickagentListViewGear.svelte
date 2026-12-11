<!--
  @docs: docs/sop-svelte-and-components.md
  @component: KickagentListViewGear.svelte
  @faq: docs/guides/KickagentListViewGear.md
-->
<script lang="ts">
  type Props = {
    open: boolean;
    disabled?: boolean;
    /** Accessible name. The list-view gear keeps the default. */
    label?: string;
    controlsId?: string;
    onToggle: () => void;
  };

  let {
    open,
    disabled = false,
    label = "Saved list views",
    controlsId = "list-view-editor",
    onToggle,
  }: Props = $props();
</script>

<button
  type="button"
  class="gear"
  aria-expanded={open}
  aria-controls={controlsId}
  title={disabled ? "Loading saved views" : label}
  {disabled}
  onclick={onToggle}
>
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="currentColor"
      d="M19.14 12.94c.04-.31.06-.63.06-.94 0-.31-.02-.63-.06-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.04.31-.07.63-.07.94s.02.63.06.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"
    />
  </svg>
  <span class="sr">{label}</span>
</button>

<style>
  .gear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border-radius: 4px;
    border: 1px solid color-mix(in srgb, currentColor 22%, transparent);
    background: color-mix(in srgb, currentColor 8%, transparent);
    color: inherit;
    cursor: pointer;
  }

  .gear:hover:not(:disabled) {
    background: color-mix(in srgb, currentColor 14%, transparent);
  }

  .gear:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .gear[aria-expanded="true"] {
    background: color-mix(in srgb, currentColor 16%, transparent);
  }

  .icon {
    width: 1.15rem;
    height: 1.15rem;
    display: block;
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    border: 0;
  }
</style>
