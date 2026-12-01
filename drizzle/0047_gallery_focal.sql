ALTER TABLE "enquiries" ADD COLUMN "inspired_caption" text;--> statement-breakpoint
ALTER TABLE "gallery_photos" ADD COLUMN "focal_x" real DEFAULT 0.5 NOT NULL;--> statement-breakpoint
ALTER TABLE "gallery_photos" ADD COLUMN "focal_y" real DEFAULT 0.5 NOT NULL;