import "server-only";
import { after } from "next/server";

import { ResendEmailService } from "@/features/reminders/infrastructure/resend-email";
import { ProcessBuddyEmails } from "../application/process-buddy-emails";
import { DrizzleBuddyEmailRepository } from "./buddy-email-repository";

export function dispatchBuddyEmails(now = new Date(), senderId?: string) {
  return new ProcessBuddyEmails(
    new DrizzleBuddyEmailRepository(),
    new ResendEmailService(),
  ).execute(now, senderId);
}

/** Schedule after the relationship transaction commits; cron recovers failures. */
export function scheduleBuddyEmails(actorId: string) {
  after(async () => {
    try {
      await dispatchBuddyEmails(new Date(), actorId);
    } catch {
      console.error("Buddy relationship email worker deferred to cron");
    }
  });
}
