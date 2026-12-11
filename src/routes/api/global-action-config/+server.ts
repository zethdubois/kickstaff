import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	isResourceKey,
	normalizeHiddenCommands
} from '$lib/kickagent/globalActionConfig';
import { messageForDbError } from '$lib/server/dbErrors';
import { saveGlobalActionConfig } from '$lib/server/globalActionConfig';

function dbFailure(error: unknown, fallback: string) {
	const message = messageForDbError(error);
	return json({ message: message ?? fallback }, { status: message ? 503 : 500 });
}

export const PUT: RequestHandler = async ({ request, locals }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		return json({ message: 'Sign in required.' }, { status: 401 });
	}
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ message: 'Invalid JSON' }, { status: 400 });
	}
	if (!body || typeof body !== 'object') {
		return json({ message: 'Invalid action config.' }, { status: 400 });
	}
	const record = body as Record<string, unknown>;
	const resource = typeof record.resource === 'string' ? record.resource.trim() : '';
	if (!isResourceKey(resource)) return json({ message: 'resource is required.' }, { status: 400 });
	const hidden = normalizeHiddenCommands(record.hiddenCommands);
	if (!hidden.ok) return json({ message: hidden.message }, { status: 400 });
	try {
		const config = await saveGlobalActionConfig(resource, hidden.hiddenCommands);
		return json({ config });
	} catch (error) {
		console.error('global action config save failed');
		return dbFailure(error, 'Could not save action config.');
	}
};
