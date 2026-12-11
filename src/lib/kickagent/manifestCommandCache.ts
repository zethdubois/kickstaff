/** Phase 2: manifest `commands[]` cached after plugin load (client-only). */

import type { CommandPresentationFieldType } from './contracts';

/**
 * What a command is for (manifest `role`). A structural command is a left-side
 * toolbar button when its name starts with the resource key and it publishes
 * `params` (including a `file` param). `shortcut` effects are already expressed
 * by a `write` command's fields.
 */
export type ManifestCommandRole = 'query' | 'write' | 'structural' | 'shortcut';

export const MANIFEST_COMMAND_ROLES: readonly ManifestCommandRole[] = [
	'query',
	'write',
	'structural',
	'shortcut'
];

/** One input on a structural command (`commands[].params`). `file` is a browser file, not a typed path. */
export type ManifestCommandParam = {
	name: string;
	label: string;
	flag: string;
	type: CommandPresentationFieldType | 'file';
	required: boolean;
	options?: string[];
	clearValue?: string;
};

export type CachedManifestCommand = {
	name: string;
	/** `commands[].label`. Absent → callers show `name`. */
	label?: string;
	description: string;
	category: string;
	execution: 'local' | 'remote';
	sortOrder?: number;
	role?: ManifestCommandRole;
	/** Set when `role` is `shortcut`: the `write` command that already expresses the effect. */
	sugarFor?: string;
	/** Blank-form fields. A `file` param is collected in the browser. Absent or empty → not a toolbar button. */
	params?: ManifestCommandParam[];
};

const PARAM_TYPES = new Set<string>([
	'string',
	'number',
	'integer',
	'boolean',
	'date',
	'datetime',
	'uuid',
	'json',
	'money-dollars',
	'percent-bps',
	'file'
]);

function trimmed(value: unknown): string {
	return typeof value === 'string' ? value.trim() : '';
}

function parseParams(raw: unknown): ManifestCommandParam[] {
	if (!Array.isArray(raw)) return [];
	const out: ManifestCommandParam[] = [];
	for (const item of raw) {
		if (!item || typeof item !== 'object') continue;
		const row = item as Record<string, unknown>;
		const name = trimmed(row.name);
		const label = trimmed(row.label);
		const flag = trimmed(row.flag);
		const type = trimmed(row.type);
		if (!name || !label || !flag.startsWith('--') || !PARAM_TYPES.has(type)) continue;
		const options = Array.isArray(row.options)
			? row.options.filter((option): option is string => typeof option === 'string' && option !== '')
			: [];
		const clearValue = typeof row.clearValue === 'string' ? row.clearValue : undefined;
		out.push({
			name,
			label,
			flag,
			type: type as ManifestCommandParam['type'],
			required: row.required === true,
			...(options.length > 0 ? { options } : {}),
			...(clearValue !== undefined ? { clearValue } : {})
		});
	}
	return out;
}

/** Commands from a manifest `commands` array. Invalid rows are dropped. */
export function parseManifestCommandList(raw: unknown): CachedManifestCommand[] {
	if (!Array.isArray(raw)) return [];
	const out: CachedManifestCommand[] = [];
	for (const item of raw) {
		if (!item || typeof item !== 'object') continue;
		const row = item as Record<string, unknown>;
		const name = trimmed(row.name);
		const label = trimmed(row.label);
		const description = trimmed(row.description);
		const category = trimmed(row.category);
		const execution = row.execution;
		if (!name || !category) continue;
		if (execution !== 'local' && execution !== 'remote') continue;
		const sortOrder =
			typeof row.sortOrder === 'number' && Number.isFinite(row.sortOrder) ? row.sortOrder : undefined;
		const role = MANIFEST_COMMAND_ROLES.find((candidate) => candidate === row.role);
		const sugarFor =
			role === 'shortcut' && trimmed(row.sugarFor) !== '' ? trimmed(row.sugarFor) : undefined;
		const params = parseParams(row.params);
		out.push({
			name,
			...(label ? { label } : {}),
			description,
			category,
			execution,
			...(sortOrder !== undefined ? { sortOrder } : {}),
			...(role ? { role } : {}),
			...(sugarFor ? { sugarFor } : {}),
			...(params.length > 0 ? { params } : {})
		});
	}
	return out;
}

let cached: CachedManifestCommand[] | null = null;

export function setManifestCommandCache(commands: CachedManifestCommand[]): void {
	cached = commands;
}

export function clearManifestCommandCache(): void {
	cached = null;
}

export function getManifestCommands(): CachedManifestCommand[] | null {
	return cached;
}

export function getManifestCommandDefaults(shortName: string): CachedManifestCommand | null {
	if (!cached) return null;
	const key = shortName.trim().toLowerCase();
	return cached.find((c) => c.name.toLowerCase() === key) ?? null;
}

/**
 * Left-side toolbar commands for one resource page.
 * Discovery: `role: structural`, name starts with `<resource>-`, and `params` is non-empty.
 * A `file` param counts. Empty params are not a bare invoke.
 * That prefix rule is temporary. It is not a resource pointer.
 * The list command is not included; the page puts that query on the right.
 */
export function structuralActionsForResource(
	commands: readonly CachedManifestCommand[],
	resource: string
): CachedManifestCommand[] {
	const key = resource.trim().toLowerCase();
	if (!key) return [];
	const prefix = `${key}-`;
	return commands.filter(
		(command) =>
			command.role === 'structural' &&
			command.name.toLowerCase().startsWith(prefix) &&
			(command.params?.length ?? 0) > 0
	);
}

/** Button text for a manifest command. `commands[].label`, then the command name. */
export function manifestCommandLabel(command: { name: string; label?: string }): string {
	const label = command.label?.trim();
	return label ? label : command.name;
}

/** Every structural command in the catalog. Not the page toolbar — that is `structuralActionsForResource`. */
export function listButtonCandidateCommands(
	commands: readonly CachedManifestCommand[]
): CachedManifestCommand[] {
	return commands.filter((c) => c.role === 'structural');
}
