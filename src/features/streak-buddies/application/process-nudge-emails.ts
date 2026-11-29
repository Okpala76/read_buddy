import type { ReminderEmailSendResult } from "@/features/reminders/application";

export interface NudgeEmailInput {
  deliveryId: string;
  recipientEmail: string;
  senderName: string;
}
export interface NudgeEmailClaim extends NudgeEmailInput {
  claimToken: string;
  nudgeId: string;
  attemptCount: number;
  createdAt: Date;
}
export interface NudgeEmailSender {
  sendNudge(input: NudgeEmailInput): Promise<ReminderEmailSendResult>;
}
export type NudgeEmailOutcome = {
  status: "SENT" | "PENDING" | "FAILED" | "SKIPPED";
  errorCode?: string;
  providerMessageId?: string;
  nextAttemptAt?: Date;
};
export interface NudgeEmailRepository {
  claimDue(
    now: Date,
    limit: number,
    senderId?: string,
  ): Promise<NudgeEmailClaim[]>;
  skipReason(claim: NudgeEmailClaim, now: Date): Promise<string | null>;
  finish(
    claim: NudgeEmailClaim,
    outcome: NudgeEmailOutcome,
    now: Date,
  ): Promise<boolean>;
}

const RETRY_DELAYS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000];

export class ProcessNudgeEmails {
  constructor(
    private readonly repository: NudgeEmailRepository,
    private readonly sender: NudgeEmailSender,
  ) {}

  async execute(now = new Date(), senderId?: string) {
    const claims = await this.repository.claimDue(now, 20, senderId);
    const counts = {
      claimed: claims.length,
      sent: 0,
      skipped: 0,
      retryScheduled: 0,
      failed: 0,
      unresolved: 0,
    };
    for (const claim of claims) {
      try {
        const reason = await this.repository.skipReason(claim, now);
        let outcome: NudgeEmailOutcome;
        if (reason) outcome = { status: "SKIPPED", errorCode: reason };
        else {
          // Never pass claim metadata or database fields to the provider.
          const result = await this.sender.sendNudge({
            deliveryId: claim.deliveryId,
            recipientEmail: claim.recipientEmail,
            senderName: claim.senderName,
          });
          if (result.status === "ACCEPTED")
            outcome = {
              status: "SENT",
              providerMessageId: result.providerMessageId,
            };
          else {
            const delay = RETRY_DELAYS[claim.attemptCount - 1];
            const retry =
              result.classification === "RETRYABLE" && delay !== undefined;
            outcome = {
              status: retry ? "PENDING" : "FAILED",
              errorCode: result.errorCode,
              ...(retry
                ? { nextAttemptAt: new Date(now.getTime() + delay) }
                : {}),
            };
          }
        }
        const saved = await this.repository.finish(claim, outcome, now);
        if (!saved) counts.unresolved++;
        else if (outcome.status === "SENT") counts.sent++;
        else if (outcome.status === "SKIPPED") counts.skipped++;
        else if (outcome.status === "PENDING") counts.retryScheduled++;
        else counts.failed++;
      } catch {
        // Leave the lease for recovery. Never log recipient addresses or provider payloads.
        counts.unresolved++;
      }
    }
    return counts;
  }
}
