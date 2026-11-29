import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ProcessBuddyEmails,
  type BuddyEmailClaim,
} from "./process-buddy-emails";

const now = new Date("2026-11-29T12:00:00Z");
const claim: BuddyEmailClaim = {
  deliveryId: "delivery",
  kind: "STREAK_INVITE",
  recipientEmail: "recipient@example.com",
  senderName: "Buddy",
  claimToken: "lease",
  attemptCount: 1,
  createdAt: now,
};
const repo = { claimDue: vi.fn(), skipReason: vi.fn(), finish: vi.fn() };
const sender = { sendBuddy: vi.fn() };
const useCase = new ProcessBuddyEmails(repo, sender);
beforeEach(() => {
  vi.clearAllMocks();
  repo.claimDue.mockResolvedValue([claim]);
  repo.skipReason.mockResolvedValue(null);
  repo.finish.mockResolvedValue(true);
  sender.sendBuddy.mockResolvedValue({
    status: "ACCEPTED",
    providerMessageId: "message",
  });
});
describe("Buddy relationship email dispatch", () => {
  it("uses only the committed recipient and sender snapshot", async () => {
    expect((await useCase.execute(now, "sender")).sent).toBe(1);
    expect(repo.claimDue).toHaveBeenCalledWith(now, 20, "sender");
    expect(sender.sendBuddy).toHaveBeenCalledWith({
      deliveryId: "delivery",
      recipientEmail: "recipient@example.com",
      senderName: "Buddy",
      kind: "STREAK_INVITE",
    });
  });
  it.each([
    "EMAIL_DISABLED",
    "INVITATION_INACTIVE",
    "PARTNERSHIP_INACTIVE",
    "RELATIONSHIP_UNAVAILABLE",
    "RECIPIENT_CHANGED",
  ])("skips %s without calling Resend", async (reason) => {
    repo.skipReason.mockResolvedValue(reason);
    expect((await useCase.execute(now)).skipped).toBe(1);
    expect(sender.sendBuddy).not.toHaveBeenCalled();
    expect(repo.finish).toHaveBeenCalledWith(
      claim,
      { status: "SKIPPED", errorCode: reason },
      now,
    );
  });
  it("schedules a retry for temporary provider failures", async () => {
    sender.sendBuddy.mockResolvedValue({
      status: "FAILED",
      classification: "RETRYABLE",
      errorCode: "RESEND_TIMEOUT",
    });
    expect((await useCase.execute(now)).retryScheduled).toBe(1);
    expect(repo.finish).toHaveBeenCalledWith(
      claim,
      expect.objectContaining({
        status: "PENDING",
        nextAttemptAt: new Date(now.getTime() + 60_000),
      }),
      now,
    );
  });
  it.each(["PERMANENT", "RETRYABLE"])(
    "stops after five attempts, including %s errors",
    async (classification) => {
      repo.claimDue.mockResolvedValue([{ ...claim, attemptCount: 5 }]);
      sender.sendBuddy.mockResolvedValue({
        status: "FAILED",
        classification,
        errorCode: "RESEND_INVALID_REQUEST",
      });
      expect((await useCase.execute(now)).failed).toBe(1);
      expect(repo.finish).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ status: "FAILED" }),
        now,
      );
    },
  );
  it("does not retry permanent failures", async () => {
    sender.sendBuddy.mockResolvedValue({
      status: "FAILED",
      classification: "PERMANENT",
      errorCode: "PROVIDER_AUTH_ERROR",
    });
    expect((await useCase.execute(now)).failed).toBe(1);
  });
  it("leaves interrupted work for lease recovery and continues processing other recipients", async () => {
    repo.claimDue.mockResolvedValue([
      claim,
      { ...claim, deliveryId: "second" },
    ]);
    sender.sendBuddy.mockRejectedValueOnce(new Error("Network"));
    const result = await useCase.execute(now);
    expect(result).toMatchObject({ sent: 1, unresolved: 1 });
  });
  it("does not report success when another worker has replaced the lease", async () => {
    repo.finish.mockResolvedValue(false);
    expect(await useCase.execute(now)).toMatchObject({
      sent: 0,
      unresolved: 1,
    });
  });
});
