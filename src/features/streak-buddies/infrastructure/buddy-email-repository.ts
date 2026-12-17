import "server-only";

import { and, eq, inArray, lt, lte, or, sql } from "drizzle-orm";
import { db } from "@/db/client";
import {
  buddyEmailDeliveries as deliveries,
  readingFriends,
  streakPartnerships,
  users,
  socialPreferences,
} from "@/db/schema";

import type {
  BuddyEmailKind,
  BuddyEmailClaim,
  BuddyEmailOutcome,
  BuddyEmailRepository,
} from "../application/process-buddy-emails";

function database() {
  if (!db) throw new Error("Database unavailable");
  return db;
}

/** Trusted background worker for committed friendship and streak events. */
export class DrizzleBuddyEmailRepository implements BuddyEmailRepository {
  async claimDue(
    now: Date,
    limit: number,
    senderId?: string,
  ): Promise<BuddyEmailClaim[]> {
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
            senderId ? eq(deliveries.actorId, senderId) : undefined,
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
            senderId ? eq(deliveries.actorId, senderId) : undefined,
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
        kind: r.kind as BuddyEmailKind,
        recipientEmail: r.recipientEmail,
        senderName: r.senderName,
        attemptCount: r.attemptCount,
        claimToken: r.claimToken!,
        createdAt: r.createdAt,
      }));
    });
  }

  async skipReason(claim: BuddyEmailClaim): Promise<string | null> {
    const [row] = await database()
      .select({
        email: users.email,
        friendInviteEmail: socialPreferences.friendInviteEmail,
        streakBuddyEmail: socialPreferences.streakBuddyEmail,
        kind: deliveries.kind,
        recipientId: deliveries.recipientId,
        actorId: deliveries.actorId,
        low: readingFriends.userLowId,
        high: readingFriends.userHighId,
        friendStatus: readingFriends.status,
        friendInviter: readingFriends.invitedByUserId,
        partnershipStatus: streakPartnerships.status,
        partnershipFriendship: streakPartnerships.friendshipId,
        friendshipId: deliveries.friendshipId,
        streakInviter: streakPartnerships.invitedByUserId,
      })
      .from(deliveries)
      .innerJoin(users, eq(users.id, deliveries.recipientId))
      .innerJoin(readingFriends, eq(readingFriends.id, deliveries.friendshipId))
      .leftJoin(
        streakPartnerships,
        eq(streakPartnerships.id, deliveries.partnershipId),
      )
      .leftJoin(socialPreferences, eq(socialPreferences.userId, users.id))
      .where(
        and(
          eq(deliveries.id, claim.deliveryId),
          eq(deliveries.claimToken, claim.claimToken),
          eq(deliveries.status, "PROCESSING"),
        ),
      );
    if (!row) return "RELATIONSHIP_UNAVAILABLE";
    const emailEnabled =
      row.kind === "FRIEND_INVITE"
        ? row.friendInviteEmail
        : row.streakBuddyEmail;
    if (emailEnabled === false) return "EMAIL_DISABLED";
    if (row.email !== claim.recipientEmail) return "RECIPIENT_CHANGED";
    if (
      ![row.low, row.high].includes(row.recipientId) ||
      ![row.low, row.high].includes(row.actorId)
    )
      return "RELATIONSHIP_UNAVAILABLE";
    if (row.kind === "FRIEND_INVITE")
      return row.friendStatus === "PENDING" &&
        row.friendInviter === row.actorId &&
        row.recipientId !== row.actorId
        ? null
        : "INVITATION_INACTIVE";
    if (
      row.friendStatus !== "ACCEPTED" ||
      row.partnershipFriendship !== row.friendshipId
    )
      return "RELATIONSHIP_UNAVAILABLE";
    if (row.kind === "STREAK_INVITE")
      return row.partnershipStatus === "PENDING" &&
        row.streakInviter === row.actorId &&
        row.recipientId !== row.actorId
        ? null
        : "INVITATION_INACTIVE";
    return row.partnershipStatus === "ACTIVE" ? null : "PARTNERSHIP_INACTIVE";
  }

  async finish(claim: BuddyEmailClaim, outcome: BuddyEmailOutcome, now: Date) {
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
