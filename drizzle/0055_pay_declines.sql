CREATE TABLE "pay_declines" (
	"event_id" text PRIMARY KEY NOT NULL,
	"draft_id" uuid NOT NULL,
	"connection" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "drafts" ADD COLUMN "pay_connection" text;--> statement-breakpoint
CREATE INDEX "pay_declines_draft" ON "pay_declines" USING btree ("draft_id","at");--> statement-breakpoint
CREATE INDEX "pay_declines_connection" ON "pay_declines" USING btree ("connection","at");