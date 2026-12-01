CREATE TABLE "google_connection" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"email" text NOT NULL,
	"refresh_token" text NOT NULL,
	"location" text,
	"title" text,
	"maps_uri" text,
	"choices" jsonb,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "google_connection_single_row" CHECK ("google_connection"."id" = 1)
);
