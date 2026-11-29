import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inArray } from "drizzle-orm";
import { books, readingSessions, users } from "@/db/schema";

vi.mock("server-only", () => ({}));

describe.runIf(process.env.RUN_DATABASE_INTEGRATION_TESTS === "true")(
  "Global streak leaderboard",
  () => {
    const ids = Array.from({ length: 60 }, () => crypto.randomUUID());
    const now = new Date("2040-01-10T00:30:00Z");
    let database: NonNullable<typeof import("@/db/client").db>;
    let pool: NonNullable<typeof import("@/db/client").databasePool>;
    let repository: import("./drizzle-leaderboard-repository").DrizzleLeaderboardRepository;

    beforeAll(async () => {
      const client = await import("@/db/client");
      database = client.db!;
      pool = client.databasePool!;
      const { DrizzleLeaderboardRepository } =
        await import("./drizzle-leaderboard-repository");
      repository = new DrizzleLeaderboardRepository();
      await database.insert(users).values(
        ids.map((id, i) => ({
          id,
          email: `${id}@example.com`,
          name: i === 59 ? null : `Leaderboard fixture ${i}`,
          timezone: i === 1 ? "America/Los_Angeles" : "UTC",
        })),
      );
      const savedBooks = await database
        .insert(books)
        .values(
          ids.slice(0, 6).map((id) => ({
            userId: id,
            title: "Private book title",
            author: "Private author",
            totalPages: 1_000_000,
          })),
        )
        .returning();
      async function session(
        i: number,
        readAt: string,
        pagesRead = 1,
        source = "PHYSICAL",
      ) {
        await database.insert(readingSessions).values({
          userId: ids[i],
          bookId: savedBooks.find((b) => b.userId === ids[i])!.id,
          startPage: 0,
          endPage: source === "EPUB" ? 0 : pagesRead,
          pagesRead: source === "EPUB" ? 0 : pagesRead,
          locationsRead: source === "EPUB" ? 30 : 0,
          source,
          readAt: new Date(readAt),
        });
      }
      for (const day of [8, 9, 10])
        await session(0, `2040-01-${String(day).padStart(2, "0")}T00:10:00Z`);
      await session(0, "2040-01-10T00:20:00Z", 5, "PDF");
      // In Los Angeles it is still January 9, so these are three local days.
      for (const day of [7, 8, 9])
        await session(1, `2040-01-0${day}T23:00:00Z`);
      for (const day of [8, 9])
        await session(2, `2040-01-0${day}T12:00:00Z`, 10_000);
      await session(3, "2040-01-08T12:00:00Z", 90);
      for (const day of [9, 10])
        await session(
          4,
          `2040-01-${String(day).padStart(2, "0")}T00:10:00Z`,
          0,
          "EPUB",
        );
      await session(5, "2040-01-11T00:10:00Z", 500);
    });

    afterAll(async () => {
      if (database) {
        await database
          .delete(readingSessions)
          .where(inArray(readingSessions.userId, ids));
        await database.delete(users).where(inArray(users.id, ids));
      }
      if (pool) await pool.end();
    });

    it("ranks consecutive local days, deduplicates sessions, and shares tied ranks regardless of pages", async () => {
      const board = await repository.getLeaderboard(ids[0], 1, now);
      const other = await repository.getLeaderboard(ids[1], 1, now);
      const volume = await repository.getLeaderboard(ids[2], 1, now);
      expect(board.currentUser).toMatchObject({ streak: 3, pagesRead: 8 });
      expect(other.currentUser.streak).toBe(3);
      expect(other.currentUser.rank).toBe(board.currentUser.rank);
      expect(volume.currentUser).toMatchObject({
        streak: 2,
        pagesRead: 20_000,
      });
      expect(volume.currentUser.rank).toBeGreaterThan(board.currentUser.rank);
    });

    it("includes EPUB reading without inventing pages and resets missed-day streaks", async () => {
      const epub = await repository.getLeaderboard(ids[4], 1, now);
      const broken = await repository.getLeaderboard(ids[3], 1, now);
      expect(epub.currentUser).toMatchObject({
        streak: 2,
        pagesRead: 0,
        locationsRead: 60,
      });
      expect(broken.currentUser.streak).toBe(0);
    });

    it("includes new readers automatically and returns their own place across page boundaries", async () => {
      const first = await repository.getLeaderboard(ids[59], 1, now);
      expect(first.totalReaders).toBeGreaterThanOrEqual(60);
      expect(first.entries).toHaveLength(50);
      expect(first.currentUser).toMatchObject({
        name: "ReadOn reader",
        streak: 0,
        pagesRead: 0,
        isCurrentUser: true,
      });
      const final = await repository.getLeaderboard(ids[0], 100_000, now);
      expect(final.page).toBe(final.totalPages);
      expect(final.entries.length).toBeGreaterThan(0);
      expect(final.entries.length).toBeLessThanOrEqual(50);
      expect(final.currentUser.streak).toBe(3);
      expect(final.entries.some((r) => r.isCurrentUser)).toBe(false);
      expect(JSON.stringify(final)).not.toContain("@example.com");
      expect(JSON.stringify(final)).not.toContain("Private book");
      expect(JSON.stringify(final)).not.toContain(ids[0]);
    });

    it("does not count future reading in streaks or totals", async () => {
      const board = await repository.getLeaderboard(ids[5], 1, now);
      expect(board.currentUser).toMatchObject({
        streak: 0,
        pagesRead: 0,
        locationsRead: 0,
      });
    });
  },
);
