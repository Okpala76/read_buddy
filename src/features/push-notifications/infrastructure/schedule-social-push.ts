import "server-only";
import { after } from "next/server";

import { createSocialPushNotification } from "../domain/push-notification";
import { ScheduledPushNotificationService } from "./scheduled-push-sender";

export type SocialPushTarget = { id: string; recipientId: string };

export function scheduleSocialPush(
  kind: "STREAK_ACCEPTED" | "NUDGE",
  targets: SocialPushTarget[],
  stillEligible?: (target: SocialPushTarget) => Promise<boolean>,
) {
  if (!targets.length) return;
  after(async () => {
    const service = new ScheduledPushNotificationService();
    await Promise.all(
      targets.map(async (target) => {
        try {
          if (stillEligible && !(await stillEligible(target))) return;
          const result = await service.sendToUser(
            target.recipientId,
            target.id,
            createSocialPushNotification(kind, target.id),
          );
          if (result.status === "FAILED") {
            console.warn("Social push failed", kind, result.errorCode);
          }
        } catch {
          console.warn("Social push could not be delivered", kind);
        }
      }),
    );
  });
}
