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
  readingFriends,
  readingSessions,
  reminderPreferences,
  streakPartnerships,
  streakNudges,
  nudgeEmailDeliveries,
  users,
} from "@/db/schema";
import { ProcessNudgeEmails } from "../application/process-nudge-emails";
vi.mock("server-only", () => ({}));
describe.runIf(process.env.RUN_DATABASE_INTEGRATION_TESTS === "true")(
  "Buddy nudge email outbox",
  () => {
    let db: NonNullable<typeof import("@/db/client").db>;
    let pool: NonNullable<typeof import("@/db/client").databasePool>;
    let nudges: typeof import("./nudge-repository");
    let repo: import("./nudge-email-repository").DrizzleNudgeEmailRepository;
    const senderId = crypto.randomUUID(),
      recipientId = crypto.randomUUID();
    const now = new Date("2026-11-29T12:00:00Z");
    const sender = { sendNudge: vi.fn() };
    const queue = () =>
      nudges.sendDailyNudges({ id: senderId, timezone: "UTC" }, now);
    const process = (at = now) =>
      new ProcessNudgeEmails(repo, sender).execute(at, senderId);
    beforeAll(async () => {
      const client = await import("@/db/client");
      db = client.db!;
      pool = client.databasePool!;
      nudges = await import("./nudge-repository");
      const { DrizzleNudgeEmailRepository } =
        await import("./nudge-email-repository");
      repo = new DrizzleNudgeEmailRepository();
    });
    async function reading(userId: string) {
      const [book] = await db
        .insert(books)
        .values({
          userId,
          title: "Private",
          author: "Private",
          totalPages: 100,
        })
        .returning();
      await db.insert(readingSessions).values({
        userId,
        bookId: book.id,
        startPage: 0,
        endPage: 1,
        pagesRead: 1,
        readAt: now,
      });
    }
    beforeEach(async () => {
      sender.sendNudge.mockReset().mockResolvedValue({
        status: "ACCEPTED",
        providerMessageId: "message",
      });
      await db.insert(users).values(
        [senderId, recipientId].map((id) => ({
          id,
          email: `${id}@example.com`,
          name: id === senderId ? "Your buddy" : "Reader",
          timezone: "UTC",
        })),
      );
      await reading(senderId);
      const ids = [senderId, recipientId].sort();
      const [friend] = await db
        .insert(readingFriends)
        .values({
          userLowId: ids[0],
          userHighId: ids[1],
          invitedByUserId: senderId,
          status: "ACCEPTED",
        })
        .returning();
      await db.insert(streakPartnerships).values({
        friendshipId: friend.id,
        invitedByUserId: senderId,
        status: "ACTIVE",
      });
      await db
        .insert(reminderPreferences)
        .values({ userId: recipientId, enabled: true, emailEnabled: true });
    });
    afterEach(async () => {
      await db.delete(users).where(inArray(users.id, [senderId, recipientId]));
    });
    afterAll(async () => {
      if (pool) await pool.end();
    });
    async function delivery() {
      const [row] = await db
        .select({ delivery: nudgeEmailDeliveries })
        .from(nudgeEmailDeliveries)
        .innerJoin(
          streakNudges,
          eq(streakNudges.id, nudgeEmailDeliveries.nudgeId),
        )
        .where(eq(streakNudges.senderId, senderId));
      return row?.delivery;
    }
    it("atomically creates one email per nudge despite concurrent clicks and workers", async () => {
      await Promise.all([queue(), queue(), queue()]);
      const results = await Promise.all([process(), process(), process()]);
      expect(results.reduce((sum, r) => sum + r.sent, 0)).toBe(1);
      expect(sender.sendNudge).toHaveBeenCalledOnce();
      expect(await delivery()).toMatchObject({
        status: "SENT",
        attemptCount: 1,
        providerMessageId: "message",
      });
    });
    it("only exposes new, valid nudge recipients to device push", async () => {
      const actor = { id: senderId, timezone: "UTC" };
      const [first, second] = await Promise.all([
        nudges.commitDailyNudges(actor, now),
        nudges.commitDailyNudges(actor, now),
      ]);
      const targets = [...first.nudges, ...second.nudges];
      expect(targets).toHaveLength(1);
      const [target] = targets;
      expect(target.recipientId).toBe(recipientId);
      expect(await nudges.canPushNudge(target, now)).toBe(true);
      expect(
        await nudges.canPushNudge({ ...target, recipientId: senderId }, now),
      ).toBe(false);
      expect(
        await nudges.canPushNudge(target, new Date("2026-11-30T00:00:00Z")),
      ).toBe(false);
      await db
        .update(reminderPreferences)
        .set({ emailEnabled: false })
        .where(eq(reminderPreferences.userId, recipientId));
      expect(await nudges.canPushNudge(target, now)).toBe(true);
      await db
        .update(streakPartnerships)
        .set({ status: "PAUSED", pausedByUserId: senderId })
        .where(eq(streakPartnerships.invitedByUserId, senderId));
      expect(await nudges.canPushNudge(target, now)).toBe(false);
    });
    it("retries temporary failures with the same immutable payload and delivery ID", async () => {
      await queue();
      sender.sendNudge.mockResolvedValueOnce({
        status: "FAILED",
        classification: "RETRYABLE",
        errorCode: "RESEND_TIMEOUT",
      });
      expect((await process()).retryScheduled).toBe(1);
      expect((await process()).claimed).toBe(0);
      expect((await process(new Date(now.getTime() + 60_000))).sent).toBe(1);
      expect(sender.sendNudge.mock.calls[0][0]).toEqual(
        sender.sendNudge.mock.calls[1][0],
      );
      expect((await delivery())?.attemptCount).toBe(2);
    });
    it.each(["emailEnabled", "enabled"] as const)(
      "honors disabled %s at dispatch without removing the in-app nudge",
      async (field) => {
        await queue();
        await db
          .update(reminderPreferences)
          .set({ [field]: false })
          .where(eq(reminderPreferences.userId, recipientId));
        expect((await process()).skipped).toBe(1);
        expect(sender.sendNudge).not.toHaveBeenCalled();
        expect(await delivery()).toMatchObject({
          status: "SKIPPED",
          errorCode: "EMAIL_DISABLED",
        });
        expect(
          await db
            .select()
            .from(streakNudges)
            .where(eq(streakNudges.recipientId, recipientId)),
        ).toHaveLength(1);
      },
    );
    it("skips a recipient who has read since the nudge", async () => {
      await queue();
      await reading(recipientId);
      const row = await delivery();
      expect(
        await nudges.canPushNudge({ id: row!.nudgeId, recipientId }, now),
      ).toBe(false);
      expect((await process()).skipped).toBe(1);
      expect((await delivery())?.errorCode).toBe("ALREADY_READ_TODAY");
      expect(sender.sendNudge).not.toHaveBeenCalled();
    });
    it("skips a friendship removed while the email was pending", async () => {
      await queue();
      await db
        .update(readingFriends)
        .set({ status: "DECLINED" })
        .where(eq(readingFriends.invitedByUserId, senderId));
      expect((await process()).skipped).toBe(1);
      expect(sender.sendNudge).not.toHaveBeenCalled();
    });
    it("recovers abandoned claims and rejects a stale worker acknowledgement", async () => {
      await queue();
      const [old] = await repo.claimDue(now, 20, senderId);
      const later = new Date(now.getTime() + 6 * 60_000);
      expect((await process(later)).sent).toBe(1);
      expect(await repo.finish(old, { status: "FAILED" }, later)).toBe(false);
      expect((await delivery())?.status).toBe("SENT");
    });
    it("does not send a delayed alert after the recipient's reading day ends", async () => {
      await queue();
      expect((await process(new Date("2026-11-30T00:01:00Z"))).skipped).toBe(1);
      expect((await delivery())?.errorCode).toBe("NUDGE_DAY_ENDED");
      expect(sender.sendNudge).not.toHaveBeenCalled();
    });
    it("does not send to an old address after the recipient changes email", async () => {
      await queue();
      await db
        .update(users)
        .set({ email: `${recipientId}-changed@example.com` })
        .where(eq(users.id, recipientId));
      expect((await process()).skipped).toBe(1);
      expect((await delivery())?.errorCode).toBe("RECIPIENT_CHANGED");
      expect(sender.sendNudge).not.toHaveBeenCalled();
    });
    it("terminates a worker crash on the final attempt", async () => {
      await queue();
      const [claim] = await repo.claimDue(now, 20, senderId);
      await db
        .update(nudgeEmailDeliveries)
        .set({ attemptCount: 5 })
        .where(eq(nudgeEmailDeliveries.id, claim.deliveryId));
      expect(
        (await process(new Date(now.getTime() + 6 * 60_000))).claimed,
      ).toBe(0);
      expect((await delivery())?.status).toBe("FAILED");
      expect(sender.sendNudge).not.toHaveBeenCalled();
    });
    it("never replays old nudges that have no queued email", async () => {
      await queue();
      await db
        .delete(nudgeEmailDeliveries)
        .where(eq(nudgeEmailDeliveries.id, (await delivery())!.id));
      expect((await process()).claimed).toBe(0);
      expect(sender.sendNudge).not.toHaveBeenCalled();
    });
    it("expires work before the provider's 24-hour idempotency window ends", async () => {
      await queue();
      expect(
        (await process(new Date(now.getTime() + 24 * 60 * 60_000))).claimed,
      ).toBe(0);
      expect((await delivery())?.status).toBe("FAILED");
      expect(sender.sendNudge).not.toHaveBeenCalled();
    });
  },
);
