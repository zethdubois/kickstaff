import { sql } from 'drizzle-orm';
import type { KlioPlanCall } from '$lib/klio/plan';
import {
	boolean,
	integer,
	jsonb,
	pgTable,
	primaryKey,
	text,
	timestamp,
	uuid,
	uniqueIndex,
	index
} from 'drizzle-orm/pg-core';

/** Application roles; enforced in app code. DB stores lowercase text. */
export const userRoles = ['admin', 'user'] as const;
export type UserRole = (typeof userRoles)[number];

export const users = pgTable('users', {
	id: uuid('id').primaryKey().defaultRandom(),
	email: text('email').notNull().unique(),
	passwordHash: text('password_hash').notNull(),
	role: text('role').notNull().default('user'),
	mustChangePassword: boolean('must_change_password').notNull().default(false),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
});

export const sessions = pgTable('sessions', {
	id: uuid('id').primaryKey().defaultRandom(),
	userId: uuid('user_id')
		.notNull()
		.references(() => users.id, { onDelete: 'cascade' }),
	tokenHash: text('token_hash').notNull().unique(),
	expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
	createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
	/** Idle-timeout clock; bumped (throttled) on authenticated requests. */
	lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull()
});

/** One-time password-reset links (forgot-password / invite recovery). */
export const passwordResetTokens = pgTable(
	'password_reset_tokens',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		tokenHash: text('token_hash').notNull().unique(),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(t) => ({
		userIdx: index('password_reset_tokens_user_idx').on(t.userId)
	})
);

/** AppFolio / marketing URLs per city; editable in admin. */
export const rentalLandingLinks = pgTable('rental_landing_links', {
	citySlug: text('city_slug').primaryKey(),
	shortTermUrl: text('short_term_url'),
	midTermUrl: text('mid_term_url'),
	longTermUrl: text('long_term_url'),
	applyUrl: text('apply_url'),
	contactUrl: text('contact_url'),
	/** Open link in a new tab instead of the iframe. */
	shortTermNewTab: boolean('short_term_new_tab').notNull().default(false),
	/** Open link in a new tab instead of the iframe. */
	midTermNewTab: boolean('mid_term_new_tab').notNull().default(false),
	/** Open link in a new tab instead of the iframe. */
	longTermNewTab: boolean('long_term_new_tab').notNull().default(false),
	/** Open link in a new tab instead of the iframe. */
	applyNewTab: boolean('apply_new_tab').notNull().default(false),
	/** Open link in a new tab instead of the iframe. */
	contactNewTab: boolean('contact_new_tab').notNull().default(false),
	/** Tenant-facing portal (HTTPS); shown at bottom of city rental column when set. */
	tenantPortalUrl: text('tenant_portal_url'),
	/** AppFolio property group name for embedded `/listings` iframe (filters[property_list]). */
	listingPropertyGroup: text('listing_property_group'),
	/** Same as Appfolio.Listing `themeColor` → query `theme_color`. */
	listingThemeColor: text('listing_theme_color'),
	/** Same as Appfolio.Listing `defaultOrder` → `filters[order_by]` (e.g. date_posted). */
	listingOrderBy: text('listing_order_by'),
	/** Hero image: https URL or site path e.g. /rental-media/{slug}/file.ext */
	landingHeroImageUrl: text('landing_hero_image_url'),
	/** Vertical focus for hero `background-position` Y (0 = top … 100 = bottom); null = center. */
	landingHeroBgPositionYPct: integer('landing_hero_bg_position_y_pct'),
	landingHeadline: text('landing_headline'),
	landingBody: text('landing_body'),
	/** Optional subtitle under city title; null = use page default copy. */
	sidebarTagline: text('sidebar_tagline'),
	/** WYSIWYG preview: left nav column (hex / font stack / px). */
	navWysiwygBg: text('nav_wysiwyg_bg'),
	navWysiwygFg: text('nav_wysiwyg_fg'),
	navWysiwygFont: text('nav_wysiwyg_font'),
	navWysiwygMaxWidthPx: integer('nav_wysiwyg_max_width_px'),
	navWysiwygGradientFrom: text('nav_wysiwyg_gradient_from'),
	navWysiwygGradientTo: text('nav_wysiwyg_gradient_to'),
	navWysiwygGradientAngleDeg: integer('nav_wysiwyg_gradient_angle_deg'),
	navWysiwygFontSizePx: integer('nav_wysiwyg_font_size_px'),
	/** WYSIWYG preview: landing main column text area. */
	landingWysiwygBg: text('landing_wysiwyg_bg'),
	landingWysiwygFg: text('landing_wysiwyg_fg'),
	landingWysiwygFont: text('landing_wysiwyg_font'),
	landingWysiwygMaxWidthPx: integer('landing_wysiwyg_max_width_px'),
	landingWysiwygFontSizePx: integer('landing_wysiwyg_font_size_px'),
	updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
});

export const dashboardItemTypes = ['link', 'command'] as const;
export type DashboardItemType = (typeof dashboardItemTypes)[number];

/** Internal ops dashboard links and materialized command cards; editable in Settings. */
export const dashboardLinks = pgTable(
	'dashboard_links',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		itemType: text('item_type').notNull().default('link').$type<DashboardItemType>(),
		commandKey: text('command_key'),
		hyperlink: text('hyperlink'),
		label: text('label').notNull(),
		description: text('description').notNull().default(''),
		category: text('category').notNull(),
		sortOrder: integer('sort_order').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
	},
	(t) => ({
		commandKeyUnique: uniqueIndex('dashboard_links_command_key_unique').on(t.commandKey)
	})
);

/** Per-user visibility; missing row means the link is shown (default on). */
export const userDashboardLinkPreferences = pgTable(
	'user_dashboard_link_preferences',
	{
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		linkId: uuid('link_id')
			.notNull()
			.references(() => dashboardLinks.id, { onDelete: 'cascade' }),
		enabled: boolean('enabled').notNull()
	},
	(t) => ({
		pk: primaryKey({ columns: [t.userId, t.linkId] })
	})
);

/** Allowed klog levels. Stored as text; value array is the source of truth. */
export const klogLevels = ['log', 'info', 'warn', 'error'] as const;
export type KlogLevel = (typeof klogLevels)[number];

/**
 * Persistent dev-console log entries (console pane + command palette).
 * Per-user audit with 30-day retention (pruned on write by the ingest endpoint).
 */
export const klogs = pgTable(
	'klogs',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
		ts: timestamp('ts', { withTimezone: true }).defaultNow().notNull(),
		level: text('level').notNull().default('log'),
		message: text('message').notNull(),
		source: text('source')
	},
	(t) => ({
		userTsIdx: index('klogs_user_ts_idx').on(t.userId, t.ts),
		tsIdx: index('klogs_ts_idx').on(t.ts)
	})
);

/**
 * Ops datasets kickagent queries. Rows live in the **product** database.
 * `connectionString` is secret — never send it to the browser.
 * See kickagent host-ops-database.md.
 */
export const opsDatasets = pgTable(
	'ops_datasets',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		/** Lowercase id: letters, digits, hyphens. Often `dev` / `staging` / `prod`. */
		name: text('name').notNull(),
		label: text('label').notNull(),
		connectionString: text('connection_string').notNull(),
		enabled: boolean('enabled').notNull().default(true),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
	},
	(t) => ({
		nameUnique: uniqueIndex('ops_datasets_name_unique').on(t.name)
	})
);

/** Per-user subscription to an ops dataset (by name). Admin sees all enabled rows. */
export const opsDatasetGrants = pgTable(
	'ops_dataset_grants',
	{
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		datasetName: text('dataset_name').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(t) => ({
		pk: primaryKey({ columns: [t.userId, t.datasetName] }),
		userIdx: index('ops_dataset_grants_user_idx').on(t.userId)
	})
);

/**
 * One open Klio thread per signed-in user and active dataset (product DB).
 * Closing a thread (`closedAt`) is how `+new` starts another chat.
 */
export const klioConversations = pgTable(
	'klio_conversations',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		datasetName: text('dataset_name').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		closedAt: timestamp('closed_at', { withTimezone: true })
	},
	(t) => ({
		openUserDataset: uniqueIndex('klio_conversations_open_user_dataset')
			.on(t.userId, t.datasetName)
			.where(sql`${t.closedAt} is null`)
	})
);

/** User and Klio lines for a conversation. Not the ops books. */
export const klioLines = pgTable(
	'klio_lines',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		conversationId: uuid('conversation_id')
			.notNull()
			.references(() => klioConversations.id, { onDelete: 'cascade' }),
		role: text('role').notNull(),
		text: text('text').notNull(),
		ts: timestamp('ts', { withTimezone: true }).defaultNow().notNull()
	},
	(t) => ({
		conversationTsIdx: index('klio_lines_conversation_ts_idx').on(t.conversationId, t.ts)
	})
);

/**
 * One Klio proposal. The card, the saved list, and the executed history are this table.
 * At most one `pending` row per user and dataset.
 */
export const klioPlans = pgTable(
	'klio_plans',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		datasetName: text('dataset_name').notNull(),
		title: text('title').notNull(),
		summary: text('summary').notNull(),
		calls: jsonb('calls').$type<KlioPlanCall[]>().notNull(),
		proposedAt: timestamp('proposed_at', { withTimezone: true }).defaultNow().notNull(),
		executedAt: timestamp('executed_at', { withTimezone: true }),
		status: text('status').notNull(),
		results: jsonb('results').$type<unknown[] | null>()
	},
	(t) => ({
		pendingUserDataset: uniqueIndex('klio_plans_pending_user_dataset')
			.on(t.userId, t.datasetName)
			.where(sql`${t.status} = 'pending'`),
		userDatasetIdx: index('klio_plans_user_dataset_idx').on(t.userId, t.datasetName, t.proposedAt)
	})
);

/**
 * Saved list-detail views for a resource.
 * A row is visible to its owner, and to every signed-in user when `isPublic` is true.
 * Private rows of other users are not listed. Sort stays in browser prefs, not on this row.
 */
export const listViews = pgTable(
	'list_views',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		resourceKey: text('resource_key').notNull(),
		name: text('name').notNull(),
		/** Visibility on. A missing key is hidden. */
		columnKeys: jsonb('column_keys').$type<string[]>().notNull(),
		/** Columns that appear on the bar as show/hide checkboxes. */
		columnFilterKeys: jsonb('column_filter_keys').$type<string[]>().notNull().default([]),
		/** Checked presence filters (`includeHidden`, …). Unchecked keys are omitted. */
		presence: jsonb('presence').$type<Record<string, boolean>>().notNull().default({}),
		isPublic: boolean('is_public').notNull().default(false),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
	},
	(t) => ({
		userResourceName: uniqueIndex('list_views_user_resource_name').on(
			t.userId,
			t.resourceKey,
			t.name
		),
		userResourceIdx: index('list_views_user_resource_idx').on(t.userId, t.resourceKey)
	})
);

/**
 * Shared show/hide for the action row on a list-detail page.
 * One row per resource. Not tied to a user. Not a saved list view.
 */
export const globalActionConfigs = pgTable(
	'global_action_configs',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		resourceKey: text('resource_key').notNull(),
		/** Command names hidden on the action row. Missing names stay visible. */
		hiddenCommands: jsonb('hidden_commands').$type<string[]>().notNull().default([]),
		updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
	},
	(t) => ({
		resourceKey: uniqueIndex('global_action_configs_resource_key').on(t.resourceKey)
	})
);

/** One shared row for app-wide ops chrome. Not per user and not per resource. */
export const GLOBAL_APP_SETTINGS_ID = 'app';

export const globalAppSettings = pgTable('global_app_settings', {
	id: text('id').primaryKey().default(GLOBAL_APP_SETTINGS_ID),
	/** When false, ops list pages hide every view-setting gear. Default on. */
	showViewGears: boolean('show_view_gears').notNull().default(true),
	updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
});

export type User = typeof users.$inferSelect;
export type RentalLandingLink = typeof rentalLandingLinks.$inferSelect;
export type DashboardLink = typeof dashboardLinks.$inferSelect;
export type Klog = typeof klogs.$inferSelect;
export type OpsDataset = typeof opsDatasets.$inferSelect;
export type OpsDatasetGrant = typeof opsDatasetGrants.$inferSelect;
export type KlioConversation = typeof klioConversations.$inferSelect;
export type KlioLineRow = typeof klioLines.$inferSelect;
export type KlioPlanRow = typeof klioPlans.$inferSelect;
export type ListViewRow = typeof listViews.$inferSelect;
export type GlobalActionConfigRow = typeof globalActionConfigs.$inferSelect;
export type GlobalAppSettingsRow = typeof globalAppSettings.$inferSelect;
