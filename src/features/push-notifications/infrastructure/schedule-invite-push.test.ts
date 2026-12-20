import { beforeEach, describe, expect, it, vi } from "vitest";

import { scheduleInvitePush } from "./schedule-invite-push";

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

describe("scheduleInvitePush", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(["FRIEND_INVITE", "STREAK_INVITE"] as const)(
    "delivers %s to the recipient after the response",
    async (kind) => {
      mocks.sendToUser.mockResolvedValue({ status: "ACCEPTED" });
      scheduleInvitePush(kind, "recipient", "request-id");

      expect(mocks.sendToUser).not.toHaveBeenCalled();
      await mocks.after.mock.calls[0][0]();
      expect(mocks.sendToUser).toHaveBeenCalledExactlyOnceWith(
        "recipient",
        "request-id",
        expect.objectContaining({
          url: expect.stringMatching(
            /^\/friends#(?:friend|streak)-invite-request-id$/,
          ),
        }),
      );
    },
  );

  it("contains delivery failures", async () => {
    mocks.sendToUser.mockRejectedValue(new Error("provider unavailable"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      scheduleInvitePush("FRIEND_INVITE", "recipient", "request-id");
      await expect(mocks.after.mock.calls[0][0]()).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });
});
