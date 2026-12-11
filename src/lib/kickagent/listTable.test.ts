import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	columnGate,
	compareCell,
	effectiveSort,
	filterRows,
	findHierarchyParentRow,
	hierarchyJumpTitle,
	nextSort,
	resolveHierarchyLabelKey,
	resolveHierarchyParentKey,
	resolveHierarchyRefKey,
	rowHasParent,
	sortRows,
	visibleColumns
} from './listTable.ts';
import type { ManifestListFilter, ManifestResourceColumn } from './manifestResourceCache.ts';

const columns: ManifestResourceColumn[] = [
	{ key: 'number', label: 'Number', type: 'string' },
	{ key: 'name', label: 'Name', type: 'string' },
	{ key: 'balance', label: 'Balance', type: 'money-dollars' },
	{ key: 'hidden', label: 'Hidden', type: 'boolean' },
	{ key: 'retiredAt', label: 'Retired', type: 'datetime' }
];

const filters: ManifestListFilter[] = [
	{ key: 'type', flag: '--type', type: 'string', match: 'exact', label: 'Type' },
	{ key: 'includeHidden', flag: '--hidden', type: 'boolean', match: 'presence', label: 'Include hidden' },
	{ key: 'includeRetired', flag: '--retired', type: 'boolean', match: 'presence', label: 'Include retired' }
];

describe('sort', () => {
	it('defaults to the first column ascending', () => {
		assert.deepEqual(effectiveSort(columns, null), { key: 'number', dir: 'asc' });
		assert.equal(effectiveSort([], null), null);
	});

	it('ignores a saved sort whose column is not shown', () => {
		assert.deepEqual(effectiveSort(columns.slice(0, 2), { key: 'retiredAt', dir: 'desc' }), {
			key: 'number',
			dir: 'asc'
		});
	});

	it('clicking cycles asc/desc and returns null for the default', () => {
		// default → first column flips to desc
		assert.deepEqual(nextSort(columns, null, 'number'), { key: 'number', dir: 'desc' });
		// desc → back to default (nothing to save)
		assert.equal(nextSort(columns, { key: 'number', dir: 'desc' }, 'number'), null);
		// other column starts ascending, then flips
		assert.deepEqual(nextSort(columns, null, 'name'), { key: 'name', dir: 'asc' });
		assert.deepEqual(nextSort(columns, { key: 'name', dir: 'asc' }, 'name'), {
			key: 'name',
			dir: 'desc'
		});
	});

	it('sorts numerically for numeric types, naturally for strings, blanks last both ways', () => {
		const rows = [
			{ number: '1000', balance: '5' },
			{ number: '200', balance: null },
			{ number: '30', balance: '120' }
		];
		assert.deepEqual(
			sortRows(rows, columns, { key: 'number', dir: 'asc' }).map((r) => r.number),
			['30', '200', '1000']
		);
		assert.deepEqual(
			sortRows(rows, columns, { key: 'balance', dir: 'asc' }).map((r) => r.number),
			['1000', '30', '200']
		);
		assert.deepEqual(
			sortRows(rows, columns, { key: 'balance', dir: 'desc' }).map((r) => r.number),
			['30', '1000', '200']
		);
	});

	it('compareCell handles dates', () => {
		assert.ok(compareCell('datetime', '2026-01-01T00:00:00Z', '2026-02-01T00:00:00Z') < 0);
	});
});

describe('filterRows', () => {
	const rows = [
		{ number: '1000', name: 'Cash Operating', hidden: false },
		{ number: '2000', name: 'Accounts Payable', hidden: true },
		{ number: '3000', name: null, hidden: false }
	];

	it('substring, case-insensitive, all filters must match', () => {
		assert.equal(filterRows(rows, columns, { name: 'cash' }).length, 1);
		assert.equal(filterRows(rows, columns, { name: 'a', number: '2' }).length, 1);
		assert.equal(filterRows(rows, columns, { name: '  ' }).length, 3);
	});

	it('filters boolean columns on yes/no and ignores columns not in the list', () => {
		assert.equal(filterRows(rows, columns, { hidden: 'yes' }).length, 1);
		assert.equal(filterRows(rows, columns, { hidden: 'no' }).length, 2);
		assert.equal(filterRows(rows, columns, { hidden: 'maybe' }).length, 3);
		assert.equal(filterRows(rows, columns.slice(0, 2), { balance: 'x' }).length, 3);
	});
});

describe('column visibility', () => {
	it('gates hidden/retiredAt by the include checkboxes (interim convention)', () => {
		assert.equal(columnGate(columns[3]!, filters), 'includeHidden');
		assert.equal(columnGate(columns[4]!, filters), 'includeRetired');
		assert.equal(columnGate(columns[0]!, filters), null);
		assert.deepEqual(
			visibleColumns(columns, filters, {}).map((c) => c.key),
			['number', 'name', 'balance']
		);
		assert.deepEqual(
			visibleColumns(columns, filters, { includeRetired: true }).map((c) => c.key),
			['number', 'name', 'balance', 'retiredAt']
		);
		assert.deepEqual(
			visibleColumns(columns, filters, { includeHidden: true, includeRetired: true }).map(
				(c) => c.key
			),
			['number', 'name', 'balance', 'hidden', 'retiredAt']
		);
	});

	it('publisher visibleWhen wins over the convention', () => {
		const custom: ManifestResourceColumn[] = [
			{ key: 'name', label: 'Name', type: 'string' },
			{ key: 'note', label: 'Note', type: 'string', visibleWhen: 'includeHidden' }
		];
		assert.deepEqual(
			visibleColumns(custom, filters, {}).map((c) => c.key),
			['name']
		);
		assert.deepEqual(
			visibleColumns(custom, filters, { includeHidden: true }).map((c) => c.key),
			['name', 'note']
		);
	});

	it('hideKeys drops hierarchy parent columns from the painted list', () => {
		const withParent = [
			...columns,
			{ key: 'parentNumber', label: 'Parent', type: 'string' as const }
		];
		assert.deepEqual(
			visibleColumns(withParent, filters, { includeHidden: true }, {
				hideKeys: ['parentNumber']
			}).map((c) => c.key),
			['number', 'name', 'balance', 'hidden']
		);
	});
});

describe('hierarchy paint keys', () => {
	const hierarchyColumns: ManifestResourceColumn[] = [
		{ key: 'number', label: 'Number', type: 'string' },
		{ key: 'name', label: 'Name', type: 'string' },
		{ key: 'parentNumber', label: 'Parent', type: 'string' },
		{ key: 'offsetNumber', label: 'Offset', type: 'string' }
	];

	it('detects parentNumber by /^parent/i convention', () => {
		assert.equal(resolveHierarchyParentKey(hierarchyColumns), 'parentNumber');
		assert.equal(resolveHierarchyParentKey(columns), null);
	});

	it('prefers list.hierarchy.parentKey when it is a column', () => {
		assert.equal(
			resolveHierarchyParentKey(hierarchyColumns, { parentKey: 'parentNumber' }),
			'parentNumber'
		);
		// Hint that is not a list column falls through to convention.
		assert.equal(
			resolveHierarchyParentKey(hierarchyColumns, { parentKey: 'missing' }),
			'parentNumber'
		);
	});

	it('resolves label key from titleKey / name / hint', () => {
		assert.equal(
			resolveHierarchyLabelKey(hierarchyColumns, { titleKey: 'name' }),
			'name'
		);
		assert.equal(
			resolveHierarchyLabelKey(hierarchyColumns, {
				hint: { parentKey: 'parentNumber', labelKey: 'number' },
				titleKey: 'name'
			}),
			'number'
		);
		assert.equal(resolveHierarchyLabelKey([{ key: 'title', label: 'Title', type: 'string' }]), 'title');
	});

	it('rowHasParent is true only for a non-empty parent value', () => {
		assert.equal(rowHasParent({ parentNumber: '1700' }, 'parentNumber'), true);
		assert.equal(rowHasParent({ parentNumber: '' }, 'parentNumber'), false);
		assert.equal(rowHasParent({ parentNumber: null }, 'parentNumber'), false);
		assert.equal(rowHasParent({}, 'parentNumber'), false);
	});

	it('header filter still matches the raw name without the child mark', () => {
		const rows = [
			{ number: '1700', name: 'BUILDING ASSETS', parentNumber: null },
			{ number: '1730', name: 'Building Improvements', parentNumber: '1700' }
		];
		const withParent = [...columns, { key: 'parentNumber', label: 'Parent', type: 'string' as const }];
		assert.equal(filterRows(rows, withParent, { name: 'Building Improvements' }).length, 1);
		assert.equal(filterRows(rows, withParent, { name: '↳' }).length, 0);
	});

	it('resolves refKey: parentNumber→number, parentId→id/primaryKey, hint wins', () => {
		assert.equal(resolveHierarchyRefKey(hierarchyColumns, 'parentNumber'), 'number');
		assert.equal(
			resolveHierarchyRefKey(
				[
					{ key: 'id', label: 'Id', type: 'string' },
					{ key: 'parentId', label: 'Parent', type: 'string' }
				],
				'parentId',
				{ primaryKey: 'id' }
			),
			'id'
		);
		assert.equal(
			resolveHierarchyRefKey(hierarchyColumns, 'parentNumber', {
				hint: { parentKey: 'parentNumber', refKey: 'name' }
			}),
			'name'
		);
	});

	it('findHierarchyParentRow matches parent value to ref column', () => {
		const rows = [
			{ number: '1700', name: 'BUILDING ASSETS', parentNumber: null },
			{ number: '1730', name: 'Building Improvements', parentNumber: '1700' }
		];
		assert.equal(findHierarchyParentRow(rows, '1700', 'number')?.number, '1700');
		assert.equal(findHierarchyParentRow(rows, '9999', 'number'), undefined);
		assert.equal(findHierarchyParentRow(rows, '', 'number'), undefined);
	});

	it('hierarchyJumpTitle reports jump vs missing parent', () => {
		assert.equal(hierarchyJumpTitle('1700', true), 'Jump to parent 1700');
		assert.equal(hierarchyJumpTitle('1700', false), 'Parent 1700 not in this list');
		assert.equal(hierarchyJumpTitle(null, false), 'Jump to parent');
	});
});
