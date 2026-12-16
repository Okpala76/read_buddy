import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest, type NextFetchEvent } from "next/server";
const authenticate = vi.hoisted(() => vi.fn(() => new Response(null)));
vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware: () => authenticate,
}));
import proxy from "./proxy";
const event = {} as NextFetchEvent;
beforeEach(() => authenticate.mockClear());
it.each(["read-buddy.ogalandlord.com.ng", "read-buddy-eight.vercel.app"])(
  "redirects %s before authentication while preserving the requested path and query",
  async (host) => {
    const response = await proxy(
      new NextRequest(`https://${host}/books?open=abc`),
      event,
    );
    expect(response?.status).toBe(308);
    expect(response?.headers.get("location")).toBe(
      "https://www.readon.com.ng/books?open=abc",
    );
    expect(authenticate).not.toHaveBeenCalled();
  },
);
it("serves the existing authenticated reminder scheduler without an authorization-stripping redirect", async () => {
  await proxy(
    new NextRequest("https://read-buddy.ogalandlord.com.ng/api/cron/reminders"),
    event,
  );
  expect(authenticate).toHaveBeenCalledOnce();
});
it.each([
  "www.readon.com.ng",
  "localhost:3000",
  "read-buddy-preview.vercel.app",
])("passes %s to normal authentication", async (host) => {
  await proxy(new NextRequest(`https://${host}/dashboard`), event);
  expect(authenticate).toHaveBeenCalledOnce();
});

it.each(["read-buddy.ogalandlord.com.ng", "read-buddy-eight.vercel.app"])(
  "lets installed copies on %s reach the local connection handler",
  async (host) => {
    const response = await proxy(
      new NextRequest(
        `https://${host}/api/connection?nonce=1ca21f41-85dc-4e95-a404-74bc37c8b65c`,
      ),
      event,
    );
    expect(response?.headers.get("x-middleware-next")).toBe("1");
    expect(response?.headers.has("location")).toBe(false);
    expect(authenticate).not.toHaveBeenCalled();
  },
);
