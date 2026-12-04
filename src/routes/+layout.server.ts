import type { LayoutServerLoad } from './$types';
import { loadOpsNavForSession } from '$lib/server/opsNav';

export const load: LayoutServerLoad = async ({ locals }) => {
	const opsNav = await loadOpsNavForSession(locals.user?.role);
	return { user: locals.user, opsNav };
};
