import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	parseManifestCommandList,
	structuralActionsForResource,
	type ManifestCommandParam
} from './manifestCommandCache.ts';
import { buildStructuralParamArgs } from './structuralParams.ts';

const numberParam: ManifestCommandParam = {
	name: 'number',
	label: 'Number',
	flag: '--number',
	type: 'string',
	required: true
};
const parentParam: ManifestCommandParam = {
	name: 'parentNumber',
	label: 'Parent',
	flag: '--parent',
	type: 'string',
	required: false,
	clearValue: 'none'
};
const hiddenParam: ManifestCommandParam = {
	name: 'hidden',
	label: 'Hidden',
	flag: '--hidden',
	type: 'boolean',
	required: false
};

describe('buildStructuralParamArgs', () => {
	const params = [numberParam, parentParam, hiddenParam];

	it('blocks while a required field is empty and sends clearValue for a blank optional', () => {
		const missing = buildStructuralParamArgs(params, {}, new Set());
		assert.equal(missing.ok, false);
		if (!missing.ok) assert.equal(missing.missing, 'Number');

		const built = buildStructuralParamArgs(params, { number: '1999' }, new Set());
		assert.deepEqual(built, { ok: true, args: ['--number', '1999', '--parent', 'none'] });
	});

	it('omits an untouched boolean and sends false once the user clears it', () => {
		const untouched = buildStructuralParamArgs(
			params,
			{ number: '1999', parentNumber: '1000' },
			new Set()
		);
		assert.deepEqual(untouched, { ok: true, args: ['--number', '1999', '--parent', '1000'] });

		const cleared = buildStructuralParamArgs(
			params,
			{ number: '1999', parentNumber: '1000', hidden: false },
			new Set(['hidden'])
		);
		assert.deepEqual(cleared, {
			ok: true,
			args: ['--number', '1999', '--parent', '1000', '--hidden', 'false']
		});
	});
});

describe('structuralActionsForResource', () => {
	it('keeps structural commands that publish params and skips ones with none', () => {
		const commands = parseManifestCommandList([
			{
				name: 'gl-import',
				label: 'Import',
				description: 'Import',
				category: 'Kickagent',
				execution: 'remote',
				role: 'structural'
			},
			{
				name: 'gl-list',
				label: 'List accounts',
				description: 'List',
				category: 'Kickagent',
				execution: 'remote',
				role: 'query'
			},
			{
				name: 'gl-create',
				label: 'Create account',
				description: 'Add',
				category: 'Kickagent',
				execution: 'remote',
				role: 'structural',
				params: [numberParam]
			},
			{
				name: 'sites-list',
				description: '',
				category: 'Kickagent',
				execution: 'remote',
				role: 'query'
			},
			{ name: 'bad', category: 'Kickagent', execution: 'nope' }
		]);
		assert.deepEqual(
			structuralActionsForResource(commands, 'gl').map((command) => command.name),
			['gl-create']
		);
		assert.deepEqual(structuralActionsForResource(commands, 'sites'), []);
	});

	it('keeps a file param and drops an unknown param type', () => {
		const commands = parseManifestCommandList([
			{
				name: 'gl-import',
				label: 'Import',
				description: 'Import',
				category: 'Kickagent',
				execution: 'remote',
				role: 'structural',
				params: [
					{ name: 'csv', label: 'CSV', flag: '--csv', type: 'file', required: true },
					{ name: 'bogus', label: 'Bogus', flag: '--bogus', type: 'path', required: true }
				]
			}
		]);
		assert.deepEqual(commands[0]?.params, [
			{
				name: 'csv',
				label: 'CSV',
				flag: '--csv',
				type: 'file',
				required: true
			}
		]);
		assert.deepEqual(
			structuralActionsForResource(commands, 'gl').map((command) => command.name),
			['gl-import']
		);
	});
});
