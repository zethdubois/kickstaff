/**
 * Product-database global action config.
 * One row per resource, shared by every signed-in admin. No user id.
 */

import { eq } from 'drizzle-orm';
import type { GlobalActionConfig } from '$lib/kickagent/globalActionConfig';
import { getDb } from './db';
import { isUniqueViolation } from './listViews';
import { globalActionConfigs } from './schema';

function stringList(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	return value.filter((item): item is string => typeof item === 'string' && item !== '');
}

function toConfig(row: typeof globalActionConfigs.$inferSelect): GlobalActionConfig {
	return {
		resource: row.resourceKey,
		hiddenCommands: stringList(row.hiddenCommands)
	};
}

export async function readGlobalActionConfig(resource: string): Promise<GlobalActionConfig | null> {
	const db = getDb();
	const rows = await db
		.select()
		.from(globalActionConfigs)
		.where(eq(globalActionConfigs.resourceKey, resource))
		.limit(1);
	const row = rows[0];
	return row ? toConfig(row) : null;
}

/** Insert the default when this resource has no row yet. A concurrent insert is re-read. */
export async function ensureGlobalActionConfig(
	resource: string,
	hiddenCommands: readonly string[]
): Promise<GlobalActionConfig> {
	const existing = await readGlobalActionConfig(resource);
	if (existing) return existing;
	const db = getDb();
	try {
		const rows = await db
			.insert(globalActionConfigs)
			.values({
				resourceKey: resource,
				hiddenCommands: [...hiddenCommands]
			})
			.returning();
		const row = rows[0];
		if (!row) throw new Error('action config insert returned no row');
		return toConfig(row);
	} catch (error) {
		if (!isUniqueViolation(error)) throw error;
		const raced = await readGlobalActionConfig(resource);
		if (!raced) throw error;
		return raced;
	}
}

export async function saveGlobalActionConfig(
	resource: string,
	hiddenCommands: readonly string[]
): Promise<GlobalActionConfig> {
	const db = getDb();
	const rows = await db
		.insert(globalActionConfigs)
		.values({
			resourceKey: resource,
			hiddenCommands: [...hiddenCommands]
		})
		.onConflictDoUpdate({
			target: globalActionConfigs.resourceKey,
			set: {
				hiddenCommands: [...hiddenCommands],
				updatedAt: new Date()
			}
		})
		.returning();
	const row = rows[0];
	if (!row) throw new Error('action config save returned no row');
	return toConfig(row);
}
