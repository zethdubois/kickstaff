import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isResourceKey, normalizeListViewWrite } from '$lib/kickagent/listViews';
import { messageForDbError } from '$lib/server/dbErrors';
import { createListView, isUniqueViolation, listViewsForUser } from '$lib/server/listViews';

function dbFailure(error: unknown, fallback: string) {
	const message = messageForDbError(error);
	return json({ message: message ?? fallback }, { status: message ? 503 : 500 });
}

export const GET: RequestHandler = async ({ url, locals }) => {
	if (!locals.user) return json({ message: 'Sign in required.' }, { status: 401 });
	const resource = (url.searchParams.get('resource') ?? '').trim();
	if (!isResourceKey(resource)) return json({ message: 'resource is required.' }, { status: 400 });
	try {
		const views = await listViewsForUser(locals.user.id, resource);
		return json({ views });
	} catch (error) {
		console.error('list views load failed');
		return dbFailure(error, 'Could not load saved views.');
	}
};

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) return json({ message: 'Sign in required.' }, { status: 401 });
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ message: 'Invalid JSON' }, { status: 400 });
	}
	const write = normalizeListViewWrite(body);
	if (!write.ok) return json({ message: write.message }, { status: 400 });
	try {
		const view = await createListView(locals.user.id, write.value);
		return json({ view });
	} catch (error) {
		if (isUniqueViolation(error)) {
			return json({ message: 'A view with that name already exists.' }, { status: 409 });
		}
		console.error('list view create failed');
		return dbFailure(error, 'Could not save the view.');
	}
};
