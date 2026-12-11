/**
 * Saved list views for any list-detail resource.
 * Column paint and boolean chips are pure functions of the manifest plus the
 * view body. The built-in All view is `null` keys — it is not stored.
 * View rows live in the product database; this module does not touch storage.
 */

import type { ListFilterValues } from './listDetailForm';
import type { ManifestListFilter, ManifestResourceColumn } from './manifestResourceCache';
import { columnGate, isFilterableColumn, visibleColumns } from './listTable';

export type ChipTriState = 'any' | 'yes' | 'no';

/** Columns and quick filters the gear form edits. Presence is captured on save. */
export type ListViewDraft = {
	name: string;
	columnKeys: string[];
	quickFilterKeys: string[];
};

/** Body written to `list_views`. `isPublic` is always false in this slice. */
export type ListViewWrite = {
	resource: string;
	name: string;
	columnKeys: string[];
	quickFilterKeys: string[];
	/** Presence checkboxes that were checked. Missing keys mean unchecked. */
	presence: Record<string, boolean>;
};

export type ListViewRecord = ListViewWrite & {
	id: string;
	isPublic: boolean;
};

export type BooleanChipModel = {
	key: string;
	label: string;
	/** The column's include-gate is off, so matching rows were not loaded. */
	disabled: boolean;
	disabledTitle: string | null;
};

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
	if (columnKeys.length === 0) return { ok: false, message: 'Choose at least one column.' };
	const quickFilterKeys = normalizeKeys(body.quickFilterKeys);
	if (!quickFilterKeys) return { ok: false, message: 'Invalid view.' };
	const shown = new Set(columnKeys);
	if (quickFilterKeys.some((key) => !shown.has(key))) {
		return { ok: false, message: 'Quick filters must be columns the view shows.' };
	}
	const presence = normalizePresence(body.presence);
	if (!presence) return { ok: false, message: 'Invalid view.' };
	return { ok: true, value: { resource, name, columnKeys, quickFilterKeys, presence } };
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
		Array.isArray(row.quickFilterKeys) &&
		!!row.presence &&
		typeof row.presence === 'object' &&
		!Array.isArray(row.presence)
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

/** Schema columns the gear can offer. Hierarchy parent keys never paint, so they are omitted. */
export function viewEditorColumns(
	columns: readonly ManifestResourceColumn[],
	hideKeys?: readonly string[]
): ManifestResourceColumn[] {
	const hide = new Set((hideKeys ?? []).filter((key) => typeof key === 'string' && key !== ''));
	return columns.filter((column) => !hide.has(column.key));
}

/**
 * Columns to paint.
 * `columnKeys === null` is All: the same set `visibleColumns` would show.
 * A saved view intersects that set with its keys (unknown keys drop, manifest order stays).
 */
export function columnsForView(
	columns: readonly ManifestResourceColumn[],
	filters: readonly ManifestListFilter[],
	values: ListFilterValues,
	columnKeys: readonly string[] | null,
	options?: { hideKeys?: readonly string[] }
): ManifestResourceColumn[] {
	const visible = visibleColumns(columns, filters, values, options);
	if (columnKeys === null) return visible;
	const allow = new Set(columnKeys);
	return visible.filter((column) => allow.has(column.key));
}

/**
 * Header substring boxes.
 * All (`quickFilterKeys === null`): every non-boolean painted column.
 * A saved view: painted non-boolean columns the view opted into.
 */
export function headerQuickFilterKeys(
	painted: readonly ManifestResourceColumn[],
	quickFilterKeys: readonly string[] | null
): string[] {
	if (quickFilterKeys === null) {
		return painted.filter(isFilterableColumn).map((column) => column.key);
	}
	const wanted = new Set(quickFilterKeys);
	return painted
		.filter((column) => isFilterableColumn(column) && wanted.has(column.key))
		.map((column) => column.key);
}

function chipDisabledTitle(filter: ManifestListFilter | undefined): string {
	const label = filter?.label?.trim() || 'That filter';
	return `${label} is off, so those rows are not in the list`;
}

/**
 * Boolean chips for a saved view, in schema order.
 * All (`columnKeys` or `quickFilterKeys` null) has none.
 * A chip whose include-gate is unchecked is disabled: it cannot see rows the server did not return.
 */
export function booleanChipsForView(
	columns: readonly ManifestResourceColumn[],
	filters: readonly ManifestListFilter[],
	values: ListFilterValues,
	columnKeys: readonly string[] | null,
	quickFilterKeys: readonly string[] | null
): BooleanChipModel[] {
	if (columnKeys === null || quickFilterKeys === null) return [];
	const show = new Set(columnKeys);
	const wanted = new Set(quickFilterKeys);
	const chips: BooleanChipModel[] = [];
	for (const column of columns) {
		if (column.type !== 'boolean' || !show.has(column.key) || !wanted.has(column.key)) continue;
		const gate = columnGate(column, filters);
		const gatedOff = gate !== null && values[gate] !== true;
		const filter = gate ? filters.find((item) => item.key === gate) : undefined;
		chips.push({
			key: column.key,
			label: column.label,
			disabled: gatedOff,
			disabledTitle: gatedOff ? chipDisabledTitle(filter) : null
		});
	}
	return chips;
}

/** Tri-state chip filter over rows already loaded. Disabled chips do not narrow. */
export function filterRowsByChips(
	rows: readonly Record<string, unknown>[],
	chips: readonly { key: string; disabled?: boolean }[],
	state: Readonly<Record<string, ChipTriState | undefined>>
): Record<string, unknown>[] {
	const active = chips.filter((chip) => {
		if (chip.disabled) return false;
		const value = state[chip.key];
		return value === 'yes' || value === 'no';
	});
	if (active.length === 0) return [...rows];
	return rows.filter((row) =>
		active.every((chip) => row[chip.key] === (state[chip.key] === 'yes'))
	);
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
