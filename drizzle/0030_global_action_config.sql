CREATE TABLE "global_action_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"resource_key" text NOT NULL,
	"hidden_commands" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "global_action_configs_resource_key" ON "global_action_configs" USING btree ("resource_key");
