export interface PushNotificationPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

export const TEST_PUSH_NOTIFICATION: PushNotificationPayload = {
  title: "ReadOn",
  body: "Notifications are working. We'll use them to help you stay consistent with your reading.",
  url: "/dashboard",
  tag: "reading-buddy-test",
};

export function createReadingReminderPushNotification(
  deliveryId: string,
): PushNotificationPayload {
  return {
    title: "Time to read",
    body: "You haven't logged your reading today.",
    url: "/dashboard",
    tag: `reading-reminder-${deliveryId}`,
  };
}

export type InvitePushKind = "FRIEND_INVITE" | "STREAK_INVITE";

export function createInvitePushNotification(
  kind: InvitePushKind,
  requestId: string,
): PushNotificationPayload {
  const friend = kind === "FRIEND_INVITE";
  const target = friend ? "friend-invite" : "streak-invite";
  return {
    title: friend ? "New friend request" : "New streak buddy invite",
    body: "Open ReadOn to review the invitation.",
    url: `/friends#${target}-${encodeURIComponent(requestId)}`,
    tag: `${target}-${requestId}`,
  };
}

export function createSocialPushNotification(
  kind: "STREAK_ACCEPTED" | "NUDGE",
  id: string,
): PushNotificationPayload {
  if (kind === "STREAK_ACCEPTED") {
    return {
      title: "Streak buddy invite accepted",
      body: "You have a new streak buddy.",
      url: "/friends",
      tag: `streak-accepted-${id}`,
    };
  }
  return {
    title: "A reading nudge",
    body: "Your streak buddy is cheering you on.",
    url: "/dashboard?notifications=open",
    tag: `reading-nudge-${id}`,
  };
}

const DEFAULT_PUSH_NOTIFICATION: PushNotificationPayload = {
  title: "ReadOn",
  body: "Open ReadOn to continue.",
  url: "/dashboard",
};

function normalizedText(
  value: unknown,
  fallback: string,
  maxLength: number,
): string {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, maxLength)
    : fallback;
}

export function resolveNotificationUrl(
  candidate: unknown,
  origin: string,
): string {
  const fallback = new URL(DEFAULT_PUSH_NOTIFICATION.url, origin);

  if (typeof candidate !== "string" || !candidate.trim()) {
    return fallback.href;
  }

  try {
    const parsed = new URL(candidate.trim(), origin);
    return parsed.origin === fallback.origin ? parsed.href : fallback.href;
  } catch {
    return fallback.href;
  }
}

export function normalizePushNotificationPayload(
  value: unknown,
  origin: string,
): PushNotificationPayload {
  const record =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  const tag = normalizedText(record.tag, "", 100);

  return {
    title: normalizedText(record.title, DEFAULT_PUSH_NOTIFICATION.title, 100),
    body: normalizedText(record.body, DEFAULT_PUSH_NOTIFICATION.body, 240),
    url: resolveNotificationUrl(record.url, origin),
    ...(tag ? { tag } : {}),
  };
}
