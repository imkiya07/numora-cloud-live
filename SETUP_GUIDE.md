# Numora Cloud — Setup Guide

Everything the owner needs to take Phase 1 live. Until these steps are done the platform runs safely in its honest not-configured states (503 `PROVIDER_NOT_CONFIGURED` / `PAYMENTS_NOT_CONFIGURED`, prices unset) — nothing is faked in the meantime.

> **Never paste API keys, passwords or one-time codes into chat.** Add keys directly to the hosting environment (or hand them over through the Secure Vault flow).

## 1. ⚠️ Compliance first (blueprint §14)

Before selling a single number, **confirm in writing that your Telnyx account terms permit resale / sub-account style provisioning of numbers to your own customers**, and check the equivalent Twilio terms for your use case. Some carrier plans restrict resale, and several countries require end-user identity documents (KYC) before a number can be activated — the platform already collects KYC submissions in the dashboard for this reason. Do not skip this step; it is a business/legal check only the account owner can make.

## 2. Carrier accounts

### Telnyx (primary)
1. Create a Telnyx account and complete their verification.
2. Create an **API key** (Mission Control → API Keys) → server env `TELNYX_API_KEY`.
3. Copy the account **Public Key** (for webhook signature verification) → `TELNYX_PUBLIC_KEY`.
4. Create a **Messaging Profile** → `TELNYX_MESSAGING_PROFILE_ID`, and a **Call Control / SIP connection** if voice is used → `TELNYX_CONNECTION_ID`.
5. Point the Telnyx webhook URL at `https://<your-api-domain>/api/webhooks/telnyx`.

### Twilio (second provider)
1. Create a Twilio account; note the **Account SID** → `TWILIO_ACCOUNT_SID` and **Auth Token** → `TWILIO_AUTH_TOKEN`.
2. Set `PUBLIC_API_URL` to the API's public base URL (e.g. `https://api.numoracloud.com`) — Twilio webhook signatures are computed over the exact public URL, so this must match what Twilio calls.
3. For each Twilio number, configure webhooks: SMS → `https://<your-api-domain>/api/webhooks/twilio`, status callback → `/api/webhooks/twilio/status`, voice → `/api/webhooks/twilio/voice`.

Either provider can be the default: **Admin → Providers → Make active**. New searches/orders use the default; existing numbers always keep their own carrier.

## 3. Payments (Stripe)

1. Stripe account → **Secret key** → `STRIPE_SECRET_KEY`; publishable key → `STRIPE_PUBLISHABLE_KEY` (and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` for the web app if/when inline elements are added).
2. Create a webhook endpoint for `https://<your-api-domain>/api/webhooks/stripe` with events `checkout.session.completed`, `charge.refunded`, `payment_intent.payment_failed` → signing secret → `STRIPE_WEBHOOK_SECRET`.
3. Test in Stripe **test mode** first: top up a wallet and buy a priced test number end-to-end before switching to live keys.

## 4. Email (Mailgun, optional but recommended)

Without it, verification/reset emails are logged server-side only (an honest no-op — tokens are never exposed in API responses, so real email delivery is required for self-serve password resets).

- `MAILGUN_API_KEY`, `MAILGUN_DOMAIN`, `MAILGUN_FROM` (e.g. `Numora Cloud <no-reply@mg.yourdomain.com>`).

## 5. Database & hosting

- **PostgreSQL** (any managed instance): set `DATABASE_URL`. Run `npx prisma migrate deploy` then `npx prisma db seed` once.
- **API env:** `DATABASE_URL`, `JWT_SECRET` (long random), `PORT` (default 4100), `WEB_ORIGIN` (the web origin, for CORS + checkout redirects), plus the provider/Stripe/Mailgun variables above and `PUBLIC_API_URL`.
- **Web env:** `NEXT_PUBLIC_API_URL` = `https://<your-api-domain>/api`.
- Any Node host works (the NEXUS pattern used Render; a VPS is equally fine). The API is a single NestJS process; the web app is a standard Next.js build.
- Put the API behind HTTPS — webhook signature validation and Twilio callbacks assume the public HTTPS URLs above.

## 6. First-run checklist

1. Deploy API + web, run migrations + seed.
2. Open `/admin/setup` → create the SUPER_ADMIN account (possible only while zero accounts exist).
3. Admin → Settings: confirm brand name + support email.
4. Admin → Pricing: publish prices for the countries you will sell (a country with unset prices cannot be ordered — by design).
5. Admin → Providers: confirm Telnyx shows **configured**; run a live number search from a test customer account.
6. Create a test customer, verify email, top up (Stripe test mode), buy a number, send/receive an SMS, check the ledger + invoice.
7. Only then switch Stripe to live keys.

## 7. Local development notes

- `scripts/dev-db.sh` runs an embedded PostgreSQL on port 5546 (databases `numora_dev`, `numora_test`).
- In sandboxes where the Prisma engine CDN is unreachable, `prisma generate` needs local engine paths: `PRISMA_QUERY_ENGINE_LIBRARY`, `PRISMA_QUERY_ENGINE_BINARY`, `PRISMA_SCHEMA_ENGINE_BINARY` pointing at `node_modules/@prisma/engines/*-debian-openssl-3.0.x*`. This is a local-sandbox quirk only; normal hosts download engines automatically.
- Tests: `cd apps/api && npm test` (39 tests against `numora_test`).
