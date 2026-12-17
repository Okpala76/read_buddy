ALTER TABLE "social_preferences" ADD COLUMN "friend_invite_email" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "social_preferences" ADD COLUMN "streak_buddy_email" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "social_preferences" ADD COLUMN "nudge_email" boolean DEFAULT true NOT NULL;--> statement-breakpoint
-- Retain an explicit prior email opt-out, not the daily reminder pause.
INSERT INTO "social_preferences" ("user_id", "friend_invite_email", "streak_buddy_email", "nudge_email")
SELECT "user_id", false, false, false FROM "reminder_preferences" WHERE "email_enabled" = false
ON CONFLICT ("user_id") DO UPDATE SET "friend_invite_email" = false, "streak_buddy_email" = false, "nudge_email" = false;
--> statement-breakpoint
INSERT INTO "reminder_preferences" ("user_id") SELECT "id" FROM "users" ON CONFLICT ("user_id") DO NOTHING;
