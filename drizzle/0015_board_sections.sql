CREATE TABLE "board_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"board_id" uuid NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"color" text DEFAULT '#dcdad4' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "board_sections" ADD CONSTRAINT "board_sections_board_id_fk" FOREIGN KEY ("board_id") REFERENCES "boards"("id") ON DELETE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "board_sections_board_key" ON "board_sections" ("board_id", "key");--> statement-breakpoint
INSERT INTO "board_sections" ("board_id", "key", "name", "color", "position")
SELECT b."id", d."key", d."name", d."color", d."position" FROM "boards" b CROSS JOIN (VALUES ('sprint_backlog','Sprint Backlog','#f3c9a5',0),('product_backlog','Product Backlog','#bcd6ea',1),('tech_issues','Tech Issues','#eebfd3',2),('uat','UAT','#d9c3a6',3),('closed_weekly_meeting','Closed - Weekly Meeting Only','#d9c8ef',4),('hold','Hold','#efe0a0',5),('in_progress','In Progress','#bfe3c8',6),('done','Done','#b5e0da',7)) AS d("key","name","color","position")
ON CONFLICT DO NOTHING;--> statement-breakpoint
ALTER TABLE "tasks" ALTER COLUMN "section" TYPE text USING "section"::text;
