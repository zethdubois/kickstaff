/**
 * Current page location for the site-header field.
 * Pages publish the same string that used to be their in-page title.
 * An optional note is a short suffix (a row count). It is never part of the label.
 * The header shows the label until the field is focused, and the note beside it when set.
 */

let label = $state("");
let note = $state("");
let labelOwner = 0;
let nextLabelOwner = 0;
let noteOwner = 0;
let nextNoteOwner = 0;

export const pageLocation = {
  get label(): string {
    return label;
  },
  get note(): string {
    return note;
  },
};

/** Call during component init. Tracks `read()` and clears on leave. */
export function usePageLocation(read: () => string): void {
  $effect(() => {
    const next = read().trim();
    const token = ++nextLabelOwner;
    label = next;
    labelOwner = token;
    return () => {
      if (labelOwner === token) label = "";
    };
  });
}

/** Optional muted suffix. Empty string shows nothing. Same leave-cleanup as the label. */
export function usePageLocationNote(read: () => string): void {
  $effect(() => {
    const next = read().trim();
    const token = ++nextNoteOwner;
    note = next;
    noteOwner = token;
    return () => {
      if (noteOwner === token) note = "";
    };
  });
}
