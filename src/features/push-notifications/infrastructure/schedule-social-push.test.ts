import { beforeEach, describe, expect, it, vi } from "vitest";

import { scheduleSocialPush } from "./schedule-social-push";

const mocks = vi.hoisted(() => ({
  after: vi.fn<(task: () => Promise<void>) => void>(),
  sendToUser: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("./scheduled-push-sender", () => ({
  ScheduledPushNotificationService: class {
    sendToUser = mocks.sendToUser;
  },
}));

describe("scheduleSocialPush", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sendToUser.mockResolvedValue({ status: "ACCEPTED" });
  });

  it("does not schedule or replay delivery without new committed nudges", () => {
    scheduleSocialPush("NUDGE", []);
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it("rechecks nudge eligibility and opens the notifications bell", async () => {
    const valid = { id: "new-nudge", recipientId: "buddy" };
    const stale = { id: "expired-nudge", recipientId: "other" };
    const eligible = vi.fn(async (target) => target.id === valid.id);

    scheduleSocialPush("NUDGE", [valid, stale], eligible);
    expect(eligible).not.toHaveBeenCalled();
    await mocks.after.mock.calls[0][0]();

    expect(eligible).toHaveBeenCalledWith(stale);
    expect(mocks.sendToUser).toHaveBeenCalledExactlyOnceWith(
      valid.recipientId,
      valid.id,
      expect.objectContaining({
        url: "/dashboard?notifications=open",
        tag: "reading-nudge-new-nudge",
      }),
    );
  });

  it("sends the acceptance only to the provided inviter", async () => {
    scheduleSocialPush("STREAK_ACCEPTED", [
      { id: "partnership", recipientId: "inviter" },
    ]);
    await mocks.after.mock.calls[0][0]();
    expect(mocks.sendToUser).toHaveBeenCalledExactlyOnceWith(
      "inviter",
      "partnership",
      expect.objectContaining({ url: "/friends" }),
    );
  });
});
