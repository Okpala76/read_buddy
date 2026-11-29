import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ProcessNudgeEmails,
  type NudgeEmailClaim,
} from "./process-nudge-emails";

const now = new Date("2026-11-29T12:00:00Z");
const claim: NudgeEmailClaim = {
  deliveryId: "delivery",
  nudgeId: "nudge",
  recipientEmail: "recipient@example.com",
  senderName: "Buddy",
  claimToken: "lease",
  attemptCount: 1,
  createdAt: now,
};
const repo = { claimDue: vi.fn(), skipReason: vi.fn(), finish: vi.fn() };
const sender = { sendNudge: vi.fn() };
const useCase = new ProcessNudgeEmails(repo, sender);
beforeEach(() => {
  vi.clearAllMocks();
  repo.claimDue.mockResolvedValue([claim]);
  repo.skipReason.mockResolvedValue(null);
  repo.finish.mockResolvedValue(true);
  sender.sendNudge.mockResolvedValue({
    status: "ACCEPTED",
    providerMessageId: "message",
  });
});
describe("Buddy nudge email dispatch", () => {
  it("uses only the committed recipient and sender snapshot", async () => {
    expect((await useCase.execute(now, "sender")).sent).toBe(1);
    expect(repo.claimDue).toHaveBeenCalledWith(now, 20, "sender");
    expect(sender.sendNudge).toHaveBeenCalledWith({
      deliveryId: "delivery",
      recipientEmail: "recipient@example.com",
      senderName: "Buddy",
    });
  });
  it.each([
    "EMAIL_DISABLED",
    "ALREADY_READ_TODAY",
    "PARTNERSHIP_INACTIVE",
    "NUDGE_DAY_ENDED",
    "RECIPIENT_CHANGED",
  ])("skips %s without calling Resend", async (reason) => {
    repo.skipReason.mockResolvedValue(reason);
    expect((await useCase.execute(now)).skipped).toBe(1);
    expect(sender.sendNudge).not.toHaveBeenCalled();
    expect(repo.finish).toHaveBeenCalledWith(
      claim,
      { status: "SKIPPED", errorCode: reason },
      now,
    );
  });
  it("schedules a retry for temporary provider failures", async () => {
    sender.sendNudge.mockResolvedValue({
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
      sender.sendNudge.mockResolvedValue({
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
    sender.sendNudge.mockResolvedValue({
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
    sender.sendNudge.mockRejectedValueOnce(new Error("Network"));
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
