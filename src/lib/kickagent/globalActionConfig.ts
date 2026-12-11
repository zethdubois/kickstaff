/**
 * Global action config: which action-row buttons are hidden for a resource.
 * One shared record per resource. Not a list view and not browser prefs.
 */

/** Structural import on gl. Identified by command name or its file flag, not the button label. */
export const GL_IMPORT_COMMAND = 'gl-import';
export const GL_IMPORT_FILE_FLAG = '--csv-path';

const RESOURCE_RE = /^[a-z][a-z0-9-]{0,63}$/;
const COMMAND_RE = /^[A-Za-z][A-Za-z0-9_-]{0,79}$/;
const HIDDEN_MAX = 80;

export type ActionRowButton = {
	command: string;
	label: string;
	side: 'write' | 'read';
};

export type GlobalActionConfig = {
	resource: string;
	/** Command names that are hidden. Every other action button is visible. */
	hiddenCommands: string[];
};

export function isResourceKey(value: string): boolean {
	return RESOURCE_RE.test(value);
}

export function isGlImportCommand(command: {
	name: string;
	params?: readonly { flag?: string }[];
}): boolean {
	if (command.name === GL_IMPORT_COMMAND) return true;
	return (command.params ?? []).some((param) => param.flag === GL_IMPORT_FILE_FLAG);
}

/**
 * Commands hidden when a resource has no stored row yet.
 * gl hides its import command. Every other resource shows every button.
 */
export function defaultHiddenCommandNames(
	resource: string,
	commands: readonly { name: string; params?: readonly { flag?: string }[] }[]
): string[] {
	if (resource !== 'gl') return [];
	const matched = commands.filter((command) => isGlImportCommand(command)).map((command) => command.name);
	if (matched.length > 0) return [...new Set(matched)];
	return [GL_IMPORT_COMMAND];
}

export function normalizeHiddenCommands(
	value: unknown
): { ok: true; hiddenCommands: string[] } | { ok: false; message: string } {
	if (!Array.isArray(value)) return { ok: false, message: 'Invalid action config.' };
	const out: string[] = [];
	const seen = new Set<string>();
	for (const item of value) {
		if (typeof item !== 'string') return { ok: false, message: 'Invalid action config.' };
		const command = item.trim();
		if (!COMMAND_RE.test(command)) return { ok: false, message: 'Invalid action config.' };
		if (seen.has(command)) continue;
		seen.add(command);
		out.push(command);
		if (out.length > HIDDEN_MAX) return { ok: false, message: 'Invalid action config.' };
	}
	return { ok: true, hiddenCommands: out };
}

export function hiddenActionLabel(count: number): string {
	if (count === 1) return '1 action hidden';
	return `${count} actions hidden`;
}

/** The resource list command is not a hideable action. Drop it if a row stored it. */
export function withoutListCommand(
	hidden: readonly string[],
	listCommand: string | null | undefined
): string[] {
	const list = listCommand?.trim() ?? '';
	if (!list) return [...hidden];
	return hidden.filter((command) => command !== list);
}
