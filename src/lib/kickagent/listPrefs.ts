/**
 * Per-resource list UI preferences (sort, quick filters, include-flag checkboxes,
 * which saved view is selected, boolean chip tri-state).
 * Stored in `uiSettings` under `listPrefs[resourceName]`. Empty = defaults.
 * Saved view bodies are not stored here — only the active view id.
 */

export type ListSortDir = 'asc' | 'desc';

export type ListSort = { key: string; dir: ListSortDir };

export type ChipFilterValue = 'yes' | 'no';

export type ListPrefs = {
	/** Presence/text filter control values (checked checkboxes, typed text). */
	filterValues: Record<string, boolean | string>;
	/** Quick filter text above each column, keyed by column key. */
	columnFilters: Record<string, string>;
	/** `null` = default (first column ascending). */
	sort: ListSort | null;
	/** Saved list view id. `null` is the built-in All view. */
	activeViewId: string | null;
	/** Boolean chip tri-state. `any` is omitted. */
	chipFilters: Record<string, ChipFilterValue>;
};

const VIEW_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function emptyListPrefs(): ListPrefs {
	return { filterValues: {}, columnFilters: {}, sort: null, activeViewId: null, chipFilters: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Drop anything that equals the default (unchecked, blank, default sort). */
export function normalizeListPrefs(input: unknown): ListPrefs {
	const out = emptyListPrefs();
	if (!isRecord(input)) return out;

	if (isRecord(input.filterValues)) {
		for (const [key, value] of Object.entries(input.filterValues)) {
			if (value === true) out.filterValues[key] = true;
			else if (typeof value === 'string' && value.trim() !== '') {
				out.filterValues[key] = value.trim();
			}
		}
	}

	if (isRecord(input.columnFilters)) {
		for (const [key, value] of Object.entries(input.columnFilters)) {
			if (typeof value === 'string' && value.trim() !== '') {
				out.columnFilters[key] = value.trim();
			}
		}
	}

	if (isRecord(input.sort)) {
		const { key, dir } = input.sort;
		if (typeof key === 'string' && key !== '' && (dir === 'asc' || dir === 'desc')) {
			out.sort = { key, dir };
		}
	}

	if (typeof input.activeViewId === 'string' && VIEW_ID_RE.test(input.activeViewId)) {
		out.activeViewId = input.activeViewId.toLowerCase();
	}

	if (isRecord(input.chipFilters)) {
		for (const [key, value] of Object.entries(input.chipFilters)) {
			if (key.trim() === '' || key.length > 80) continue;
			if (value === 'yes' || value === 'no') out.chipFilters[key] = value;
		}
	}

	return out;
}

export function isEmptyListPrefs(prefs: ListPrefs): boolean {
	return (
		Object.keys(prefs.filterValues).length === 0 &&
		Object.keys(prefs.columnFilters).length === 0 &&
		prefs.sort === null &&
		prefs.activeViewId === null &&
		Object.keys(prefs.chipFilters).length === 0
	);
}
