import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  nudge: vi.fn(),
  eligible: vi.fn(),
  push: vi.fn(),
  dispatch: vi.fn(),
  after: vi.fn(),
}));
vi.mock("@/lib/auth/server", () => ({ requireAuth: mocks.auth }));
vi.mock("@/db/client", () => ({ db: undefined }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("../infrastructure/nudge-repository", () => ({
  commitDailyNudges: mocks.nudge,
  canPushNudge: mocks.eligible,
}));
vi.mock(
  "@/features/push-notifications/infrastructure/schedule-social-push",
  () => ({ scheduleSocialPush: mocks.push }),
);
vi.mock("../infrastructure/dispatch-nudge-emails", () => ({
  dispatchNudgeEmails: mocks.dispatch,
}));
import { nudgeMyBuddies } from "./nudge-actions";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ id: "sender", timezone: "UTC" });
  mocks.nudge.mockResolvedValue({
    sent: 1,
    skipped: 0,
    alreadySent: false,
    nudges: [{ id: "nudge", recipientId: "friend" }],
  });
});
describe("Nudge action email integration", () => {
  it("queues the immediate email worker only after the nudge commits", async () => {
    expect(await nudgeMyBuddies()).toEqual({
      sent: 1,
      skipped: 0,
      alreadySent: false,
    });
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith(
      "NUDGE",
      [{ id: "nudge", recipientId: "friend" }],
      mocks.eligible,
    );
    expect(mocks.after).toHaveBeenCalledOnce();
    expect(mocks.dispatch).not.toHaveBeenCalled();
    await mocks.after.mock.calls[0][0]();
    expect(mocks.dispatch).toHaveBeenCalledWith(expect.any(Date), "sender");
  });
  it("does not trigger a second email for duplicate or ineligible nudges", async () => {
    mocks.nudge.mockResolvedValue({
      sent: 0,
      skipped: 0,
      alreadySent: true,
      nudges: [],
    });
    await nudgeMyBuddies();
    expect(mocks.after).not.toHaveBeenCalled();
  });
  it("keeps the saved in-app nudge successful if the background worker fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.dispatch.mockRejectedValue(new Error("Unavailable"));
    await nudgeMyBuddies();
    await expect(mocks.after.mock.calls[0][0]()).resolves.toBeUndefined();
    log.mockRestore();
  });
  it("requires authentication before creating a nudge or email", async () => {
    mocks.auth.mockRejectedValue(new Error("Unauthorized"));
    await expect(nudgeMyBuddies()).rejects.toThrow("Unauthorized");
    expect(mocks.nudge).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();
  });
});
