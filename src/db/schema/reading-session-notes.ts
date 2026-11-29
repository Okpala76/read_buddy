import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { readingSessions } from "./reading-sessions";

export const readingSessionNotes = pgTable(
  "reading_session_notes",
  {
    sessionId: uuid("session_id")
      .primaryKey()
      .references(() => readingSessions.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "reading_session_notes_length_check",
      sql`char_length(${t.content}) <= 4000`,
    ),
  ],
);
