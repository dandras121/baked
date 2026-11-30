CREATE TABLE "page_photos" (
	"slot" text PRIMARY KEY NOT NULL,
	"path" text NOT NULL,
	"alt_text" text DEFAULT '' NOT NULL,
	"focal_x" real DEFAULT 0.5 NOT NULL,
	"focal_y" real DEFAULT 0.5 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "page_photo_slot" CHECK ("page_photos"."slot" in ('about-portrait', 'about-community')),
	CONSTRAINT "page_photo_alt" CHECK (char_length("page_photos"."alt_text") <= 160)
);
