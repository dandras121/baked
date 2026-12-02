ALTER TABLE "team_members" ADD COLUMN "invite_hash" text;--> statement-breakpoint
ALTER TABLE "team_members" ADD COLUMN "invited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "team_members" ADD COLUMN "invite_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "team_members" ADD COLUMN "invited_by" text;--> statement-breakpoint
ALTER TABLE "team_members" ADD COLUMN "invite_sends" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_invite_hash_unique" UNIQUE("invite_hash");