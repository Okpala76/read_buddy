import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ auth: vi.fn(), read: vi.fn() }));
vi.mock("@/lib/auth/server", () => ({ requireAuth: mocks.auth }));
vi.mock("../infrastructure/drizzle-leaderboard-repository", () => ({
  DrizzleLeaderboardRepository: class {
    getLeaderboard = mocks.read;
  },
}));
import { loadLeaderboard } from "./leaderboard-loader";

describe("Authenticated global leaderboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ id: "viewer" });
    mocks.read.mockResolvedValue({ entries: [] });
  });
  it("rejects unauthenticated access before requesting any global statistics", async () => {
    mocks.auth.mockRejectedValue(new Error("Unauthorized"));
    await expect(loadLeaderboard(1)).rejects.toThrow("Unauthorized");
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it.each(["-1", "0", "bad", "1.5", "Infinity", ["1", "2"], "100001"])(
    "handles invalid page input %j without an unbounded query",
    async (page) => {
      await loadLeaderboard(page);
      expect(mocks.read).toHaveBeenCalledWith("viewer", 1, expect.any(Date));
    },
  );
  it("takes the viewer identity from authentication, not query parameters", async () => {
    await loadLeaderboard("2");
    expect(mocks.read).toHaveBeenCalledWith("viewer", 2, expect.any(Date));
  });
});
