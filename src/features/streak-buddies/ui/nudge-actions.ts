"use server";

import { desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db } from "@/db/client";
import { streakNudges, users } from "@/db/schema";
import { scheduleSocialPush } from "@/features/push-notifications/infrastructure/schedule-social-push";
import { requireAuth } from "@/lib/auth/server";
import {
  canPushNudge,
  commitDailyNudges,
} from "../infrastructure/nudge-repository";
import { dispatchNudgeEmails } from "../infrastructure/dispatch-nudge-emails";

function database() {
  if (!db) throw new Error("Database unavailable");
  return db;
}

export async function nudgeMyBuddies() {
  const user = await requireAuth();
  const { nudges, ...result } = await commitDailyNudges(user);
  scheduleSocialPush("NUDGE", nudges, canPushNudge);
  if (result.sent > 0)
    after(async () => {
      try {
        await dispatchNudgeEmails(new Date(), user.id);
      } catch {
        console.error("Buddy nudge email worker deferred to cron");
      }
    });
  revalidatePath("/friends");
  revalidatePath("/notifications");
  return result;
}

/** Private in-app inbox; delivery only to the authenticated recipient. */
export async function getReceivedStreakNudges() {
  const user = await requireAuth();
  return database()
    .select({
      id: streakNudges.id,
      senderName: users.name,
      createdAt: streakNudges.createdAt,
    })
    .from(streakNudges)
    .innerJoin(users, eq(users.id, streakNudges.senderId))
    .where(eq(streakNudges.recipientId, user.id))
    .orderBy(desc(streakNudges.createdAt))
    .limit(30);
}
