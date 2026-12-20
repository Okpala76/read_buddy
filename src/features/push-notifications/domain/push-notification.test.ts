import { describe, expect, it } from "vitest";

import {
  createInvitePushNotification,
  normalizePushNotificationPayload,
  resolveNotificationUrl,
} from "./push-notification";

const origin = "https://read-buddy.ogalandlord.com.ng";

describe("push notification payload", () => {
  it("accepts a valid payload and normalizes its application URL", () => {
    expect(
      normalizePushNotificationPayload(
        {
          title: "ReadOn",
          body: "Your test notification is working.",
          url: "/dashboard?source=push",
          tag: "reading-buddy-test",
        },
        origin,
      ),
    ).toEqual({
      title: "ReadOn",
      body: "Your test notification is working.",
      url: `${origin}/dashboard?source=push`,
      tag: "reading-buddy-test",
    });
  });

  it("uses safe defaults for missing or malformed payloads", () => {
    expect(normalizePushNotificationPayload(undefined, origin)).toEqual({
      title: "ReadOn",
      body: "Open ReadOn to continue.",
      url: `${origin}/dashboard`,
    });
  });

  it.each([
    "https://evil.example/steal",
    "//evil.example/steal",
    "javascript:alert(1)",
  ])("rejects external or unsafe notification target %s", (candidate) => {
    expect(resolveNotificationUrl(candidate, origin)).toBe(
      `${origin}/dashboard`,
    );
  });

  it("allows an absolute same-origin notification target", () => {
    expect(resolveNotificationUrl(`${origin}/books`, origin)).toBe(
      `${origin}/books`,
    );
  });
});

describe("invitation notifications", () => {
  it.each([
    ["FRIEND_INVITE", "friend-invite", "New friend request"],
    ["STREAK_INVITE", "streak-invite", "New streak buddy invite"],
  ] as const)("targets the matching request for %s", (kind, target, title) => {
    const id = "ee6d1996-60ec-4690-81a1-2af33f208fe5";
    const payload = createInvitePushNotification(kind, id);
    expect(payload.title).toBe(title);
    expect(payload.tag).toBe(`${target}-${id}`);
    expect(
      normalizePushNotificationPayload(payload, "https://www.readon.com.ng")
        .url,
    ).toBe(`https://www.readon.com.ng/friends#${target}-${id}`);
  });
});
