import { getStatus } from '#lib/features/calendar/calendar.server.ts';
import { listCategories } from '#lib/features/categories/categories.repo.server.ts';
import { isMcpEnabled, mcpPath } from '#lib/features/claude/mcp.server.ts';
import { isTrustConfigured } from '#lib/features/devices/trust.server.ts';
import { listDeletedTasks, TRASH_RETENTION_DAYS } from '#lib/features/tasks/tasks.repo.server.ts';
import { readTheme, THEME_COOKIE } from '#lib/features/theme/theme.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, cookies }) => {
	const trusted = locals.device.trusted;
	const [categories, calendar, trash] = await Promise.all([
		listCategories(),
		getStatus(),
		trusted ? listDeletedTasks() : []
	]);
	const path = mcpPath();
	return {
		categories,
		calendar: trusted ? calendar : { ...calendar, account: null, error: null },
		calendarMessage: url.searchParams.get('calendar'),
		claude: { enabled: isMcpEnabled(), connectorUrl: trusted && path ? `${url.origin}${path}` : null },
		trustConfigured: isTrustConfigured(),
		theme: readTheme(cookies.get(THEME_COOKIE)),
		trash,
		trashRetentionDays: TRASH_RETENTION_DAYS
	};
};
