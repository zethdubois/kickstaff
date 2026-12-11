/**
 * Browser calls for the signed-in user's saved list views.
 * View bodies stay on the server; this module only fetches them.
 */

import {
	isListViewRecord,
	type ListViewRecord,
	type ListViewWrite
} from '$lib/kickagent/listViews';

type Ok<T> = { ok: true } & T;
type Err = { ok: false; message: string };

async function readMessage(res: Response, fallback: string): Promise<string> {
	const payload = (await res.json().catch(() => ({}))) as { message?: unknown };
	return typeof payload.message === 'string' && payload.message ? payload.message : fallback;
}

export async function fetchListViews(resource: string): Promise<Ok<{ views: ListViewRecord[] }> | Err> {
	try {
		const res = await fetch(`/api/list-views?resource=${encodeURIComponent(resource)}`);
		if (!res.ok) return { ok: false, message: await readMessage(res, 'Could not load saved views.') };
		const payload = (await res.json().catch(() => ({}))) as { views?: unknown };
		const views = Array.isArray(payload.views) ? payload.views.filter(isListViewRecord) : [];
		return { ok: true, views };
	} catch {
		return { ok: false, message: 'Could not load saved views.' };
	}
}

export async function saveListView(
	editingId: string | null,
	write: ListViewWrite
): Promise<Ok<{ view: ListViewRecord }> | Err> {
	try {
		const res = await fetch(editingId ? `/api/list-views/${editingId}` : '/api/list-views', {
			method: editingId ? 'PATCH' : 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(write)
		});
		if (!res.ok) return { ok: false, message: await readMessage(res, 'Could not save the view.') };
		const payload = (await res.json().catch(() => ({}))) as { view?: unknown };
		if (!isListViewRecord(payload.view)) return { ok: false, message: 'Could not save the view.' };
		return { ok: true, view: payload.view };
	} catch {
		return { ok: false, message: 'Could not save the view.' };
	}
}

export async function deleteListView(id: string): Promise<Ok<Record<string, never>> | Err> {
	try {
		const res = await fetch(`/api/list-views/${id}`, { method: 'DELETE' });
		if (!res.ok) return { ok: false, message: await readMessage(res, 'Could not delete the view.') };
		return { ok: true };
	} catch {
		return { ok: false, message: 'Could not delete the view.' };
	}
}
