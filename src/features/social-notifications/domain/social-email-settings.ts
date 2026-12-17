import { z } from "zod";

export const socialEmailSettingsSchema = z
  .object({
    friendInviteEmail: z.boolean(),
    streakBuddyEmail: z.boolean(),
    nudgeEmail: z.boolean(),
  })
  .strict();

export type SocialEmailSettings = z.infer<typeof socialEmailSettingsSchema>;

export const defaultSocialEmailSettings: SocialEmailSettings = {
  friendInviteEmail: true,
  streakBuddyEmail: true,
  nudgeEmail: true,
};
