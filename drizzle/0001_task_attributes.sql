ALTER TABLE "tasks" ADD COLUMN "triage" text;--> statement-breakpoint
CREATE UNIQUE INDEX "task_options_kind_name" ON "task_options" USING btree ("kind","name");