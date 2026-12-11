import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { messageForDbError } from '$lib/server/dbErrors';
import { saveShowViewGears } from '$lib/server/globalAppSettings';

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
	if (!body || typeof body !== 'object' || typeof (body as { showViewGears?: unknown }).showViewGears !== 'boolean') {
		return json({ message: 'Invalid settings.' }, { status: 400 });
	}
	try {
		const showViewGears = await saveShowViewGears((body as { showViewGears: boolean }).showViewGears);
		return json({ showViewGears });
	} catch (error) {
		console.error('global app settings save failed');
		return dbFailure(error, 'Could not save settings.');
	}
};
