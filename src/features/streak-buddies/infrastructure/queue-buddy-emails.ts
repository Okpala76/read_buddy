import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { db } from "@/db/client";
import { buddyEmailDeliveries, users } from "@/db/schema";
import type { BuddyEmailKind } from "../application/process-buddy-emails";
type Transaction = Parameters<
  Parameters<NonNullable<typeof db>["transaction"]>[0]
>[0];

/** Internal port: invoked inside an authorized, locked relationship transition. */
export async function queueBuddyEmails(
  tx: Transaction,
  input: {
    kind: BuddyEmailKind;
    friendshipId: string;
    partnershipId?: string;
    actorId: string;
    recipientIds: string[];
  },
) {
  const people = await tx
    .select({ id: users.id, email: users.email, name: users.name })
    .from(users)
    .where(inArray(users.id, [input.actorId, ...input.recipientIds]));
  const names = new Map(
    people.map((p) => [p.id, p.name?.trim() || "ReadOn reader"]),
  );
  // A new transition invalidates queued emails from the previous invitation cycle.
  await tx
    .update(buddyEmailDeliveries)
    .set({
      status: "SKIPPED",
      errorCode: "RELATIONSHIP_CHANGED",
      claimToken: null,
      lockedAt: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(buddyEmailDeliveries.friendshipId, input.friendshipId),
        input.kind === "FRIEND_INVITE"
          ? eq(buddyEmailDeliveries.kind, "FRIEND_INVITE")
          : inArray(buddyEmailDeliveries.kind, [
              "STREAK_INVITE",
              "STREAK_ACCEPTED",
            ]),
        inArray(buddyEmailDeliveries.status, ["PENDING", "PROCESSING"]),
      ),
    );
  const eventId = crypto.randomUUID();
  const recipients = people.filter((p) => input.recipientIds.includes(p.id));
  if (recipients.length)
    await tx.insert(buddyEmailDeliveries).values(
      recipients.map((p) => ({
        eventId,
        kind: input.kind,
        friendshipId: input.friendshipId,
        partnershipId: input.partnershipId ?? null,
        actorId: input.actorId,
        recipientId: p.id,
        recipientEmail: p.email,
        senderName:
          input.kind === "STREAK_ACCEPTED"
            ? names.get(people.find((other) => other.id !== p.id)!.id)!
            : names.get(input.actorId)!,
      })),
    );
}
