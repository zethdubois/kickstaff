/**
 * Product-database list views. One user's rows only — no public listing.
 */

import { and, asc, eq } from 'drizzle-orm';
import type { ListViewRecord, ListViewWrite } from '$lib/kickagent/listViews';
import { getDb } from './db';
import { deepPostgresSqlState } from './dbErrors';
import { listViews } from './schema';

export function isUniqueViolation(error: unknown): boolean {
	return deepPostgresSqlState(error) === '23505';
}

function stringList(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	return value.filter((item): item is string => typeof item === 'string');
}

function presenceMap(value: unknown): Record<string, boolean> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
	const out: Record<string, boolean> = {};
	for (const [key, flag] of Object.entries(value)) {
		if (flag === true) out[key] = true;
	}
	return out;
}

function toRecord(row: typeof listViews.$inferSelect): ListViewRecord {
	return {
		id: row.id,
		resource: row.resourceKey,
		name: row.name,
		columnKeys: stringList(row.columnKeys),
		quickFilterKeys: stringList(row.quickFilterKeys),
		presence: presenceMap(row.presence),
		isPublic: row.isPublic === true
	};
}

export async function listViewsForUser(userId: string, resource: string): Promise<ListViewRecord[]> {
	const db = getDb();
	const rows = await db
		.select()
		.from(listViews)
		.where(and(eq(listViews.userId, userId), eq(listViews.resourceKey, resource)))
		.orderBy(asc(listViews.name));
	return rows.map(toRecord);
}

export async function createListView(userId: string, write: ListViewWrite): Promise<ListViewRecord> {
	const db = getDb();
	const rows = await db
		.insert(listViews)
		.values({
			userId,
			resourceKey: write.resource,
			name: write.name,
			columnKeys: write.columnKeys,
			quickFilterKeys: write.quickFilterKeys,
			presence: write.presence,
			isPublic: false
		})
		.returning();
	const row = rows[0];
	if (!row) throw new Error('list view insert returned no row');
	return toRecord(row);
}

export async function updateOwnedListView(
	userId: string,
	id: string,
	write: ListViewWrite
): Promise<ListViewRecord | null> {
	const db = getDb();
	const rows = await db
		.update(listViews)
		.set({
			name: write.name,
			columnKeys: write.columnKeys,
			quickFilterKeys: write.quickFilterKeys,
			presence: write.presence,
			isPublic: false,
			updatedAt: new Date()
		})
		.where(
			and(eq(listViews.id, id), eq(listViews.userId, userId), eq(listViews.resourceKey, write.resource))
		)
		.returning();
	const row = rows[0];
	return row ? toRecord(row) : null;
}

export async function deleteOwnedListView(userId: string, id: string): Promise<boolean> {
	const db = getDb();
	const rows = await db
		.delete(listViews)
		.where(and(eq(listViews.id, id), eq(listViews.userId, userId)))
		.returning({ id: listViews.id });
	return rows.length > 0;
}
