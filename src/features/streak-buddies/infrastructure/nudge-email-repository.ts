import "server-only";

import { and, eq, inArray, lt, lte, or, sql } from "drizzle-orm";
import { db } from "@/db/client";
import {
  nudgeEmailDeliveries as deliveries,
  streakNudges,
  users,
  socialPreferences,
} from "@/db/schema";
import { getUserDayUtcRange } from "@/features/analytics/domain";
import { localDayKey } from "../domain/nudge";
import type {
  NudgeEmailClaim,
  NudgeEmailOutcome,
  NudgeEmailRepository,
} from "../application/process-nudge-emails";

function database() {
  if (!db) throw new Error("Database unavailable");
  return db;
}

/** Trusted background worker. Recipient identity comes only from committed nudges. */
export class DrizzleNudgeEmailRepository implements NudgeEmailRepository {
  async claimDue(
    now: Date,
    limit: number,
    senderId?: string,
  ): Promise<NudgeEmailClaim[]> {
    return database().transaction(async (tx) => {
      const staleBefore = new Date(now.getTime() - 5 * 60_000);
      // Stop exhausted/crashed and expired work, including the final crashed attempt.
      await tx
        .update(deliveries)
        .set({
          status: "FAILED",
          errorCode: "DELIVERY_EXPIRED_OR_EXHAUSTED",
          claimToken: null,
          lockedAt: null,
          updatedAt: now,
        })
        .where(
          and(
            inArray(deliveries.status, ["PENDING", "PROCESSING"]),
            or(
              eq(deliveries.status, "PENDING"),
              lte(deliveries.lockedAt, staleBefore),
            ),
            or(
              lt(
                deliveries.createdAt,
                new Date(now.getTime() - 23 * 60 * 60_000),
              ),
              sql`${deliveries.attemptCount} >= 5`,
            ),
            senderId
              ? sql`exists (select 1 from streak_nudges n where n.id = ${deliveries.nudgeId} and n.sender_id = ${senderId}::uuid)`
              : undefined,
          ),
        );
      const rows = await tx
        .select({ id: deliveries.id })
        .from(deliveries)
        .where(
          and(
            or(
              and(
                eq(deliveries.status, "PENDING"),
                lte(deliveries.nextAttemptAt, now),
              ),
              and(
                eq(deliveries.status, "PROCESSING"),
                lte(deliveries.lockedAt, staleBefore),
              ),
            ),
            lt(deliveries.attemptCount, 5),
            senderId
              ? sql`exists (select 1 from streak_nudges n where n.id = ${deliveries.nudgeId} and n.sender_id = ${senderId}::uuid)`
              : undefined,
          ),
        )
        .orderBy(deliveries.createdAt)
        .limit(limit)
        .for("update", { skipLocked: true });
      if (!rows.length) return [];
      const claimed = await tx
        .update(deliveries)
        .set({
          status: "PROCESSING",
          lockedAt: now,
          claimToken: crypto.randomUUID(),
          attemptCount: sql`${deliveries.attemptCount} + 1`,
          updatedAt: now,
        })
        .where(
          inArray(
            deliveries.id,
            rows.map((r) => r.id),
          ),
        )
        .returning();
      return claimed.map((r) => ({
        deliveryId: r.id,
        nudgeId: r.nudgeId,
        recipientEmail: r.recipientEmail,
        senderName: r.senderName,
        attemptCount: r.attemptCount,
        claimToken: r.claimToken!,
        createdAt: r.createdAt,
      }));
    });
  }

  async skipReason(claim: NudgeEmailClaim, now: Date): Promise<string | null> {
    const [row] = await database()
      .select({
        recipientId: streakNudges.recipientId,
        recipientDay: streakNudges.recipientDay,
        timezone: users.timezone,
        email: users.email,
        emailEnabled: socialPreferences.nudgeEmail,
        receiveNudges: socialPreferences.receiveNudges,
        activeBuddy: sql<boolean>`exists (
        select 1 from reading_friends f join streak_partnerships p on p.friendship_id=f.id
        where f.status='ACCEPTED' and p.status='ACTIVE' and
        ((f.user_low_id=${streakNudges.senderId} and f.user_high_id=${streakNudges.recipientId})
        or (f.user_high_id=${streakNudges.senderId} and f.user_low_id=${streakNudges.recipientId}))
      )`,
      })
      .from(streakNudges)
      .innerJoin(users, eq(users.id, streakNudges.recipientId))
      .leftJoin(socialPreferences, eq(socialPreferences.userId, users.id))
      .where(eq(streakNudges.id, claim.nudgeId));
    if (!row) return "NUDGE_UNAVAILABLE";
    if (row.receiveNudges === false || row.emailEnabled === false)
      return "EMAIL_DISABLED";
    if (!row.activeBuddy) return "PARTNERSHIP_INACTIVE";
    if (row.email !== claim.recipientEmail) return "RECIPIENT_CHANGED";
    if (localDayKey(now, row.timezone) !== row.recipientDay)
      return "NUDGE_DAY_ENDED";
    const range = getUserDayUtcRange(now, row.timezone);
    const read = await database().execute(
      sql`select 1 from reading_sessions where user_id=${row.recipientId}::uuid and read_at >= ${range.startDate.toISOString()}::timestamptz and read_at <= ${now.toISOString()}::timestamptz limit 1`,
    );
    return read.rows.length ? "ALREADY_READ_TODAY" : null;
  }

  async finish(claim: NudgeEmailClaim, outcome: NudgeEmailOutcome, now: Date) {
    const updated = await database()
      .update(deliveries)
      .set({
        ...outcome,
        errorCode: outcome.errorCode ?? null,
        providerMessageId: outcome.providerMessageId ?? null,
        claimToken: null,
        lockedAt: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(deliveries.id, claim.deliveryId),
          eq(deliveries.status, "PROCESSING"),
          eq(deliveries.claimToken, claim.claimToken),
        ),
      )
      .returning({ id: deliveries.id });
    return updated.length === 1;
  }
}
