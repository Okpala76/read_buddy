CREATE TABLE "nudge_email_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nudge_id" uuid NOT NULL,
	"recipient_email" text NOT NULL,
	"sender_name" text NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_at" timestamp with time zone,
	"claim_token" uuid,
	"provider_message_id" text,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "nudge_email_deliveries_nudge_id_unique" UNIQUE("nudge_id"),
	CONSTRAINT "nudge_email_deliveries_status_check" CHECK ("nudge_email_deliveries"."status" in ('PENDING','PROCESSING','SENT','FAILED','SKIPPED')),
	CONSTRAINT "nudge_email_deliveries_attempt_check" CHECK ("nudge_email_deliveries"."attempt_count" between 0 and 5)
);
--> statement-breakpoint
ALTER TABLE "nudge_email_deliveries" ADD CONSTRAINT "nudge_email_deliveries_nudge_id_streak_nudges_id_fk" FOREIGN KEY ("nudge_id") REFERENCES "public"."streak_nudges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "nudge_email_deliveries_due_idx" ON "nudge_email_deliveries" USING btree ("status","next_attempt_at");