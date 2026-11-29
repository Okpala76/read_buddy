// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { saveReadingNote } from "./session-note-actions";
const m = vi.hoisted(() => ({
  auth: vi.fn(),
  save: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("@/lib/auth/server", () => ({ requireAuth: m.auth }));
vi.mock("../infrastructure/session-note-repository", () => ({
  saveSessionNote: m.save,
}));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidate }));
const sessionId = "550e8400-e29b-41d4-a716-446655440001";
beforeEach(() => {
  vi.resetAllMocks();
  m.auth.mockResolvedValue({ id: "owner" });
});
it("uses authenticated ownership, trims text and permits clearing", async () => {
  expect(
    await saveReadingNote({
      sessionId,
      content: "  Learned about courage  ",
      userId: "forged",
    }),
  ).toEqual({ content: "Learned about courage" });
  expect(m.save).toHaveBeenCalledWith(
    "owner",
    sessionId,
    "Learned about courage",
  );
  await saveReadingNote({ sessionId, content: "" });
  expect(m.save).toHaveBeenLastCalledWith("owner", sessionId, "");
});
it.each([
  { sessionId: "bad", content: "x" },
  { sessionId, content: "x".repeat(4001) },
])("rejects invalid input", async (input) => {
  await expect(saveReadingNote(input)).rejects.toThrow();
  expect(m.save).not.toHaveBeenCalled();
});
it("requires authentication before saving", async () => {
  m.auth.mockRejectedValue(new Error("Unauthorized"));
  await expect(
    saveReadingNote({ sessionId, content: "hello" }),
  ).rejects.toThrow("Unauthorized");
  expect(m.save).not.toHaveBeenCalled();
});
