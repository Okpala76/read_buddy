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
import { reminderPreferences, socialPreferences, users } from "@/db/schema";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("@/lib/auth/server", () => ({ requireAuth: mocks.auth }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));

const allOn = {
  friendInviteEmail: true,
  streakBuddyEmail: true,
  nudgeEmail: true,
};

describe.runIf(process.env.RUN_DATABASE_INTEGRATION_TESTS === "true")(
  "Independent social email preferences in PostgreSQL",
  () => {
    let db: NonNullable<typeof import("@/db/client").db>;
    let pool: NonNullable<typeof import("@/db/client").databasePool>;
    let settings: typeof import("./social-email-settings");
    let actions: typeof import("../ui/social-email-actions");
    const reader = crypto.randomUUID();
    const other = crypto.randomUUID();

    beforeAll(async () => {
      const client = await import("@/db/client");
      db = client.db!;
      pool = client.databasePool!;
      settings = await import("./social-email-settings");
      actions = await import("../ui/social-email-actions");
    });

    beforeEach(async () => {
      vi.clearAllMocks();
      mocks.auth.mockResolvedValue({ id: reader });
      await db.insert(users).values(
        [reader, other].map((id) => ({
          id,
          email: `${id}@example.com`,
        })),
      );
    });

    afterEach(async () => {
      await db.delete(users).where(inArray(users.id, [reader, other]));
    });

    afterAll(async () => {
      if (pool) await pool.end();
    });

    it("defaults every email category on for a new account with no preferences", async () => {
      expect(await settings.readSocialEmailSettings(reader)).toEqual(allOn);
      await db.insert(socialPreferences).values({ userId: reader });
      expect(await settings.readSocialEmailSettings(reader)).toEqual(allOn);
      const [reminder] = await db
        .insert(reminderPreferences)
        .values({ userId: reader })
        .returning();
      expect(reminder).toMatchObject({
        enabled: true,
        emailEnabled: true,
        streakRescueEnabled: true,
      });
    });

    it("persists individual opt-outs without modifying reading reminders or another account", async () => {
      await db.insert(reminderPreferences).values({
        userId: reader,
        enabled: false,
        emailEnabled: false,
        reminderTime: "08:00:00",
      });
      const friendOff = { ...allOn, friendInviteEmail: false };
      expect(await actions.updateSocialEmailSettings(friendOff)).toEqual(
        friendOff,
      );
      expect(await settings.readSocialEmailSettings(reader)).toEqual(friendOff);
      expect(await settings.readSocialEmailSettings(other)).toEqual(allOn);

      const nudgeOff = { ...allOn, nudgeEmail: false };
      await actions.updateSocialEmailSettings(nudgeOff);
      expect(await settings.readSocialEmailSettings(reader)).toEqual(nudgeOff);
      const [reminder] = await db
        .select()
        .from(reminderPreferences)
        .where(eq(reminderPreferences.userId, reader));
      expect(reminder).toMatchObject({
        enabled: false,
        emailEnabled: false,
        reminderTime: "08:00:00",
      });
      expect(mocks.revalidate).toHaveBeenCalledWith("/reminders");
    });

    it("rejects partial, non-boolean, and forged-account settings without changing preferences", async () => {
      await expect(
        actions.updateSocialEmailSettings({ friendInviteEmail: false }),
      ).rejects.toThrow();
      await expect(
        actions.updateSocialEmailSettings({ ...allOn, nudgeEmail: "false" }),
      ).rejects.toThrow();
      await expect(
        actions.updateSocialEmailSettings({ ...allOn, userId: other }),
      ).rejects.toThrow();
      expect(await settings.readSocialEmailSettings(reader)).toEqual(allOn);
      expect(await settings.readSocialEmailSettings(other)).toEqual(allOn);
      expect(
        await db
          .select()
          .from(socialPreferences)
          .where(inArray(socialPreferences.userId, [reader, other])),
      ).toHaveLength(0);
    });

    it("rejects notification preference updates without authentication", async () => {
      mocks.auth.mockRejectedValueOnce(new Error("Unauthenticated"));
      await expect(
        actions.updateSocialEmailSettings({ ...allOn, nudgeEmail: false }),
      ).rejects.toThrow("Unauthenticated");
      expect(await settings.readSocialEmailSettings(reader)).toEqual(allOn);
      expect(mocks.revalidate).not.toHaveBeenCalled();
    });
  },
);
