import type { PageServerLoad } from './$types';
import { requireAdmin } from '$lib/server/guards';
import { opsResourceLinks } from '$lib/kickagent/opsResources';
import { ensureShowViewGears } from '$lib/server/globalAppSettings';
import { fetchKickagentManifestResources } from '$lib/server/fetchKickagentManifestResources';

export const load: PageServerLoad = async ({ locals }) => {
	requireAdmin(locals.user);
	const manifest = await fetchKickagentManifestResources();
	let showViewGears = true;
	try {
		showViewGears = await ensureShowViewGears();
	} catch {
		console.error('global app settings load failed');
	}
	return { manifest, opsLinks: opsResourceLinks(manifest.resources), showViewGears };
};
