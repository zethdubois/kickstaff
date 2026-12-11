/**
 * App-wide ops chrome settings. One row, shared by every signed-in admin.
 * Sits beside global action configs. Not per user and not per resource.
 */

import { eq } from 'drizzle-orm';
import { getDb } from './db';
import { isUniqueViolation } from './listViews';
import { GLOBAL_APP_SETTINGS_ID, globalAppSettings } from './schema';

async function readShowViewGears(): Promise<boolean | null> {
	const db = getDb();
	const rows = await db
		.select({ showViewGears: globalAppSettings.showViewGears })
		.from(globalAppSettings)
		.where(eq(globalAppSettings.id, GLOBAL_APP_SETTINGS_ID))
		.limit(1);
	const row = rows[0];
	return row ? row.showViewGears === true : null;
}

/** Insert the default (gears on) when the singleton row is missing. */
export async function ensureShowViewGears(): Promise<boolean> {
	const existing = await readShowViewGears();
	if (existing !== null) return existing;
	const db = getDb();
	try {
		const rows = await db
			.insert(globalAppSettings)
			.values({ id: GLOBAL_APP_SETTINGS_ID, showViewGears: true })
			.returning({ showViewGears: globalAppSettings.showViewGears });
		return rows[0]?.showViewGears !== false;
	} catch (error) {
		if (!isUniqueViolation(error)) throw error;
		return (await readShowViewGears()) ?? true;
	}
}

export async function saveShowViewGears(on: boolean): Promise<boolean> {
	const db = getDb();
	const rows = await db
		.insert(globalAppSettings)
		.values({ id: GLOBAL_APP_SETTINGS_ID, showViewGears: on })
		.onConflictDoUpdate({
			target: globalAppSettings.id,
			set: { showViewGears: on, updatedAt: new Date() }
		})
		.returning({ showViewGears: globalAppSettings.showViewGears });
	return rows[0]?.showViewGears !== false;
}
