import "server-only";

import { ResendEmailService } from "@/features/reminders/infrastructure/resend-email";
import { ProcessNudgeEmails } from "../application/process-nudge-emails";
import { DrizzleNudgeEmailRepository } from "./nudge-email-repository";

export function dispatchNudgeEmails(now = new Date(), senderId?: string) {
  return new ProcessNudgeEmails(
    new DrizzleNudgeEmailRepository(),
    new ResendEmailService(),
  ).execute(now, senderId);
}
