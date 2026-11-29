import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  unique,
} from "drizzle-orm/pg-core";
import { readingFriends } from "./reading-friends";
import { streakPartnerships } from "./streak-partnerships";
import { users } from "./users";

export const buddyEmailDeliveries = pgTable(
  "buddy_email_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id").notNull(),
    kind: text("kind").notNull(),
    friendshipId: uuid("friendship_id")
      .notNull()
      .references(() => readingFriends.id, { onDelete: "cascade" }),
    partnershipId: uuid("partnership_id").references(
      () => streakPartnerships.id,
      { onDelete: "cascade" },
    ),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    recipientId: uuid("recipient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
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
    unique("buddy_email_deliveries_event_recipient_unique").on(
      t.eventId,
      t.recipientId,
    ),
    check(
      "buddy_email_deliveries_kind_check",
      sql`${t.kind} in ('FRIEND_INVITE','STREAK_INVITE','STREAK_ACCEPTED')`,
    ),
    check(
      "buddy_email_deliveries_relationship_check",
      sql`(${t.kind}='FRIEND_INVITE' and ${t.partnershipId} is null) or (${t.kind}<>'FRIEND_INVITE' and ${t.partnershipId} is not null)`,
    ),
    index("buddy_email_deliveries_due_idx").on(t.status, t.nextAttemptAt),
    check(
      "buddy_email_deliveries_status_check",
      sql`${t.status} in ('PENDING','PROCESSING','SENT','FAILED','SKIPPED')`,
    ),
    check(
      "buddy_email_deliveries_attempt_check",
      sql`${t.attemptCount} between 0 and 5`,
    ),
  ],
);
