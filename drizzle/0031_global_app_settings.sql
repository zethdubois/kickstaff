CREATE TABLE "global_app_settings" (
	"id" text PRIMARY KEY DEFAULT 'app' NOT NULL,
	"show_view_gears" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
