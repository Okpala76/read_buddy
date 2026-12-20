import "server-only";
import { after } from "next/server";

import {
  createInvitePushNotification,
  type InvitePushKind,
} from "../domain/push-notification";
import { ScheduledPushNotificationService } from "./scheduled-push-sender";

/** Called only after a new invitation has committed. */
export function scheduleInvitePush(
  kind: InvitePushKind,
  recipientId: string,
  requestId: string,
) {
  after(async () => {
    try {
      const result = await new ScheduledPushNotificationService().sendToUser(
        recipientId,
        requestId,
        createInvitePushNotification(kind, requestId),
      );
      if (result.status === "FAILED") {
        console.warn("Invitation push failed", kind, result.errorCode);
      }
    } catch {
      console.warn("Invitation push could not be delivered", kind);
    }
  });
}
