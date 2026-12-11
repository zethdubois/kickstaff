import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
	defaultHiddenCommandNames,
	hiddenActionLabel,
	isGlImportCommand,
	normalizeHiddenCommands,
	withoutListCommand
} from './globalActionConfig.ts';

describe('global action config', () => {
	it('hides the gl import command by name or file flag, and no other resource', () => {
		assert.equal(isGlImportCommand({ name: 'gl-import' }), true);
		assert.equal(
			isGlImportCommand({ name: 'gl-load', params: [{ flag: '--csv-path' }] }),
			true
		);
		assert.equal(isGlImportCommand({ name: 'gl-create', params: [{ flag: '--name' }] }), false);
		assert.deepEqual(
			defaultHiddenCommandNames('gl', [
				{ name: 'gl-create', params: [{ flag: '--name' }] },
				{ name: 'gl-import', params: [{ flag: '--csv-path' }] },
				{ name: 'gl-list' }
			]),
			['gl-import']
		);
		assert.deepEqual(
			defaultHiddenCommandNames('gl', [{ name: 'gl-load', params: [{ flag: '--csv-path' }] }]),
			['gl-load']
		);
		assert.deepEqual(defaultHiddenCommandNames('gl', []), ['gl-import']);
		assert.deepEqual(
			defaultHiddenCommandNames('sites', [{ name: 'gl-import', params: [{ flag: '--csv-path' }] }]),
			[]
		);
	});

	it('drops a stored list command so the built-in list button stays visible', () => {
		assert.deepEqual(withoutListCommand(['gl-import', 'gl-list'], 'gl-list'), ['gl-import']);
		assert.deepEqual(withoutListCommand(['sites-list'], 'sites-list'), []);
		assert.deepEqual(withoutListCommand(['gl-import'], 'gl-list'), ['gl-import']);
	});

	it('labels a hidden count and rejects a bad command list', () => {
		assert.equal(hiddenActionLabel(1), '1 action hidden');
		assert.equal(hiddenActionLabel(2), '2 actions hidden');
		assert.deepEqual(normalizeHiddenCommands(['gl-import', 'gl-import', 'gl-list']), {
			ok: true,
			hiddenCommands: ['gl-import', 'gl-list']
		});
		assert.equal(normalizeHiddenCommands(['Import chart of accounts']).ok, false);
		assert.equal(normalizeHiddenCommands('gl-import').ok, false);
	});
});
