import { clerkMiddleware } from "@clerk/nextjs/server";
import {
  NextResponse,
  type NextFetchEvent,
  type NextRequest,
} from "next/server";

import { legacyHosts } from "./lib/pwa/legacy-hosts";

const authenticate = clerkMiddleware();

export default function proxy(request: NextRequest, event: NextFetchEvent) {
  // The existing VPS scheduler calls this authenticated endpoint directly.
  const legacyScheduler = request.nextUrl.pathname === "/api/cron/reminders";
  if (legacyHosts.has(request.nextUrl.hostname) && !legacyScheduler) {
    // Installed copies must validate the nonce before attempting navigation.
    // A cross-origin redirect here looks like a network failure to fetch().
    if (request.nextUrl.pathname === "/api/connection") {
      return NextResponse.next();
    }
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
