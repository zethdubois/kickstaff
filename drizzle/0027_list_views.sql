CREATE TABLE "list_views" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"resource_key" text NOT NULL,
	"name" text NOT NULL,
	"column_keys" jsonb NOT NULL,
	"quick_filter_keys" jsonb NOT NULL,
	"presence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_public" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "list_views" ADD CONSTRAINT "list_views_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "list_views_user_resource_name" ON "list_views" USING btree ("user_id","resource_key","name");--> statement-breakpoint
CREATE INDEX "list_views_user_resource_idx" ON "list_views" USING btree ("user_id","resource_key");
