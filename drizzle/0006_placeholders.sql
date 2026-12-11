CREATE TABLE "placeholder_claims" (
	"user_id" text PRIMARY KEY NOT NULL,
	"real_email" text,
	"notion_user_id" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "placeholder_claims" ADD CONSTRAINT "placeholder_claims_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "placeholder_claims_email_idx" ON "placeholder_claims" USING btree ("real_email");