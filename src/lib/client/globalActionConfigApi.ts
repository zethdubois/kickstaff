/**
 * Browser save for the shared action-row config.
 * The page load reads the row; this only writes a change.
 */

import { isResourceKey, type GlobalActionConfig } from '$lib/kickagent/globalActionConfig';

type Ok = { ok: true; config: GlobalActionConfig };
type Err = { ok: false; message: string };

function isConfig(value: unknown): value is GlobalActionConfig {
	if (!value || typeof value !== 'object') return false;
	const row = value as Partial<GlobalActionConfig>;
	return (
		typeof row.resource === 'string' &&
		isResourceKey(row.resource) &&
		Array.isArray(row.hiddenCommands) &&
		row.hiddenCommands.every((command) => typeof command === 'string')
	);
}

async function readMessage(res: Response, fallback: string): Promise<string> {
	const payload = (await res.json().catch(() => ({}))) as { message?: unknown };
	return typeof payload.message === 'string' && payload.message ? payload.message : fallback;
}

export async function saveGlobalActionConfig(
	resource: string,
	hiddenCommands: readonly string[]
): Promise<Ok | Err> {
	try {
		const res = await fetch('/api/global-action-config', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ resource, hiddenCommands })
		});
		if (!res.ok) return { ok: false, message: await readMessage(res, 'Could not save action config.') };
		const payload = (await res.json().catch(() => ({}))) as { config?: unknown };
		if (!isConfig(payload.config)) return { ok: false, message: 'Could not save action config.' };
		return { ok: true, config: payload.config };
	} catch {
		return { ok: false, message: 'Could not save action config.' };
	}
}
