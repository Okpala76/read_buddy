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
  buddyEmailDeliveries as deliveries,
  readingFriends,
  streakPartnerships,
  reminderPreferences,
  socialPreferences,
  users,
} from "@/db/schema";
import { ProcessBuddyEmails } from "../application/process-buddy-emails";
vi.mock("server-only", () => ({}));
const m = vi.hoisted(() => ({
  auth: vi.fn(),
  schedule: vi.fn(),
  failQueue: false,
}));
vi.mock("@/lib/auth/server", () => ({ requireAuth: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("./dispatch-buddy-emails", () => ({ scheduleBuddyEmails: m.schedule }));
vi.mock("./queue-buddy-emails", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./queue-buddy-emails")>();
  return {
    ...actual,
    queueBuddyEmails: async (
      ...args: Parameters<typeof actual.queueBuddyEmails>
    ) => {
      if (m.failQueue) throw new Error("queue failed");
      return actual.queueBuddyEmails(...args);
    },
  };
});
describe.runIf(process.env.RUN_DATABASE_INTEGRATION_TESTS === "true")(
  "Buddy relationship email outbox",
  () => {
    let db: NonNullable<typeof import("@/db/client").db>,
      pool: NonNullable<typeof import("@/db/client").databasePool>,
      repo: import("./buddy-email-repository").DrizzleBuddyEmailRepository;
    let friend: typeof import("@/features/friends/ui/friend-actions"),
      streak: typeof import("../ui/streak-actions");
    const owner = crypto.randomUUID(),
      recipient = crypto.randomUUID(),
      stranger = crypto.randomUUID();
    beforeAll(async () => {
      const c = await import("@/db/client");
      db = c.db!;
      pool = c.databasePool!;
      repo = new (
        await import("./buddy-email-repository")
      ).DrizzleBuddyEmailRepository();
      friend = await import("@/features/friends/ui/friend-actions");
      streak = await import("../ui/streak-actions");
    });
    beforeEach(async () => {
      vi.clearAllMocks();
      m.failQueue = false;
      await db.insert(users).values(
        [owner, recipient, stranger].map((id) => ({
          id,
          email: `${id}@example.com`,
          name: id === owner ? "Ada" : "Ben",
          timezone: "UTC",
        })),
      );
      m.auth.mockResolvedValue({ id: owner });
    });
    afterEach(async () => {
      await db
        .delete(users)
        .where(inArray(users.id, [owner, recipient, stranger]));
    });
    afterAll(async () => {
      if (pool) await pool.end();
    });
    const rows = () =>
      db.select().from(deliveries).where(eq(deliveries.friendshipId, friendId));
    let friendId: string;
    async function inviteFriend() {
      await friend.sendFriendRequest({
        userId: recipient,
        recipientEmail: "forged@example.com",
      });
      const [r] = await db
        .select()
        .from(readingFriends)
        .where(eq(readingFriends.invitedByUserId, owner));
      friendId = r.id;
      return r.id;
    }
    async function inviteStreak() {
      await inviteFriend();
      m.auth.mockResolvedValue({ id: recipient });
      await friend.respondToFriendRequest({
        requestId: friendId,
        decision: "ACCEPTED",
      });
      m.auth.mockResolvedValue({ id: owner });
      await streak.inviteStreakBuddy({ friendshipId: friendId });
      const [r] = await db
        .select()
        .from(streakPartnerships)
        .where(eq(streakPartnerships.friendshipId, friendId));
      return r.id;
    }
    it("queues only the real invitation recipient in the same transaction", async () => {
      await inviteFriend();
      expect(await rows()).toMatchObject([
        {
          kind: "FRIEND_INVITE",
          recipientId: recipient,
          recipientEmail: `${recipient}@example.com`,
          senderName: "Ada",
          status: "PENDING",
        },
      ]);
      expect(m.schedule).toHaveBeenCalledWith(owner);
    });
    it("does not duplicate emails on concurrent friend requests", async () => {
      const result = await Promise.allSettled([
        friend.sendFriendRequest({ userId: recipient }),
        friend.sendFriendRequest({ userId: recipient }),
      ]);
      expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const queued = await db
        .select()
        .from(deliveries)
        .where(eq(deliveries.actorId, owner));
      expect(queued).toHaveLength(1);
    });
    it("queues a streak invitation, then confirms acceptance to both buddies once", async () => {
      const partnershipId = await inviteStreak();
      expect(
        (await rows()).filter((r) => r.kind === "STREAK_INVITE"),
      ).toMatchObject([
        { recipientId: recipient, senderName: "Ada", status: "PENDING" },
      ]);
      m.auth.mockResolvedValue({ id: recipient });
      const results = await Promise.allSettled([
        streak.respondToStreakInvitation({ partnershipId, decision: "ACTIVE" }),
        streak.respondToStreakInvitation({ partnershipId, decision: "ACTIVE" }),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const queued = await rows(),
        confirmed = queued.filter((r) => r.kind === "STREAK_ACCEPTED");
      expect(confirmed).toHaveLength(2);
      expect(confirmed.find((r) => r.recipientId === owner)?.senderName).toBe(
        "Ben",
      );
      expect(
        confirmed.find((r) => r.recipientId === recipient)?.senderName,
      ).toBe("Ada");
      expect(new Set(confirmed.map((r) => r.eventId)).size).toBe(1);
      expect(queued.find((r) => r.kind === "STREAK_INVITE")?.status).toBe(
        "SKIPPED",
      );
    });
    it("rejects self-acceptance and outsiders without queuing confirmations", async () => {
      const partnershipId = await inviteStreak();
      await expect(
        streak.respondToStreakInvitation({ partnershipId, decision: "ACTIVE" }),
      ).rejects.toThrow();
      m.auth.mockResolvedValue({ id: stranger });
      await expect(
        streak.respondToStreakInvitation({ partnershipId, decision: "ACTIVE" }),
      ).rejects.toThrow();
      expect(
        (await rows()).filter((r) => r.kind === "STREAK_ACCEPTED"),
      ).toHaveLength(0);
    });
    it("does not send stale declined invitations", async () => {
      await inviteFriend();
      const [claim] = await repo.claimDue(new Date(), 20, owner);
      m.auth.mockResolvedValue({ id: recipient });
      await friend.respondToFriendRequest({
        requestId: friendId,
        decision: "DECLINED",
      });
      expect(await repo.skipReason(claim)).toBe("INVITATION_INACTIVE");
    });
    it.each(["missing", "emailEnabled", "enabled"] as const)(
      "dispatches a friend invitation with %s daily reminder preferences",
      async (flag) => {
        await inviteFriend();
        if (flag !== "missing") {
          await db
            .insert(reminderPreferences)
            .values({ userId: recipient, [flag]: false });
        }
        await db.insert(socialPreferences).values({
          userId: recipient,
          streakBuddyEmail: false,
          nudgeEmail: false,
        });
        const [queued] = await rows();
        const { ResendEmailService } =
          await import("@/features/reminders/infrastructure/resend-email");
        const send = vi.fn().mockResolvedValue({
          data: { id: "provider-message" },
          error: null,
        });
        const sender = new ResendEmailService({
          client: { emails: { send } },
          fromEmail: "ReadOn <reminders@example.com>",
          appUrl: "https://read.example.com",
        });
        const worker = new ProcessBuddyEmails(repo, sender);

        expect(await worker.execute(new Date(), owner)).toMatchObject({
          sent: 1,
          skipped: 0,
          failed: 0,
        });
        expect(send).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({
            to: `${recipient}@example.com`,
            subject: "Ada sent you a reading-friend invitation",
            text: expect.stringContaining("https://read.example.com/friends"),
          }),
          { idempotencyKey: `buddy-relationship/${queued.id}` },
        );
        expect((await rows())[0]).toMatchObject({
          status: "SENT",
          providerMessageId: "provider-message",
        });
      },
    );
    it("respects a specific friend invitation email opt-out", async () => {
      await inviteFriend();
      await db
        .insert(socialPreferences)
        .values({ userId: recipient, friendInviteEmail: false });
      const sender = { sendBuddy: vi.fn() };
      const worker = new ProcessBuddyEmails(repo, sender);
      expect(await worker.execute(new Date(), owner)).toMatchObject({
        skipped: 1,
        sent: 0,
      });
      expect(sender.sendBuddy).not.toHaveBeenCalled();
      expect((await rows())[0]).toMatchObject({
        status: "SKIPPED",
        errorCode: "EMAIL_DISABLED",
      });
    });
    it("respects a separate streak buddy email opt-out", async () => {
      await inviteStreak();
      await db
        .insert(socialPreferences)
        .values({ userId: recipient, streakBuddyEmail: false });
      const claims = await repo.claimDue(new Date(), 20, owner);
      const claim = claims.find((item) => item.kind === "STREAK_INVITE")!;
      expect(claim).toBeDefined();
      expect(await repo.skipReason(claim)).toBe("EMAIL_DISABLED");
    });
    it("delivers streak invitations when only friend and nudge emails are disabled", async () => {
      await inviteStreak();
      await db.insert(socialPreferences).values({
        userId: recipient,
        friendInviteEmail: false,
        nudgeEmail: false,
      });
      const sender = {
        sendBuddy: vi.fn().mockResolvedValue({
          status: "ACCEPTED",
          providerMessageId: "streak-message",
        }),
      };
      const worker = new ProcessBuddyEmails(repo, sender);
      expect(await worker.execute(new Date(), owner)).toMatchObject({
        sent: 1,
        failed: 0,
      });
      expect(sender.sendBuddy).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          kind: "STREAK_INVITE",
          recipientEmail: `${recipient}@example.com`,
        }),
      );
    });
    it("skips changed recipient addresses", async () => {
      await inviteFriend();
      const [claim] = await repo.claimDue(new Date(), 20, owner);
      await db
        .update(users)
        .set({ email: "changed@example.com" })
        .where(eq(users.id, recipient));
      expect(await repo.skipReason(claim)).toBe("RECIPIENT_CHANGED");
    });
    it("claims concurrently without duplicate sends and retries only due work", async () => {
      await inviteFriend();
      const sender = {
        sendBuddy: vi.fn().mockResolvedValue({
          status: "ACCEPTED",
          providerMessageId: "message",
        }),
      };
      const worker = new ProcessBuddyEmails(repo, sender);
      await Promise.all([
        worker.execute(new Date(), owner),
        worker.execute(new Date(), owner),
      ]);
      expect(sender.sendBuddy).toHaveBeenCalledOnce();
      await worker.execute(new Date(), owner);
      expect(sender.sendBuddy).toHaveBeenCalledOnce();
      expect((await rows())[0].status).toBe("SENT");
    });
    it("recovers a crashed lease and fences out the stale worker", async () => {
      await inviteFriend();
      const now = new Date(),
        [old] = await repo.claimDue(now, 20, owner);
      const [fresh] = await repo.claimDue(
        new Date(now.getTime() + 6 * 60_000),
        20,
        owner,
      );
      expect(fresh.deliveryId).toBe(old.deliveryId);
      expect(fresh.claimToken).not.toBe(old.claimToken);
      expect(fresh.attemptCount).toBe(2);
      expect(await repo.finish(old, { status: "SENT" }, now)).toBe(false);
      expect(await repo.finish(fresh, { status: "SENT" }, now)).toBe(true);
    });
    it("invalidates old acceptance emails when starting a new invitation cycle", async () => {
      const partnershipId = await inviteStreak();
      m.auth.mockResolvedValue({ id: recipient });
      await streak.respondToStreakInvitation({
        partnershipId,
        decision: "ACTIVE",
      });
      await streak.manageStreakPartnership({ partnershipId, action: "END" });
      m.auth.mockResolvedValue({ id: owner });
      await streak.inviteStreakBuddy({ friendshipId: friendId });
      expect(
        (await rows())
          .filter((r) => r.kind === "STREAK_ACCEPTED")
          .every((r) => r.status === "SKIPPED"),
      ).toBe(true);
      const claims = await repo.claimDue(new Date(), 20, owner);
      expect(claims.filter((c) => c.kind === "STREAK_INVITE")).toHaveLength(1);
      expect(claims.filter((c) => c.kind === "STREAK_ACCEPTED")).toHaveLength(
        0,
      );
    });
    it("rolls back the relationship when queuing fails", async () => {
      m.failQueue = true;
      await expect(
        friend.sendFriendRequest({ userId: recipient }),
      ).rejects.toThrow("queue failed");
      expect(m.schedule).not.toHaveBeenCalled();
      expect(
        await db
          .select()
          .from(readingFriends)
          .where(eq(readingFriends.invitedByUserId, owner)),
      ).toHaveLength(0);
    });
  },
);
