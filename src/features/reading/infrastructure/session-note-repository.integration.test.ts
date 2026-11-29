import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { eq, inArray } from "drizzle-orm";
import {
  books,
  readingSessions,
  readingSessionNotes,
  users,
} from "@/db/schema";
vi.mock("server-only", () => ({}));
describe.runIf(process.env.RUN_DATABASE_INTEGRATION_TESTS === "true")(
  "Private reading notes",
  () => {
    let db: NonNullable<typeof import("@/db/client").db>,
      pool: NonNullable<typeof import("@/db/client").databasePool>,
      repo: typeof import("./session-note-repository");
    const owner = crypto.randomUUID(),
      other = crypto.randomUUID();
    let sessionId: string;
    beforeAll(async () => {
      const c = await import("@/db/client");
      db = c.db!;
      pool = c.databasePool!;
      repo = await import("./session-note-repository");
    });
    beforeEach(async () => {
      await db.insert(users).values(
        [owner, other].map((id) => ({
          id,
          email: `${id}@example.com`,
          timezone: "UTC",
        })),
      );
      const [b] = await db
        .insert(books)
        .values({
          userId: owner,
          title: "Book",
          author: "Author",
          totalPages: 100,
        })
        .returning();
      const [s] = await db
        .insert(readingSessions)
        .values({
          userId: owner,
          bookId: b.id,
          startPage: 0,
          endPage: 15,
          pagesRead: 15,
        })
        .returning();
      sessionId = s.id;
    });
    afterEach(async () => {
      await db.delete(readingSessions).where(eq(readingSessions.userId, owner));
      await db.delete(users).where(inArray(users.id, [owner, other]));
    });
    afterAll(async () => {
      if (pool) await pool.end();
    });
    it("saves, edits and clears a private note without changing reading history", async () => {
      const before = await db
        .select()
        .from(readingSessions)
        .where(eq(readingSessions.id, sessionId));
      await repo.saveSessionNote(owner, sessionId, "Courage matters");
      expect(await repo.findSessionNotes(owner, [sessionId])).toEqual({
        [sessionId]: "Courage matters",
      });
      await repo.saveSessionNote(owner, sessionId, "New reflection");
      expect(await repo.findSessionNotes(owner, [sessionId])).toEqual({
        [sessionId]: "New reflection",
      });
      expect(
        await db
          .select()
          .from(readingSessions)
          .where(eq(readingSessions.id, sessionId)),
      ).toEqual(before);
      await repo.saveSessionNote(owner, sessionId, "");
      expect(await repo.findSessionNotes(owner, [sessionId])).toEqual({
        [sessionId]: "",
      });
    });
    it("blocks another user on both insert and update paths and hides content", async () => {
      await expect(
        repo.saveSessionNote(other, sessionId, "Forged"),
      ).rejects.toThrow("not found");
      await repo.saveSessionNote(owner, sessionId, "Secret");
      await expect(
        repo.saveSessionNote(other, sessionId, "Overwrite"),
      ).rejects.toThrow("not found");
      expect(await repo.findSessionNotes(other, [sessionId])).toEqual({});
      expect(await repo.findSessionNotes(owner, [sessionId])).toEqual({
        [sessionId]: "Secret",
      });
    });
    it("enforces database size constraints and cascades note deletion", async () => {
      await expect(
        db
          .insert(readingSessionNotes)
          .values({ sessionId, content: "x".repeat(4001) }),
      ).rejects.toThrow();
      await repo.saveSessionNote(owner, sessionId, "Saved");
      await db.delete(readingSessions).where(eq(readingSessions.id, sessionId));
      expect(
        await db
          .select()
          .from(readingSessionNotes)
          .where(eq(readingSessionNotes.sessionId, sessionId)),
      ).toEqual([]);
    });
    it("supports EPUB sessions without inventing pages", async () => {
      await db
        .update(readingSessions)
        .set({
          source: "EPUB",
          startPage: 0,
          endPage: 0,
          pagesRead: 0,
          locationsRead: 8,
        })
        .where(eq(readingSessions.id, sessionId));
      await repo.saveSessionNote(owner, sessionId, "An EPUB reflection");
      expect(await repo.findSessionNotes(owner, [sessionId])).toEqual({
        [sessionId]: "An EPUB reflection",
      });
    });
  },
);
