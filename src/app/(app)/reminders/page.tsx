import { config } from "@/config/env";
import { DrizzleReminderPreferenceRepository } from "@/features/reminders/infrastructure";
import { RemindersPage as RemindersPageComponent } from "@/features/reminders/ui/components/RemindersPage";
import { requireAuth } from "@/lib/auth/server";
import { readSocialEmailSettings } from "@/features/social-notifications/infrastructure/social-email-settings";

export const runtime = "nodejs";

export default async function RemindersPage() {
  const user = await requireAuth();
  const [preference, socialEmailSettings] = await Promise.all([
    new DrizzleReminderPreferenceRepository().findByUserId(user.id),
    readSocialEmailSettings(user.id),
  ]);
  const persisted = preference?.toPersistence();

  return (
    <RemindersPageComponent
      vapidPublicKey={config.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""}
      socialEmailSettings={socialEmailSettings}
      initialSettings={{
        enabled: persisted?.enabled ?? true,
        emailEnabled: persisted?.emailEnabled ?? true,
        reminderTime: persisted?.reminderTime ?? "19:00:00",
        timezone: user.timezone,
        updatedAt: persisted?.updatedAt.toISOString(),
      }}
    />
  );
}
