ALTER TABLE "comments" ADD COLUMN "notion_id" text;--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_notion_id_unique" UNIQUE("notion_id");--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "notion_synced_at" timestamp;
