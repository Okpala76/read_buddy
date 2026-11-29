# ReadOn domain migration

Canonical application origin: `https://www.readon.com.ng`. Vercel redirects `readon.com.ng` to `www.readon.com.ng`.

## Connected services

- Vercel project: `read-buddy`, team `gochis-projects`.
- Authoritative DNS: Go54, `readon.com.ng` zone.
- Clerk: retain the existing production application and users; change its primary application home to `https://www.readon.com.ng`, using the primary-application option so its Frontend API is `clerk.readon.com.ng`.
- R2: `reading-buddy-books` allows both new HTTPS origins alongside existing origins. Files and per-user reading state use the existing storage and database.
- Set production `NEXT_PUBLIC_APP_URL` and `AUTH_URL` to the canonical application origin. Update the public Clerk publishable key after the Clerk domain change. Keep private keys in the provider's secret store.
- Use `https://www.readon.com.ng` as the VAPID contact subject. Existing push subscriptions and PWA installations belong to the old browser origin; readers must sign in and enable notifications on the new origin.
- Verify the new domain with Resend before changing the reminder sender. Keep the currently verified sender until its replacement is verified.

## DNS preparation

Clerk's Frontend API and account portal route through `frontend-api.clerk.services` and `accounts.clerk.services`. The `clerk`, `accounts`, `clkmail`, `clk._domainkey`, and `clk2._domainkey` CNAME records are prepared in Go54 with a 300-second TTL. Confirm the email targets against Clerk's domain screen after changing the primary domain.

## Cutover checks

1. Confirm Clerk DNS records and SSL issuance, including any enabled social provider callback URLs. A domain change invalidates active Clerk sessions.
2. Update the production URL variables and Clerk public key, then release this commit through CI/CD.
3. Check root-to-www routing, sign-in, dashboard, an existing PDF, and a small test upload.
4. Check that old application URLs return a 308 with the original path and query.
5. The existing VPS reminder scheduler calls `/api/cron/reminders` on the legacy domain. Keep that authenticated endpoint directly reachable so redirect handling cannot discard its Authorization header. Other application paths move to the canonical origin. Update the VPS invocation URL when host access is available.
6. The deployment health check targets the canonical origin and verifies the release commit and database connectivity.
