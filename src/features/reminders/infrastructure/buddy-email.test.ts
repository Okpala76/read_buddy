import { expect, it, vi } from "vitest";
import { buildBuddyEmail, ResendEmailService } from "./resend-email";
vi.mock("@/config/env", () => ({
  config: { NEXT_PUBLIC_APP_URL: "https://www.readon.com.ng" },
}));
const base = {
  deliveryId: "delivery",
  recipientEmail: "reader@example.com",
  senderName: 'Ada <script>alert("x")</script>',
};
it.each(["FRIEND_INVITE", "STREAK_INVITE", "STREAK_ACCEPTED"] as const)(
  "renders %s with a safe name and Friends link",
  (kind) => {
    const content = buildBuddyEmail(
      { ...base, kind },
      "https://www.readon.com.ng",
    );
    expect(content.text).toContain("https://www.readon.com.ng/friends");
    expect(content.html).not.toContain("<script>");
    expect(content.html).toContain("&lt;script&gt;");
    expect(content.text).toContain(
      kind === "STREAK_ACCEPTED" ? "now streak buddies" : "accept or decline",
    );
  },
);
it("uses a stable provider key and sends only to the queued recipient", async () => {
  const send = vi
    .fn()
    .mockResolvedValue({ data: { id: "provider-id" }, error: null });
  const service = new ResendEmailService({
    client: { emails: { send } },
    apiKey: "test",
    fromEmail: "ReadOn <reminders@readon.com.ng>",
    appUrl: "https://www.readon.com.ng",
  });
  const input = { ...base, kind: "STREAK_INVITE" as const };
  expect(await service.sendBuddy(input)).toEqual({
    status: "ACCEPTED",
    providerMessageId: "provider-id",
  });
  expect(send).toHaveBeenCalledWith(
    expect.objectContaining({
      to: base.recipientEmail,
      subject: expect.stringContaining("invited you to be streak buddies"),
    }),
    { idempotencyKey: "buddy-relationship/delivery" },
  );
});
it("classifies temporary errors for retry without exposing diagnostics", async () => {
  const send = vi.fn().mockResolvedValue({
    data: null,
    error: {
      statusCode: 503,
      name: "service_unavailable",
      message: "private diagnostic",
    },
  });
  const service = new ResendEmailService({
    client: { emails: { send } },
    fromEmail: "reminders@readon.com.ng",
  });
  expect(await service.sendBuddy({ ...base, kind: "FRIEND_INVITE" })).toEqual({
    status: "FAILED",
    classification: "RETRYABLE",
    errorCode: "RESEND_SERVER_ERROR",
  });
});
