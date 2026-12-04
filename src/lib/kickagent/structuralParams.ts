/**
 * Argv for a structural command's blank form (`commands[].params`).
 * Booleans are omitted until the user sets the control. An empty optional
 * with `clearValue` sends that literal. Other empty optionals are omitted.
 */

import type { ManifestCommandParam } from './manifestCommandCache';

export type StructuralParamValues = Record<string, string | boolean | undefined>;

export type StructuralParamArgs =
	| { ok: true; args: string[] }
	| { ok: false; missing: string };

function textOf(value: string | boolean | undefined): string {
	if (typeof value !== 'string') return '';
	return value.trim();
}

/** Build `--flag value` args. `touched` names booleans the user has set. */
export function buildStructuralParamArgs(
	params: readonly ManifestCommandParam[],
	values: StructuralParamValues,
	touched: ReadonlySet<string>
): StructuralParamArgs {
	const args: string[] = [];
	for (const param of params) {
		if (param.type === 'boolean') {
			if (!touched.has(param.name)) {
				if (param.required) return { ok: false, missing: param.label };
				continue;
			}
			args.push(param.flag, values[param.name] === true ? 'true' : 'false');
			continue;
		}
		const text = textOf(values[param.name]);
		if (text === '') {
			if (param.required) return { ok: false, missing: param.label };
			if (param.clearValue !== undefined) args.push(param.flag, param.clearValue);
			continue;
		}
		args.push(param.flag, text);
	}
	return { ok: true, args };
}
