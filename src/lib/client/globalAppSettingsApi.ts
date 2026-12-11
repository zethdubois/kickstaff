/**
 * Browser save for the shared view-gear switch.
 */

type Ok = { ok: true; showViewGears: boolean };
type Err = { ok: false; message: string };

async function readMessage(res: Response, fallback: string): Promise<string> {
	const payload = (await res.json().catch(() => ({}))) as { message?: unknown };
	return typeof payload.message === 'string' && payload.message ? payload.message : fallback;
}

export async function saveShowViewGears(on: boolean): Promise<Ok | Err> {
	try {
		const res = await fetch('/api/global-app-settings', {
			method: 'PUT',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ showViewGears: on })
		});
		if (!res.ok) return { ok: false, message: await readMessage(res, 'Could not save settings.') };
		const payload = (await res.json().catch(() => ({}))) as { showViewGears?: unknown };
		if (typeof payload.showViewGears !== 'boolean') {
			return { ok: false, message: 'Could not save settings.' };
		}
		return { ok: true, showViewGears: payload.showViewGears };
	} catch {
		return { ok: false, message: 'Could not save settings.' };
	}
}
