import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import {
	defaultHiddenCommandNames,
	withoutListCommand,
	type GlobalActionConfig
} from '$lib/kickagent/globalActionConfig';
import { structuralActionsForResource } from '$lib/kickagent/manifestCommandCache';
import { opsResourceLinks } from '$lib/kickagent/opsResources';
import { ensureGlobalActionConfig, saveGlobalActionConfig } from '$lib/server/globalActionConfig';
import { ensureShowViewGears } from '$lib/server/globalAppSettings';
import { requireAdmin } from '$lib/server/guards';
import { fetchKickagentManifestResources } from '$lib/server/fetchKickagentManifestResources';

const RESOURCE_NAME = /^[a-z][a-z0-9-]*$/;

export const load: PageServerLoad = async ({ locals, params }) => {
	requireAdmin(locals.user);
	const resourceName = params.resource ?? '';
	if (!RESOURCE_NAME.test(resourceName)) {
		error(404, 'Unknown resource');
	}
	const manifest = await fetchKickagentManifestResources();
	const structural = structuralActionsForResource(manifest.commands ?? [], resourceName);
	const listCommand = manifest.resources?.listDetail[resourceName]?.list.command ?? null;
	const defaults = withoutListCommand(
		defaultHiddenCommandNames(resourceName, structural),
		listCommand
	);
	let actionConfig: GlobalActionConfig = { resource: resourceName, hiddenCommands: defaults };
	try {
		actionConfig = await ensureGlobalActionConfig(resourceName, defaults);
		const cleaned = withoutListCommand(actionConfig.hiddenCommands, listCommand);
		if (cleaned.length !== actionConfig.hiddenCommands.length) {
			actionConfig = await saveGlobalActionConfig(resourceName, cleaned);
		}
	} catch {
		console.error('global action config load failed');
	}
	let showViewGears = true;
	try {
		showViewGears = await ensureShowViewGears();
	} catch {
		console.error('global app settings load failed');
	}
	return {
		resourceName,
		manifest,
		opsLinks: opsResourceLinks(manifest.resources),
		actionConfig,
		showViewGears
	};
};
