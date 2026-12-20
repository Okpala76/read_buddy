import "server-only";

import { and, eq, gte, lte, or, sql } from "drizzle-orm";
import { db } from "@/db/client";
import {
  readingFriends,
  readingSessions,
  streakNudgeBatches,
  streakNudges,
  streakPartnerships,
  users,
  nudgeEmailDeliveries,
} from "@/db/schema";
import { getUserDayUtcRange } from "@/features/analytics/domain";
import { localDayKey } from "../domain/nudge";

function database() {
  if (!db) throw new Error("Database unavailable");
  return db;
}

/** One optional nudge action per sender-local day. Every recipient can receive
 * at most one nudge on their own local day, even from multiple buddies. */
export async function sendDailyNudges(
  user: { id: string; timezone: string },
  now = new Date(),
) {
  const { sent, skipped, alreadySent } = await commitDailyNudges(user, now);
  return { sent, skipped, alreadySent };
}

export async function commitDailyNudges(
  user: { id: string; timezone: string },
  now = new Date(),
) {
  const senderDay = localDayKey(now, user.timezone);
  const day = getUserDayUtcRange(now, user.timezone);
  const result = await database().transaction(async (tx) => {
    const [sender] = await tx
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, user.id));
    const read = await tx
      .select({ id: readingSessions.id })
      .from(readingSessions)
      .where(
        and(
          eq(readingSessions.userId, user.id),
          gte(readingSessions.readAt, day.startDate),
          lte(readingSessions.readAt, day.endDate),
        ),
      )
      .limit(1);
    if (!read.length)
      throw new Error(
        "Record your first reading session before nudging buddies.",
      );

    const inserted = await tx
      .insert(streakNudgeBatches)
      .values({
        senderId: user.id,
        senderDay,
      })
      .onConflictDoNothing()
      .returning({ id: streakNudgeBatches.id });
    if (!inserted.length)
      return { sent: 0, skipped: 0, alreadySent: true, nudges: [] };

    const partnerships = await tx
      .select({
        low: readingFriends.userLowId,
        high: readingFriends.userHighId,
      })
      .from(streakPartnerships)
      .innerJoin(
        readingFriends,
        eq(streakPartnerships.friendshipId, readingFriends.id),
      )
      .where(
        and(
          eq(streakPartnerships.status, "ACTIVE"),
          eq(readingFriends.status, "ACCEPTED"),
          or(
            eq(readingFriends.userLowId, user.id),
            eq(readingFriends.userHighId, user.id),
          ),
        ),
      )
      .for("share", { of: streakPartnerships });
    const ids = [
      ...new Set(partnerships.map((p) => (p.low === user.id ? p.high : p.low))),
    ].sort();
    if (!ids.length)
      return { sent: 0, skipped: 0, alreadySent: false, nudges: [] };
    const recipients = await tx
      .select({ id: users.id, timezone: users.timezone, email: users.email })
      .from(users)
      .where(or(...ids.map((id) => eq(users.id, id))));
    const nudges: { id: string; recipientId: string }[] = [];
    for (const recipient of recipients.sort((a, b) =>
      a.id.localeCompare(b.id),
    )) {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, recipient.id))
        .for("update");
      const recipientRange = getUserDayUtcRange(now, recipient.timezone);
      const alreadyRead = await tx
        .select({ id: readingSessions.id })
        .from(readingSessions)
        .where(
          and(
            eq(readingSessions.userId, recipient.id),
            gte(readingSessions.readAt, recipientRange.startDate),
            lte(readingSessions.readAt, recipientRange.endDate),
          ),
        )
        .limit(1);
      if (alreadyRead.length) continue;
      const created = await tx
        .insert(streakNudges)
        .values({
          batchId: inserted[0].id,
          senderId: user.id,
          recipientId: recipient.id,
          recipientDay: localDayKey(now, recipient.timezone),
          createdAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: streakNudges.id });
      if (created.length) {
        await tx.insert(nudgeEmailDeliveries).values({
          nudgeId: created[0].id,
          recipientEmail: recipient.email,
          senderName: sender?.name?.trim() || "Your streak buddy",
          createdAt: now,
          updatedAt: now,
          nextAttemptAt: now,
        });
        nudges.push({ id: created[0].id, recipientId: recipient.id });
      }
    }
    return {
      sent: nudges.length,
      skipped: recipients.length - nudges.length,
      alreadySent: false,
      nudges,
    };
  });
  return result;
}

/** Validate the committed nudge immediately before device delivery. */
export async function canPushNudge(
  target: { id: string; recipientId: string },
  now = new Date(),
): Promise<boolean> {
  const [nudge] = await database()
    .select({
      recipientDay: streakNudges.recipientDay,
      timezone: users.timezone,
      active: sql<boolean>`exists (
        select 1 from streak_partnerships p
        join reading_friends f on f.id = p.friendship_id
        where p.status = 'ACTIVE' and f.status = 'ACCEPTED'
        and ((f.user_low_id = ${streakNudges.senderId} and f.user_high_id = ${streakNudges.recipientId})
          or (f.user_high_id = ${streakNudges.senderId} and f.user_low_id = ${streakNudges.recipientId}))
      )`,
    })
    .from(streakNudges)
    .innerJoin(users, eq(users.id, streakNudges.recipientId))
    .where(
      and(
        eq(streakNudges.id, target.id),
        eq(streakNudges.recipientId, target.recipientId),
      ),
    );
  if (
    !nudge?.active ||
    localDayKey(now, nudge.timezone) !== nudge.recipientDay
  ) {
    return false;
  }
  const day = getUserDayUtcRange(now, nudge.timezone);
  const read = await database()
    .select({ id: readingSessions.id })
    .from(readingSessions)
    .where(
      and(
        eq(readingSessions.userId, target.recipientId),
        gte(readingSessions.readAt, day.startDate),
        lte(readingSessions.readAt, now),
      ),
    )
    .limit(1);
  return read.length === 0;
}
