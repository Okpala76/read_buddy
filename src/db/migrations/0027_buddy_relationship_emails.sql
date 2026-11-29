CREATE TABLE "buddy_email_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"friendship_id" uuid NOT NULL,
	"partnership_id" uuid,
	"actor_id" uuid NOT NULL,
	"recipient_id" uuid NOT NULL,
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
	CONSTRAINT "buddy_email_deliveries_event_recipient_unique" UNIQUE("event_id","recipient_id"),
	CONSTRAINT "buddy_email_deliveries_kind_check" CHECK ("buddy_email_deliveries"."kind" in ('FRIEND_INVITE','STREAK_INVITE','STREAK_ACCEPTED')),
	CONSTRAINT "buddy_email_deliveries_relationship_check" CHECK (("buddy_email_deliveries"."kind"='FRIEND_INVITE' and "buddy_email_deliveries"."partnership_id" is null) or ("buddy_email_deliveries"."kind"<>'FRIEND_INVITE' and "buddy_email_deliveries"."partnership_id" is not null)),
	CONSTRAINT "buddy_email_deliveries_status_check" CHECK ("buddy_email_deliveries"."status" in ('PENDING','PROCESSING','SENT','FAILED','SKIPPED')),
	CONSTRAINT "buddy_email_deliveries_attempt_check" CHECK ("buddy_email_deliveries"."attempt_count" between 0 and 5)
);
--> statement-breakpoint
ALTER TABLE "buddy_email_deliveries" ADD CONSTRAINT "buddy_email_deliveries_friendship_id_reading_friends_id_fk" FOREIGN KEY ("friendship_id") REFERENCES "public"."reading_friends"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "buddy_email_deliveries" ADD CONSTRAINT "buddy_email_deliveries_partnership_id_streak_partnerships_id_fk" FOREIGN KEY ("partnership_id") REFERENCES "public"."streak_partnerships"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "buddy_email_deliveries" ADD CONSTRAINT "buddy_email_deliveries_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "buddy_email_deliveries" ADD CONSTRAINT "buddy_email_deliveries_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "buddy_email_deliveries_due_idx" ON "buddy_email_deliveries" USING btree ("status","next_attempt_at");