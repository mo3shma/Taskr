CREATE TABLE "boards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"year" integer NOT NULL,
	"slug" text NOT NULL,
	"read_only" boolean DEFAULT false NOT NULL,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "boards_slug_unique" UNIQUE("slug")
);--> statement-breakpoint
ALTER TABLE "boards" ADD CONSTRAINT "boards_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "user"("id") ON DELETE set null;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "board_id" uuid;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "board_id" uuid;--> statement-breakpoint
ALTER TABLE "roadmap_items" ADD COLUMN "board_id" uuid;--> statement-breakpoint
ALTER TABLE "roadmap_suggestions" ADD COLUMN "board_id" uuid;--> statement-breakpoint
ALTER TABLE "roadmap_notes" ADD COLUMN "board_id" uuid;--> statement-breakpoint
ALTER TABLE "automations" ADD COLUMN "board_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_board_id_fk" FOREIGN KEY ("board_id") REFERENCES "boards"("id");--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_board_id_fk" FOREIGN KEY ("board_id") REFERENCES "boards"("id");--> statement-breakpoint
ALTER TABLE "roadmap_items" ADD CONSTRAINT "roadmap_items_board_id_fk" FOREIGN KEY ("board_id") REFERENCES "boards"("id");--> statement-breakpoint
ALTER TABLE "roadmap_suggestions" ADD CONSTRAINT "roadmap_suggestions_board_id_fk" FOREIGN KEY ("board_id") REFERENCES "boards"("id");--> statement-breakpoint
ALTER TABLE "roadmap_notes" ADD CONSTRAINT "roadmap_notes_board_id_fk" FOREIGN KEY ("board_id") REFERENCES "boards"("id");--> statement-breakpoint
ALTER TABLE "automations" ADD CONSTRAINT "automations_board_id_fk" FOREIGN KEY ("board_id") REFERENCES "boards"("id");--> statement-breakpoint
INSERT INTO "boards" ("name", "year", "slug") VALUES ('Subscription 2026', 2026, 'subscription-2026') ON CONFLICT ("slug") DO NOTHING;--> statement-breakpoint
UPDATE "tasks" SET "board_id" = (SELECT "id" FROM "boards" WHERE "slug" = 'subscription-2026') WHERE "board_id" IS NULL;--> statement-breakpoint
UPDATE "projects" SET "board_id" = (SELECT "id" FROM "boards" WHERE "slug" = 'subscription-2026') WHERE "board_id" IS NULL;--> statement-breakpoint
UPDATE "roadmap_items" SET "board_id" = (SELECT "id" FROM "boards" WHERE "slug" = 'subscription-2026') WHERE "board_id" IS NULL;--> statement-breakpoint
UPDATE "roadmap_suggestions" SET "board_id" = (SELECT "id" FROM "boards" WHERE "slug" = 'subscription-2026') WHERE "board_id" IS NULL;--> statement-breakpoint
UPDATE "roadmap_notes" SET "board_id" = (SELECT "id" FROM "boards" WHERE "slug" = 'subscription-2026') WHERE "board_id" IS NULL;--> statement-breakpoint
UPDATE "automations" SET "board_id" = (SELECT "id" FROM "boards" WHERE "slug" = 'subscription-2026') WHERE "board_id" IS NULL;--> statement-breakpoint
DROP INDEX IF EXISTS "automations_template_key";--> statement-breakpoint
CREATE UNIQUE INDEX "automations_board_template_key" ON "automations" ("board_id", "template_key");--> statement-breakpoint
CREATE INDEX "tasks_board_idx" ON "tasks" ("board_id");--> statement-breakpoint
CREATE INDEX "projects_board_idx" ON "projects" ("board_id");--> statement-breakpoint
CREATE FUNCTION set_default_board() RETURNS trigger AS $$
BEGIN
  IF NEW.board_id IS NULL THEN
    NEW.board_id := (SELECT "id" FROM "boards" ORDER BY "year" DESC, "created_at" DESC LIMIT 1);
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER tasks_default_board BEFORE INSERT ON "tasks" FOR EACH ROW EXECUTE FUNCTION set_default_board();--> statement-breakpoint
CREATE TRIGGER projects_default_board BEFORE INSERT ON "projects" FOR EACH ROW EXECUTE FUNCTION set_default_board();--> statement-breakpoint
CREATE TRIGGER roadmap_items_default_board BEFORE INSERT ON "roadmap_items" FOR EACH ROW EXECUTE FUNCTION set_default_board();--> statement-breakpoint
CREATE TRIGGER roadmap_suggestions_default_board BEFORE INSERT ON "roadmap_suggestions" FOR EACH ROW EXECUTE FUNCTION set_default_board();--> statement-breakpoint
CREATE TRIGGER roadmap_notes_default_board BEFORE INSERT ON "roadmap_notes" FOR EACH ROW EXECUTE FUNCTION set_default_board();--> statement-breakpoint
CREATE TRIGGER automations_default_board BEFORE INSERT ON "automations" FOR EACH ROW EXECUTE FUNCTION set_default_board();
