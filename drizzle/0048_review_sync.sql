CREATE TABLE "review_sync" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"source" text,
	"attempted_at" timestamp with time zone,
	"checked_at" timestamp with time zone,
	"problem" text,
	CONSTRAINT "review_sync_single_row" CHECK ("review_sync"."id" = 1)
);
