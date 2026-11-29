import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { streakNudges } from "./streak-nudges";

export const nudgeEmailDeliveries = pgTable(
  "nudge_email_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nudgeId: uuid("nudge_id")
      .notNull()
      .unique()
      .references(() => streakNudges.id, { onDelete: "cascade" }),
    recipientEmail: text("recipient_email").notNull(),
    senderName: text("sender_name").notNull(),
    status: text("status").notNull().default("PENDING"),
    attemptCount: integer("attempt_count").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    claimToken: uuid("claim_token"),
    providerMessageId: text("provider_message_id"),
    errorCode: text("error_code"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("nudge_email_deliveries_due_idx").on(t.status, t.nextAttemptAt),
    check(
      "nudge_email_deliveries_status_check",
      sql`${t.status} in ('PENDING','PROCESSING','SENT','FAILED','SKIPPED')`,
    ),
    check(
      "nudge_email_deliveries_attempt_check",
      sql`${t.attemptCount} between 0 and 5`,
    ),
  ],
);
