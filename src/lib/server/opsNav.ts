import type { ManifestResources } from '$lib/kickagent/manifestResourceCache';
import type { OpsNavLink } from '$lib/kickagent/opsResources';
import { fetchKickagentManifestResources } from '$lib/server/fetchKickagentManifestResources';
import { listStoredOpsResourceLinks } from '$lib/server/opsResourceDashboard';

/** What an admin session needs before anyone opens an ops page. */
export type OpsNavLoad = {
	/** Live manifest. The client seeds its resource cache from this when the cache is empty. */
	resources: ManifestResources | null;
	/** Card rows. Used only when `resources` is null. */
	links: OpsNavLink[];
};

const empty: OpsNavLoad = { resources: null, links: [] };

/**
 * Load ops addresses for the location field.
 * Prefer the same manifest fetch as `/ops/gl`. If that fails, use the stored resource cards.
 */
export async function loadOpsNavForSession(role: string | null | undefined): Promise<OpsNavLoad> {
	if (role !== 'admin') return empty;
	try {
		const manifest = await fetchKickagentManifestResources();
		if (manifest.resources) return { resources: manifest.resources, links: [] };
	} catch (err) {
		console.error('[ops nav] manifest', err);
	}
	try {
		return { resources: null, links: await listStoredOpsResourceLinks() };
	} catch (err) {
		console.error('[ops nav] stored cards', err);
		return empty;
	}
}
