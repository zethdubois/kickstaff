ALTER TABLE "list_views" DROP COLUMN "header_filter_keys";
--> statement-breakpoint
ALTER TABLE "list_views" ADD COLUMN "column_filter_keys" jsonb DEFAULT '[]'::jsonb NOT NULL;
