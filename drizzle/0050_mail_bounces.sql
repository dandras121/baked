ALTER TABLE "mail_sends" DROP CONSTRAINT "mail_status";--> statement-breakpoint
ALTER TABLE "enquiries" ADD COLUMN "email_bounced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "mail_sends" ADD COLUMN "bounce" text;--> statement-breakpoint
ALTER TABLE "mail_sends" ADD COLUMN "bounced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "mail_sends" ADD COLUMN "delivered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "email_bounced_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "mail_provider" ON "mail_sends" USING btree ("provider_id");--> statement-breakpoint
ALTER TABLE "mail_sends" ADD CONSTRAINT "mail_bounce" CHECK ("mail_sends"."bounce" is null or "mail_sends"."bounce" in ('hard', 'soft', 'spam', 'inactive'));--> statement-breakpoint
ALTER TABLE "mail_sends" ADD CONSTRAINT "mail_status" CHECK ("mail_sends"."status" in ('queued', 'sent', 'delivered', 'bounced', 'failed', 'failed-too-late'));