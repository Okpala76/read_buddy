"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/server";
import { socialEmailSettingsSchema } from "../domain/social-email-settings";
import { writeSocialEmailSettings } from "../infrastructure/social-email-settings";

export async function updateSocialEmailSettings(input: unknown) {
  const user = await requireAuth();
  const settings = socialEmailSettingsSchema.parse(input);
  const saved = await writeSocialEmailSettings(user.id, settings);
  revalidatePath("/reminders");
  return saved;
}
