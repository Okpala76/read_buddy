import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { socialPreferences } from "@/db/schema";
import {
  defaultSocialEmailSettings,
  type SocialEmailSettings,
} from "../domain/social-email-settings";

function database() {
  if (!db) throw new Error("Database unavailable");
  return db;
}

export async function readSocialEmailSettings(
  userId: string,
): Promise<SocialEmailSettings> {
  const [settings] = await database()
    .select({
      friendInviteEmail: socialPreferences.friendInviteEmail,
      streakBuddyEmail: socialPreferences.streakBuddyEmail,
      nudgeEmail: socialPreferences.nudgeEmail,
    })
    .from(socialPreferences)
    .where(eq(socialPreferences.userId, userId));
  return settings ?? { ...defaultSocialEmailSettings };
}

export async function writeSocialEmailSettings(
  userId: string,
  settings: SocialEmailSettings,
) {
  await database()
    .insert(socialPreferences)
    .values({ userId, ...settings })
    .onConflictDoUpdate({ target: socialPreferences.userId, set: settings });
  return settings;
}
