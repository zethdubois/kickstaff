import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isListViewId, normalizeListViewWrite } from '$lib/kickagent/listViews';
import { messageForDbError } from '$lib/server/dbErrors';
import { deleteOwnedListView, isUniqueViolation, updateOwnedListView } from '$lib/server/listViews';

function dbFailure(error: unknown, fallback: string) {
	const message = messageForDbError(error);
	return json({ message: message ?? fallback }, { status: message ? 503 : 500 });
}

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	if (!locals.user) return json({ message: 'Sign in required.' }, { status: 401 });
	if (!isListViewId(params.id)) return json({ message: 'View not found.' }, { status: 404 });
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ message: 'Invalid JSON' }, { status: 400 });
	}
	const write = normalizeListViewWrite(body);
	if (!write.ok) return json({ message: write.message }, { status: 400 });
	try {
		const view = await updateOwnedListView(locals.user.id, params.id, write.value);
		if (!view) return json({ message: 'View not found.' }, { status: 404 });
		return json({ view });
	} catch (error) {
		if (isUniqueViolation(error)) {
			return json({ message: 'A view with that name already exists.' }, { status: 409 });
		}
		console.error('list view update failed');
		return dbFailure(error, 'Could not save the view.');
	}
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	if (!locals.user) return json({ message: 'Sign in required.' }, { status: 401 });
	if (!isListViewId(params.id)) return json({ message: 'View not found.' }, { status: 404 });
	try {
		const deleted = await deleteOwnedListView(locals.user.id, params.id);
		if (!deleted) return json({ message: 'View not found.' }, { status: 404 });
		return json({ ok: true as const });
	} catch (error) {
		console.error('list view delete failed');
		return dbFailure(error, 'Could not delete the view.');
	}
};
