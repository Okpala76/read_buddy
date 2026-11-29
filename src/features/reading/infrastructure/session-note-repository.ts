import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { readingSessions, readingSessionNotes } from "@/db/schema";

function database() {
  if (!db) throw new Error("Database unavailable");
  return db;
}

export async function saveSessionNote(
  userId: string,
  sessionId: string,
  content: string,
) {
  // Atomic ownership check, including the upsert path. Reading progress is immutable.
  const result = await database().execute(sql`
    insert into reading_session_notes (session_id, content, updated_at)
    select id, ${content}, now() from reading_sessions where id=${sessionId}::uuid and user_id=${userId}::uuid
    on conflict (session_id) do update set content=excluded.content, updated_at=excluded.updated_at
    returning session_id
  `);
  if (!result.rows.length) throw new Error("Reading session not found");
}

export async function findSessionNotes(userId: string, sessionIds: string[]) {
  if (!sessionIds.length) return {};
  const rows = await database()
    .select({
      id: readingSessionNotes.sessionId,
      content: readingSessionNotes.content,
    })
    .from(readingSessionNotes)
    .innerJoin(
      readingSessions,
      eq(readingSessions.id, readingSessionNotes.sessionId),
    )
    .where(
      and(
        eq(readingSessions.userId, userId),
        inArray(readingSessionNotes.sessionId, sessionIds),
      ),
    );
  return Object.fromEntries(rows.map((row) => [row.id, row.content]));
}
