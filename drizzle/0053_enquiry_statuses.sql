ALTER TABLE "enquiries" DROP CONSTRAINT "enquiry_status";--> statement-breakpoint
ALTER TABLE "enquiries" ADD COLUMN "status_before_close" text;--> statement-breakpoint
ALTER TABLE "enquiries" ADD COLUMN "order_id" integer;--> statement-breakpoint
ALTER TABLE "enquiries" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "enquiries" ADD COLUMN "changed_by" text;--> statement-breakpoint
ALTER TABLE "enquiries" ADD COLUMN "changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiry_status" CHECK ("enquiries"."status" in ('new', 'replied', 'ordered', 'closed', 'spam'));