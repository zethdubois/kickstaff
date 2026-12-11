import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ManifestListFilter, ManifestResourceColumn } from './manifestResourceCache.ts';
import { visibleColumns } from './listTable.ts';
import {
	columnBarFiltersForView,
	columnBarChecked,
	columnsForView,
	filterValuesWithPresence,
	headerFilterControl,
	normalizeListViewWrite,
	presenceDisplayLabel,
	presenceFromFilterValues,
	viewEditorColumns
} from './listViews.ts';

const columns: ManifestResourceColumn[] = [
	{ key: 'number', label: 'Number', type: 'string' },
	{ key: 'name', label: 'Name', type: 'string' },
	{ key: 'accountType', label: 'Type', type: 'string' },
	{ key: 'includeOnCashFlow', label: 'Cash flow', type: 'boolean' },
	{ key: 'hidden', label: 'Hidden', type: 'boolean' },
	{ key: 'retired', label: 'Retired', type: 'boolean' },
	{ key: 'retiredAt', label: 'Retired on', type: 'datetime' },
	{ key: 'parentNumber', label: 'Parent', type: 'string' }
];

const filters: ManifestListFilter[] = [
	{ key: 'accountType', flag: '--type', type: 'string', match: 'exact', label: 'Type' },
	{ key: 'includeHidden', flag: '--hidden', type: 'boolean', match: 'presence', label: 'Include hidden' },
	{ key: 'includeRetired', flag: '--retired', type: 'boolean', match: 'presence', label: 'Include retired' }
];

const hideParent = { hideKeys: ['parentNumber'] };
const parentOffOnAll = { hiddenOnAll: ['parentNumber'] };

describe('presenceDisplayLabel', () => {
	it('strips a leading Include and capitalizes the remainder', () => {
		assert.equal(presenceDisplayLabel('Include hidden'), 'Hidden');
		assert.equal(presenceDisplayLabel('Include retired'), 'Retired');
		assert.equal(presenceDisplayLabel('  include  retired '), 'Retired');
		assert.equal(presenceDisplayLabel('Type'), 'Type');
		assert.equal(presenceDisplayLabel('Hidden'), 'Hidden');
	});
});

describe('columnsForView', () => {
	it('All shows every column the table can show, and a header filter does not hide one', () => {
		assert.deepEqual(
			columnsForView(columns, filters, {}, null, parentOffOnAll).map((column) => column.key),
			visibleColumns(columns, filters, {}, hideParent).map((column) => column.key)
		);
		assert.deepEqual(
			columnsForView(columns, filters, { includeHidden: true }, null, parentOffOnAll).map(
				(column) => column.key
			),
			['number', 'name', 'accountType', 'includeOnCashFlow', 'hidden']
		);
	});

	it('a visible set drops unknown keys, keeps manifest order, and can show the parent column', () => {
		assert.deepEqual(
			columnsForView(
				columns,
				filters,
				{ includeHidden: true },
				['includeOnCashFlow', 'missing', 'number', 'hidden']
			).map((column) => column.key),
			['number', 'accountType', 'includeOnCashFlow', 'hidden']
		);
		assert.deepEqual(
			columnsForView(columns, filters, {}, ['name', 'hidden', 'parentNumber', 'retired']).map(
				(column) => column.key
			),
			['name', 'accountType', 'parentNumber']
		);
	});

	it('Visibility is the only display switch, so a column-filter-bar member stays off when not listed', () => {
		assert.deepEqual(
			columnsForView(columns, filters, {}, ['name', 'number']).map((column) => column.key),
			['number', 'name', 'accountType']
		);
		assert.deepEqual(
			columnsForView(columns, filters, {}, ['name']).map((column) => column.key),
			['name', 'accountType']
		);
		assert.equal(
			columnsForView(columns, filters, {}, null, parentOffOnAll)
				.map((column) => column.key)
				.includes('parentNumber'),
			false
		);
		assert.deepEqual(
			columnsForView(columns, filters, {}, ['name', 'parentNumber']).map((column) => column.key),
			['name', 'accountType', 'parentNumber']
		);
	});

	it('server-filter columns stay on the list and off the gear', () => {
		assert.deepEqual(
			viewEditorColumns(columns, filters).map((column) => column.key),
			['number', 'name', 'includeOnCashFlow', 'parentNumber']
		);
		assert.deepEqual(
			columnsForView(columns, filters, { includeHidden: true, includeRetired: true }, ['name']).map(
				(column) => column.key
			),
			['name', 'accountType', 'hidden', 'retired', 'retiredAt']
		);
	});
});

describe('header widgets', () => {
	it('every column gets a widget by type, with no opt-in', () => {
		const name = columns.find((column) => column.key === 'name');
		const cash = columns.find((column) => column.key === 'includeOnCashFlow');
		const hidden = columns.find((column) => column.key === 'hidden');
		const when = columns.find((column) => column.key === 'retiredAt');
		assert.ok(name && cash && hidden && when);
		assert.equal(headerFilterControl(name), 'text');
		assert.equal(headerFilterControl(cash), 'boolean');
		assert.equal(headerFilterControl(hidden), 'boolean');
		assert.equal(headerFilterControl(when), 'text');
	});
});

describe('column filter bar', () => {
	it('All and an empty membership put nothing on the bar', () => {
		assert.deepEqual(columnBarFiltersForView(columns, filters, null), []);
		assert.deepEqual(columnBarFiltersForView(columns, filters, []), []);
	});

	it('a display toggle shows or hides a bar column and leaves server filters alone', () => {
		const hidden = columnsForView(columns, filters, {}, null, {
			displayToggles: { includeOnCashFlow: false, accountType: false }
		}).map((column) => column.key);
		assert.equal(hidden.includes('includeOnCashFlow'), false);
		assert.equal(hidden.includes('accountType'), true);
		assert.equal(
			columnBarChecked('includeOnCashFlow', null, [], { includeOnCashFlow: false }),
			false
		);
		assert.equal(columnBarChecked('number', null, [], {}), true);
	});

	it('lists opted-in columns in manifest order and skips server-filter columns', () => {
		const bar = columnBarFiltersForView(columns, filters, [
			'includeOnCashFlow',
			'number',
			'hidden',
			'accountType',
			'missing'
		]);
		assert.deepEqual(
			bar.map((item) => item.key),
			['number', 'includeOnCashFlow']
		);
	});
});

describe('presence memory', () => {
	it('stores checked include boxes and restores them without touching other filters', () => {
		const presence = presenceFromFilterValues(filters, {
			includeHidden: true,
			includeRetired: false,
			type: 'Asset'
		});
		assert.deepEqual(presence, { includeHidden: true });
		assert.deepEqual(
			filterValuesWithPresence({ type: 'Asset', includeRetired: true }, filters, presence),
			{ type: 'Asset', includeHidden: true }
		);
		const same = { includeHidden: true, type: 'Asset' };
		assert.equal(filterValuesWithPresence(same, filters, presence), same);
	});
});

describe('normalizeListViewWrite', () => {
	it('keeps visibility keys and column-filter keys independently and drops duplicates', () => {
		const result = normalizeListViewWrite({
			resource: 'gl',
			name: '  Cash  ',
			columnKeys: ['number', 'number', 'includeOnCashFlow'],
			columnFilterKeys: ['name', 'name'],
			presence: { includeHidden: false, includeRetired: true },
			isPublic: true
		});
		assert.equal(result.ok, true);
		if (!result.ok) return;
		assert.equal(result.value.name, 'Cash');
		assert.deepEqual(result.value.columnKeys, ['number', 'includeOnCashFlow']);
		assert.deepEqual(result.value.columnFilterKeys, ['name']);
		assert.deepEqual(result.value.presence, { includeRetired: true });
		assert.equal(result.value.isPublic, true);
	});

	it('allows an empty visible set and rejects the built-in All name', () => {
		const empty = normalizeListViewWrite({
			resource: 'gl',
			name: 'X',
			columnKeys: [],
			columnFilterKeys: ['includeOnCashFlow'],
			isPublic: false
		});
		assert.equal(empty.ok, true);
		if (empty.ok) {
			assert.deepEqual(empty.value.columnFilterKeys, ['includeOnCashFlow']);
			assert.equal(empty.value.isPublic, false);
		}
		const all = normalizeListViewWrite({
			resource: 'gl',
			name: 'All',
			columnKeys: ['name'],
			columnFilterKeys: [],
			isPublic: false
		});
		assert.equal(all.ok, false);
		if (!all.ok) assert.match(all.message, /All/);
		const missingPublic = normalizeListViewWrite({
			resource: 'gl',
			name: 'X',
			columnKeys: ['name'],
			columnFilterKeys: []
		});
		assert.equal(missingPublic.ok, false);
	});
});
