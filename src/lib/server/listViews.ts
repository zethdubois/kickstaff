/**
 * Product-database list views.
 * The signed-in user sees their own rows plus other users' public rows for the resource.
 */

import { and, asc, eq, or } from 'drizzle-orm';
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

function toRecord(row: typeof listViews.$inferSelect, userId: string): ListViewRecord {
	return {
		id: row.id,
		resource: row.resourceKey,
		name: row.name,
		columnKeys: stringList(row.columnKeys),
		columnFilterKeys: stringList(row.columnFilterKeys),
		presence: presenceMap(row.presence),
		isPublic: row.isPublic === true,
		owned: row.userId === userId
	};
}

export async function listViewsForUser(userId: string, resource: string): Promise<ListViewRecord[]> {
	const db = getDb();
	const rows = await db
		.select()
		.from(listViews)
		.where(
			and(
				eq(listViews.resourceKey, resource),
				or(eq(listViews.userId, userId), eq(listViews.isPublic, true))
			)
		)
		.orderBy(asc(listViews.name));
	return rows.map((row) => toRecord(row, userId));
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
			columnFilterKeys: write.columnFilterKeys,
			presence: write.presence,
			isPublic: write.isPublic
		})
		.returning();
	const row = rows[0];
	if (!row) throw new Error('list view insert returned no row');
	return toRecord(row, userId);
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
			columnFilterKeys: write.columnFilterKeys,
			presence: write.presence,
			isPublic: write.isPublic,
			updatedAt: new Date()
		})
		.where(
			and(eq(listViews.id, id), eq(listViews.userId, userId), eq(listViews.resourceKey, write.resource))
		)
		.returning();
	const row = rows[0];
	return row ? toRecord(row, userId) : null;
}

export async function deleteOwnedListView(userId: string, id: string): Promise<boolean> {
	const db = getDb();
	const rows = await db
		.delete(listViews)
		.where(and(eq(listViews.id, id), eq(listViews.userId, userId)))
		.returning({ id: listViews.id });
	return rows.length > 0;
}
