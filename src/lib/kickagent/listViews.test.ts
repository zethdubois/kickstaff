import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ManifestListFilter, ManifestResourceColumn } from './manifestResourceCache.ts';
import { visibleColumns } from './listTable.ts';
import {
	booleanChipsForView,
	columnsForView,
	filterRowsByChips,
	filterValuesWithPresence,
	headerQuickFilterKeys,
	normalizeListViewWrite,
	presenceFromFilterValues
} from './listViews.ts';

const columns: ManifestResourceColumn[] = [
	{ key: 'number', label: 'Number', type: 'string' },
	{ key: 'name', label: 'Name', type: 'string' },
	{ key: 'includeOnCashFlow', label: 'Cash flow', type: 'boolean' },
	{ key: 'hidden', label: 'Hidden', type: 'boolean' },
	{ key: 'retired', label: 'Retired', type: 'boolean' },
	{ key: 'retiredAt', label: 'Retired on', type: 'datetime' },
	{ key: 'parentNumber', label: 'Parent', type: 'string' }
];

const filters: ManifestListFilter[] = [
	{ key: 'type', flag: '--type', type: 'string', match: 'exact', label: 'Type' },
	{ key: 'includeHidden', flag: '--hidden', type: 'boolean', match: 'presence', label: 'Include hidden' },
	{ key: 'includeRetired', flag: '--retired', type: 'boolean', match: 'presence', label: 'Include retired' }
];

const hideParent = { hideKeys: ['parentNumber'] };

describe('columnsForView', () => {
	it('All matches the columns the table shows today', () => {
		assert.deepEqual(
			columnsForView(columns, filters, {}, null, hideParent).map((column) => column.key),
			visibleColumns(columns, filters, {}, hideParent).map((column) => column.key)
		);
		assert.deepEqual(
			columnsForView(columns, filters, { includeHidden: true }, null, hideParent).map(
				(column) => column.key
			),
			['number', 'name', 'includeOnCashFlow', 'hidden']
		);
	});

	it('intersects view keys, drops unknown keys, and keeps manifest order', () => {
		assert.deepEqual(
			columnsForView(
				columns,
				filters,
				{ includeHidden: true },
				['includeOnCashFlow', 'missing', 'number', 'hidden'],
				hideParent
			).map((column) => column.key),
			['number', 'includeOnCashFlow', 'hidden']
		);
	});

	it('still hides gated columns and the hierarchy parent column', () => {
		assert.deepEqual(
			columnsForView(
				columns,
				filters,
				{},
				['name', 'hidden', 'parentNumber', 'retired'],
				hideParent
			).map((column) => column.key),
			['name']
		);
	});
});

describe('quick filter selection', () => {
	const painted = columnsForView(columns, filters, { includeHidden: true, includeRetired: true }, [
		'name',
		'includeOnCashFlow',
		'hidden',
		'retiredAt'
	]);

	it('All puts a header box on every non-boolean column and adds no chips', () => {
		assert.deepEqual(
			headerQuickFilterKeys(columnsForView(columns, filters, {}, null, hideParent), null),
			['number', 'name']
		);
		assert.deepEqual(booleanChipsForView(columns, filters, {}, null, null), []);
	});

	it('a saved view limits header boxes and boolean chips to opted-in columns', () => {
		assert.deepEqual(headerQuickFilterKeys(painted, ['name', 'includeOnCashFlow', 'hidden']), [
			'name'
		]);
		assert.deepEqual(
			booleanChipsForView(
				columns,
				filters,
				{ includeHidden: true },
				['name', 'includeOnCashFlow', 'hidden', 'retired'],
				['includeOnCashFlow', 'hidden', 'name']
			).map((chip) => chip.key),
			['includeOnCashFlow', 'hidden']
		);
	});

	it('disables Hidden and Retired chips while their include filters are off', () => {
		const chips = booleanChipsForView(
			columns,
			filters,
			{},
			['hidden', 'retired', 'includeOnCashFlow'],
			['hidden', 'retired', 'includeOnCashFlow']
		);
		const hidden = chips.find((chip) => chip.key === 'hidden');
		const retired = chips.find((chip) => chip.key === 'retired');
		const cash = chips.find((chip) => chip.key === 'includeOnCashFlow');
		assert.equal(hidden?.disabled, true);
		assert.equal(hidden?.disabledTitle, 'Include hidden is off, so those rows are not in the list');
		assert.equal(retired?.disabled, true);
		assert.equal(retired?.disabledTitle, 'Include retired is off, so those rows are not in the list');
		assert.equal(cash?.disabled, false);
		assert.equal(cash?.disabledTitle, null);

		const enabled = booleanChipsForView(
			columns,
			filters,
			{ includeHidden: true, includeRetired: true },
			['hidden', 'retired'],
			['hidden', 'retired']
		);
		assert.equal(enabled.every((chip) => !chip.disabled), true);
	});
});

describe('filterRowsByChips', () => {
	const rows = [
		{ name: 'A', includeOnCashFlow: true, hidden: false },
		{ name: 'B', includeOnCashFlow: false, hidden: true },
		{ name: 'C', includeOnCashFlow: true, hidden: null }
	];

	it('filters loaded rows yes/no and ignores any and disabled chips', () => {
		const chips = [
			{ key: 'includeOnCashFlow', disabled: false },
			{ key: 'hidden', disabled: true }
		];
		assert.deepEqual(
			filterRowsByChips(rows, chips, { includeOnCashFlow: 'yes', hidden: 'yes' }).map(
				(row) => row.name
			),
			['A', 'C']
		);
		assert.deepEqual(
			filterRowsByChips(rows, chips, { includeOnCashFlow: 'no' }).map((row) => row.name),
			['B']
		);
		assert.equal(filterRowsByChips(rows, chips, { includeOnCashFlow: 'any' }).length, 3);
		assert.equal(filterRowsByChips(rows, [], { includeOnCashFlow: 'yes' }).length, 3);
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
	it('keeps a named column subset and drops duplicate keys', () => {
		const result = normalizeListViewWrite({
			resource: 'gl',
			name: '  Cash  ',
			columnKeys: ['number', 'number', 'includeOnCashFlow'],
			quickFilterKeys: ['includeOnCashFlow'],
			presence: { includeHidden: false, includeRetired: true }
		});
		assert.equal(result.ok, true);
		if (!result.ok) return;
		assert.equal(result.value.name, 'Cash');
		assert.deepEqual(result.value.columnKeys, ['number', 'includeOnCashFlow']);
		assert.deepEqual(result.value.presence, { includeRetired: true });
	});

	it('rejects All, empty columns, and quick filters outside the view', () => {
		const all = normalizeListViewWrite({
			resource: 'gl',
			name: 'All',
			columnKeys: ['name'],
			quickFilterKeys: []
		});
		assert.equal(all.ok, false);
		const empty = normalizeListViewWrite({
			resource: 'gl',
			name: 'X',
			columnKeys: [],
			quickFilterKeys: []
		});
		assert.equal(empty.ok, false);
		const outside = normalizeListViewWrite({
			resource: 'gl',
			name: 'X',
			columnKeys: ['name'],
			quickFilterKeys: ['hidden']
		});
		assert.equal(outside.ok, false);
		if (!outside.ok) assert.match(outside.message, /Quick filters/);
	});
});
