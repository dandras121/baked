CREATE TABLE "admin_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"by_name" text NOT NULL,
	"area" text NOT NULL,
	"what" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "team_members" ADD COLUMN "changed_by" text;--> statement-breakpoint
ALTER TABLE "team_members" ADD COLUMN "changed_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "admin_log_at" ON "admin_log" USING btree ("at");