import { clerkMiddleware } from "@clerk/nextjs/server";
import {
  NextResponse,
  type NextFetchEvent,
  type NextRequest,
} from "next/server";

const authenticate = clerkMiddleware();
const legacyHosts = new Set([
  "read-buddy-eight.vercel.app",
  "read-buddy.ogalandlord.com.ng",
]);

export default function proxy(request: NextRequest, event: NextFetchEvent) {
  // The existing VPS scheduler calls this authenticated endpoint directly.
  const legacyScheduler = request.nextUrl.pathname === "/api/cron/reminders";
  if (legacyHosts.has(request.nextUrl.hostname) && !legacyScheduler) {
    const canonicalUrl = request.nextUrl.clone();
    canonicalUrl.protocol = "https:";
    canonicalUrl.hostname = "www.readon.com.ng";
    canonicalUrl.port = "";
    return NextResponse.redirect(canonicalUrl, 308);
  }

  return authenticate(request, event);
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/:path*",
  ],
};
