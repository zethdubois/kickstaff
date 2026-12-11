/**
 * Saved list views for any list-detail resource.
 * A view stores two independent lists: columns with Visibility on
 * (`column_keys` — a listed key is shown), and columns that appear on the bar
 * as show/hide checkboxes (`column_filter_keys`). Header widgets are not a saved setting.
 * The built-in All view is `null` keys — it is not stored.
 * View rows live in the product database; this module does not touch storage.
 */

import type { ListFilterValues } from './listDetailForm';
import type { ManifestListFilter, ManifestResourceColumn } from './manifestResourceCache';
import { columnGate, visibleColumns } from './listTable';

/** Visibility and column-filter-bar membership the gear form edits. Presence is captured on save. */
export type ListViewDraft = {
	name: string;
	/** Visibility on. A missing key is hidden. */
	columnKeys: string[];
	/** Columns that appear on the bar as show/hide checkboxes. */
	columnFilterKeys: string[];
	/** Share with other signed-in users. They can select it; only the owner can change it. */
	isPublic: boolean;
};

/** Body written to `list_views`. Sort and header-widget text are not part of this body. */
export type ListViewWrite = {
	resource: string;
	name: string;
	columnKeys: string[];
	columnFilterKeys: string[];
	/** Presence checkboxes that were checked. Missing keys mean unchecked. */
	presence: Record<string, boolean>;
	isPublic: boolean;
};

export type ListViewRecord = ListViewWrite & {
	id: string;
	/** True when the signed-in user owns the row. */
	owned: boolean;
};

/** In-table header widget. Text is a substring box. Boolean is yes / any / no. */
export type HeaderFilterControl = 'text' | 'boolean';

const RESOURCE_RE = /^[a-z][a-z0-9-]{0,63}$/;
const KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,79}$/;
const NAME_MAX = 80;
const KEYS_MAX = 80;

export function isResourceKey(value: string): boolean {
	return RESOURCE_RE.test(value);
}

export function isListViewId(value: string): boolean {
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function normalizeKeys(value: unknown): string[] | null {
	if (!Array.isArray(value)) return null;
	const out: string[] = [];
	const seen = new Set<string>();
	for (const item of value) {
		if (typeof item !== 'string') return null;
		const key = item.trim();
		if (!KEY_RE.test(key)) return null;
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(key);
		if (out.length > KEYS_MAX) return null;
	}
	return out;
}

function normalizePresence(value: unknown): Record<string, boolean> | null {
	if (value == null) return {};
	if (typeof value !== 'object' || Array.isArray(value)) return null;
	const out: Record<string, boolean> = {};
	for (const [key, flag] of Object.entries(value)) {
		if (!KEY_RE.test(key)) return null;
		if (flag === true) out[key] = true;
		else if (flag !== false) return null;
	}
	return out;
}

/** Validate a create/update body. Unknown schema keys are kept; paint drops them. */
export function normalizeListViewWrite(
	input: unknown
): { ok: true; value: ListViewWrite } | { ok: false; message: string } {
	if (!input || typeof input !== 'object') return { ok: false, message: 'Invalid view.' };
	const body = input as Record<string, unknown>;
	const resource = typeof body.resource === 'string' ? body.resource.trim() : '';
	if (!isResourceKey(resource)) return { ok: false, message: 'Invalid view.' };
	const name = typeof body.name === 'string' ? body.name.trim() : '';
	if (!name) return { ok: false, message: 'View name is required.' };
	if (name.length > NAME_MAX) return { ok: false, message: 'View name is too long.' };
	if (name.toLowerCase() === 'all') {
		return { ok: false, message: 'All is the built-in view. Choose another name.' };
	}
	const columnKeys = normalizeKeys(body.columnKeys);
	if (!columnKeys) return { ok: false, message: 'Invalid view.' };
	const columnFilterKeys = normalizeKeys(body.columnFilterKeys);
	if (!columnFilterKeys) return { ok: false, message: 'Invalid view.' };
	const presence = normalizePresence(body.presence);
	if (!presence) return { ok: false, message: 'Invalid view.' };
	if (typeof body.isPublic !== 'boolean') return { ok: false, message: 'Invalid view.' };
	return {
		ok: true,
		value: { resource, name, columnKeys, columnFilterKeys, presence, isPublic: body.isPublic }
	};
}

export function isListViewRecord(value: unknown): value is ListViewRecord {
	if (!value || typeof value !== 'object') return false;
	const row = value as Partial<ListViewRecord>;
	return (
		typeof row.id === 'string' &&
		isListViewId(row.id) &&
		typeof row.resource === 'string' &&
		typeof row.name === 'string' &&
		Array.isArray(row.columnKeys) &&
		Array.isArray(row.columnFilterKeys) &&
		!!row.presence &&
		typeof row.presence === 'object' &&
		!Array.isArray(row.presence) &&
		typeof row.isPublic === 'boolean' &&
		typeof row.owned === 'boolean'
	);
}

export function upsertListView(
	views: readonly ListViewRecord[],
	view: ListViewRecord
): ListViewRecord[] {
	return [...views.filter((row) => row.id !== view.id), view].sort((a, b) =>
		a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
	);
}

/**
 * Column is the subject of a list filter, so the gear does not configure it.
 * Same key (`accountType`), or a presence `include<Name>` gate (`hidden`, `retiredAt`).
 */
export function isServerFilterColumn(
	column: ManifestResourceColumn,
	filters: readonly ManifestListFilter[]
): boolean {
	if (filters.some((filter) => filter.key === column.key)) return true;
	return columnGate(column, filters) !== null;
}

/**
 * Schema columns the gear can offer.
 * Server-filter columns stay on the list and are omitted. The hierarchy parent column is included.
 */
export function viewEditorColumns(
	columns: readonly ManifestResourceColumn[],
	filters: readonly ManifestListFilter[]
): ManifestResourceColumn[] {
	return columns.filter((column) => !isServerFilterColumn(column, filters));
}

/**
 * Host label for a presence filter. Strips a leading "Include " and capitalizes
 * the remainder (`Include hidden` → `Hidden`). Other labels stay as published.
 */
export function presenceDisplayLabel(label: string): string {
	const trimmed = label.trim();
	const stripped = trimmed.replace(/^Include\s+/i, '').trim();
	if (!stripped || stripped.toLowerCase() === trimmed.toLowerCase()) return trimmed;
	return stripped.charAt(0).toUpperCase() + stripped.slice(1);
}

function visibleByDefault(
	key: string,
	columnKeys: readonly string[] | null,
	hiddenOnAll: ReadonlySet<string>
): boolean {
	if (columnKeys === null) return !hiddenOnAll.has(key);
	return columnKeys.includes(key);
}

/**
 * Whether a paintable column is on screen before a live toggle.
 * `columnKeys === null` is All: every column except `hiddenOnAll` (the hierarchy parent).
 */
export function columnShownForView(
	key: string,
	columnKeys: readonly string[] | null,
	hiddenOnAll?: readonly string[]
): boolean {
	return visibleByDefault(key, columnKeys, new Set(hiddenOnAll ?? []));
}

/**
 * Whether a bar checkbox is checked.
 * A display toggle wins. Missing key uses the view (All hides `hiddenOnAll`).
 */
export function columnBarChecked(
	key: string,
	columnKeys: readonly string[] | null,
	hiddenOnAll: readonly string[] | undefined,
	displayToggles: Readonly<Record<string, boolean>>
): boolean {
	if (Object.prototype.hasOwnProperty.call(displayToggles, key)) {
		return displayToggles[key] === true;
	}
	return columnShownForView(key, columnKeys, hiddenOnAll);
}

/**
 * Columns to paint, in manifest order.
 * Include-gates still apply. Unknown keys are dropped because only real columns are visited.
 * `hiddenOnAll` stays off for the built-in All view (the hierarchy parent) until a view lists it.
 */
export function columnsForView(
	columns: readonly ManifestResourceColumn[],
	filters: readonly ManifestListFilter[],
	values: ListFilterValues,
	columnKeys: readonly string[] | null,
	options?: {
		/** Hidden when `columnKeys` is null. Does not block a view that lists the key. */
		hiddenOnAll?: readonly string[];
		/**
		 * Live show/hide for bar checkboxes. A listed key overrides the view.
		 * Server-filter columns ignore this.
		 */
		displayToggles?: Readonly<Record<string, boolean>>;
	}
): ManifestResourceColumn[] {
	const paintable = visibleColumns(columns, filters, values);
	const hiddenOnAll = options?.hiddenOnAll;
	const toggles = options?.displayToggles ?? {};
	return paintable.filter((column) => {
		if (isServerFilterColumn(column, filters)) return true;
		return columnBarChecked(column.key, columnKeys, hiddenOnAll, toggles);
	});
}

/**
 * Header widget for a visible column. There is no opt-in.
 * Booleans get yes / any / no. Every other type gets a text box.
 */
export function headerFilterControl(column: ManifestResourceColumn): HeaderFilterControl {
	return column.type === 'boolean' ? 'boolean' : 'text';
}

/** One column opted onto the bar. The checkbox shows or hides that column. */
export type ColumnBarFilter = {
	key: string;
	label: string;
};

/**
 * Columns to paint as show/hide checkboxes, in manifest order.
 * All (`columnFilterKeys === null` or empty) has none.
 * Server list-filter columns stay out of this list (status group and option selects).
 */
export function columnBarFiltersForView(
	columns: readonly ManifestResourceColumn[],
	filters: readonly ManifestListFilter[],
	columnFilterKeys: readonly string[] | null
): ColumnBarFilter[] {
	if (columnFilterKeys === null || columnFilterKeys.length === 0) return [];
	const wanted = new Set(columnFilterKeys);
	const out: ColumnBarFilter[] = [];
	for (const column of columns) {
		if (!wanted.has(column.key) || isServerFilterColumn(column, filters)) continue;
		out.push({
			key: column.key,
			label: column.label.trim() || column.key
		});
	}
	return out;
}

/** Presence checkboxes to store with a view (only the checked ones). */
export function presenceFromFilterValues(
	filters: readonly ManifestListFilter[],
	values: ListFilterValues
): Record<string, boolean> {
	const out: Record<string, boolean> = {};
	for (const filter of filters) {
		if (filter.match === 'presence' && values[filter.key] === true) out[filter.key] = true;
	}
	return out;
}

/**
 * Apply a view's remembered presence checkboxes.
 * Returns the same object when nothing changed.
 */
export function filterValuesWithPresence(
	values: ListFilterValues,
	filters: readonly ManifestListFilter[],
	presence: Readonly<Record<string, boolean>>
): ListFilterValues {
	let changed = false;
	const next: ListFilterValues = { ...values };
	for (const filter of filters) {
		if (filter.match !== 'presence') continue;
		const on = presence[filter.key] === true;
		if (on) {
			if (next[filter.key] !== true) {
				next[filter.key] = true;
				changed = true;
			}
		} else if (filter.key in next) {
			delete next[filter.key];
			changed = true;
		}
	}
	return changed ? next : values;
}
