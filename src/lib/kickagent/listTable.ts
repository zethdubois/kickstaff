/**
 * Generic list table helpers: sort, header filters, column visibility,
 * and optional parent/child hierarchy paint.
 * No resource-name constants — everything comes from manifest columns/filters.
 */

import { formatPresentationCell } from './formatPresentationCell';
import type { ListFilterValues } from './listDetailForm';
import type { ListSort } from './listPrefs';
import type { ManifestListFilter, ManifestResourceColumn } from './manifestResourceCache';

type Row = Record<string, unknown>;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

const NUMERIC_TYPES = new Set(['integer', 'number', 'money-dollars', 'percent-bps']);
const DATE_TYPES = new Set(['datetime', 'date']);

/**
 * Child hierarchy affordance glyph. Display-only for filter/sort haystacks —
 * those use the raw cell value. The list paints it as a jump-to-parent control.
 */
export const HIERARCHY_CHILD_MARK = '↳';

/** Optional publisher hint: `list.hierarchy` when present. */
export type ListHierarchyHint = {
	parentKey: string;
	labelKey?: string;
	/** Column on the parent row that `row[parentKey]` matches (`number`, `id`, …). */
	refKey?: string;
};

/** Column key looks like a parent pointer (`parentNumber`, `parentId`, …). */
function looksLikeParentKey(key: string): boolean {
	return /^parent/i.test(key);
}

/** `parentNumber` → `number`, `parentId` → `id`. */
function stripParentPrefix(key: string): string | null {
	const match = /^parent(.+)$/i.exec(key);
	const rest = match?.[1];
	if (!rest) return null;
	return rest.charAt(0).toLowerCase() + rest.slice(1);
}

/** Substring header filters skip boolean columns (those use yes / any / no). */
export function isFilterableColumn(column: ManifestResourceColumn): boolean {
	return column.type !== 'boolean';
}

/** The sort in effect: the saved one if its column is still shown, else first column ascending. */
export function effectiveSort(
	columns: readonly ManifestResourceColumn[],
	sort: ListSort | null
): ListSort | null {
	const first = columns[0];
	if (!first) return null;
	if (sort && columns.some((c) => c.key === sort.key)) return sort;
	return { key: first.key, dir: 'asc' };
}

/**
 * Next sort after clicking a column label. Same column flips direction; another column starts
 * ascending. Returns `null` when the result is the default (first column ascending), so
 * nothing is saved for it.
 */
export function nextSort(
	columns: readonly ManifestResourceColumn[],
	current: ListSort | null,
	key: string
): ListSort | null {
	const active = effectiveSort(columns, current);
	const next: ListSort =
		active?.key === key
			? { key, dir: active.dir === 'asc' ? 'desc' : 'asc' }
			: { key, dir: 'asc' };
	const first = columns[0];
	if (first && next.key === first.key && next.dir === 'asc') return null;
	return next;
}

function isBlank(value: unknown): boolean {
	return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

/** Compare two non-blank values for one column type. */
export function compareCell(type: string, a: unknown, b: unknown): number {
	if (NUMERIC_TYPES.has(type)) {
		const x = Number(a);
		const y = Number(b);
		if (Number.isFinite(x) && Number.isFinite(y)) return x - y;
	} else if (DATE_TYPES.has(type)) {
		const x = Date.parse(String(a));
		const y = Date.parse(String(b));
		if (Number.isFinite(x) && Number.isFinite(y)) return x - y;
	} else if (type === 'boolean') {
		return Number(a === true) - Number(b === true);
	}
	return collator.compare(String(a), String(b));
}

/** Stable sort. Blank values always sort last, in either direction. */
export function sortRows(
	rows: readonly Row[],
	columns: readonly ManifestResourceColumn[],
	sort: ListSort | null
): Row[] {
	const column = sort ? columns.find((c) => c.key === sort.key) : undefined;
	if (!sort || !column) return [...rows];
	const sign = sort.dir === 'asc' ? 1 : -1;
	return [...rows].sort((ra, rb) => {
		const a = ra[column.key];
		const b = rb[column.key];
		const aBlank = isBlank(a);
		const bBlank = isBlank(b);
		if (aBlank || bBlank) return aBlank === bBlank ? 0 : aBlank ? 1 : -1;
		return sign * compareCell(column.type, a, b);
	});
}

function haystack(value: unknown, column: ManifestResourceColumn): string {
	if (isBlank(value)) return '';
	return `${String(value)}\n${formatPresentationCell(value, column.type)}`.toLowerCase();
}

/** `yes` / `true` and `no` / `false`. Anything else is not a boolean filter. */
function booleanNeedle(needle: string): boolean | null {
	if (needle === 'yes' || needle === 'true' || needle === 'y') return true;
	if (needle === 'no' || needle === 'false' || needle === 'n') return false;
	return null;
}

/**
 * Header filter: every active column filter must match. Loaded rows only.
 * Text columns match a case-insensitive substring of the raw or displayed value.
 * Boolean columns match yes/no. Filters for columns not in `columns` are ignored.
 */
export function filterRows(
	rows: readonly Row[],
	columns: readonly ManifestResourceColumn[],
	columnFilters: Readonly<Record<string, string>>
): Row[] {
	const active = columns
		.map((column) => ({
			column,
			needle: (columnFilters[column.key] ?? '').trim().toLowerCase()
		}))
		.filter((entry) => entry.needle !== '');
	if (active.length === 0) return [...rows];
	return rows.filter((row) =>
		active.every(({ column, needle }) => {
			if (column.type === 'boolean') {
				const want = booleanNeedle(needle);
				if (want === null) return true;
				return (row[column.key] === true) === want;
			}
			if (!isFilterableColumn(column)) return true;
			return haystack(row[column.key], column).includes(needle);
		})
	);
}

/**
 * The presence filter key (`includeHidden`) that gates a column, or `null`.
 * Prefers the publisher's `column.visibleWhen`. Interim until publishers set it: a presence
 * filter `include<Name>` gates any column whose key starts with `<name>` (`hidden`, `retiredAt`).
 */
export function columnGate(
	column: ManifestResourceColumn,
	filters: readonly ManifestListFilter[]
): string | null {
	if (column.visibleWhen) return column.visibleWhen;
	const key = column.key.toLowerCase();
	for (const filter of filters) {
		if (filter.match !== 'presence') continue;
		const match = /^include(.+)$/i.exec(filter.key);
		const name = match?.[1]?.toLowerCase();
		if (name && name.length >= 3 && key.startsWith(name)) return filter.key;
	}
	return null;
}

/** Columns to show: gated columns appear only while their include filter is checked. */
export function visibleColumns(
	columns: readonly ManifestResourceColumn[],
	filters: readonly ManifestListFilter[],
	values: ListFilterValues,
	options?: { hideKeys?: readonly string[] }
): ManifestResourceColumn[] {
	const hide = new Set(
		(options?.hideKeys ?? []).filter((key) => typeof key === 'string' && key !== '')
	);
	return columns.filter((column) => {
		if (hide.has(column.key)) return false;
		const gate = columnGate(column, filters);
		return gate === null || values[gate] === true;
	});
}

/**
 * Parent-link field for hierarchy paint / jump (any list-detail resource).
 *
 * 1. Prefer `list.hierarchy.parentKey` when the publisher sets it and that key
 *    is a list column.
 * 2. Else the first list column whose key matches `/^parent/i`
 *    (`parentNumber`, `parentId`, `parentCode`, …).
 *
 * Resolve against the full list schema (before hiding the parent column).
 * Resources with no such column get no hierarchy paint.
 */
export function resolveHierarchyParentKey(
	columns: readonly ManifestResourceColumn[],
	hint?: ListHierarchyHint | null
): string | null {
	const hinted = hint?.parentKey?.trim();
	if (hinted && columns.some((c) => c.key === hinted)) return hinted;
	const found = columns.find((c) => looksLikeParentKey(c.key));
	return found?.key ?? null;
}

/**
 * Label/name column that shows the child jump control.
 *
 * Prefer `list.hierarchy.labelKey`, then detail `titleKey`, then a `name`
 * column, then the first non-parent string column.
 */
export function resolveHierarchyLabelKey(
	columns: readonly ManifestResourceColumn[],
	options?: {
		hint?: ListHierarchyHint | null;
		titleKey?: string | null;
	}
): string | null {
	const candidates = [
		options?.hint?.labelKey?.trim(),
		options?.titleKey?.trim(),
		columns.some((c) => c.key === 'name') ? 'name' : undefined
	];
	for (const key of candidates) {
		if (key && columns.some((c) => c.key === key)) return key;
	}
	const fallback = columns.find(
		(c) => c.type === 'string' && !looksLikeParentKey(c.key)
	);
	return fallback?.key ?? null;
}

/**
 * Column on the parent row that `row[parentKey]` must match.
 *
 * 1. `list.hierarchy.refKey` when that column exists.
 * 2. Strip `parent` prefix: `parentNumber` → `number`, `parentId` → `id`.
 * 3. Else `primaryKey` when `parentId`-style or no better match.
 */
export function resolveHierarchyRefKey(
	columns: readonly ManifestResourceColumn[],
	parentKey: string,
	options?: {
		hint?: ListHierarchyHint | null;
		primaryKey?: string | null;
	}
): string | null {
	const hinted = options?.hint?.refKey?.trim();
	if (hinted && columns.some((c) => c.key === hinted)) return hinted;

	const stripped = stripParentPrefix(parentKey);
	if (stripped && columns.some((c) => c.key === stripped)) return stripped;

	const primary = options?.primaryKey?.trim();
	if (primary && columns.some((c) => c.key === primary)) return primary;
	if (stripped === 'id' && primary) return primary;
	return stripped;
}

/** True when the row's parent field is non-empty (this row is a child). */
export function rowHasParent(row: Row, parentKey: string): boolean {
	return !isBlank(row[parentKey]);
}

/**
 * Find the parent row in a (usually displayed) row list by matching
 * `parentValue` to `row[refKey]`.
 */
export function findHierarchyParentRow(
	rows: readonly Row[],
	parentValue: unknown,
	refKey: string
): Row | undefined {
	if (isBlank(parentValue)) return undefined;
	const needle = String(parentValue).trim();
	return rows.find((row) => {
		const value = row[refKey];
		return !isBlank(value) && String(value).trim() === needle;
	});
}

/** Tooltip / title for the child jump control. */
export function hierarchyJumpTitle(
	parentValue: unknown,
	parentPresent: boolean
): string {
	const id = isBlank(parentValue) ? '' : String(parentValue).trim();
	if (!id) return 'Jump to parent';
	return parentPresent ? `Jump to parent ${id}` : `Parent ${id} not in this list`;
}
