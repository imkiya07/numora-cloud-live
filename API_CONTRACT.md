# Numora Cloud — API Contract

Base URL: `{API_ORIGIN}/api` (the web app reads it from `NEXT_PUBLIC_API_URL`, default `http://localhost:4100/api`).

All responses are JSON. Errors use a consistent shape:

```json
{ "statusCode": 400, "code": "PRICE_NOT_SET", "message": "Human-readable explanation." }
```

## Error codes

| Code | HTTP | Meaning |
|---|---|---|
| `PROVIDER_NOT_CONFIGURED` | 503 | The telecom provider (Telnyx or Twilio) has no API keys on the server, so the operation cannot be performed. Nothing is faked — no invented numbers, availability or prices. |
| `PAYMENTS_NOT_CONFIGURED` | 503 | Stripe keys are not set on the server; card checkout/refunds are unavailable. |
| `PRICE_NOT_SET` | 400 | The country's retail prices have not been published by an admin yet, so the number cannot be ordered. |
| `EMAIL_NOT_VERIFIED` | 403 | Orders require a verified email address. |
| `INSUFFICIENT_BALANCE` | 400 | Wallet balance cannot cover the charge. No ledger entry is written. |
| `EMAIL_TAKEN` | 409 | Registration with an email that already has an account. |
| `INVALID_TOKEN` | 400 | Verification/reset token is unknown, expired or already used. |
| `INVALID_SIGNATURE` | 400/401 | A webhook signature (Stripe/Telnyx/Twilio) failed verification. |
| `UNAUTHORIZED` | 401 | Missing/invalid access token or refresh token. |
| `FORBIDDEN` | 403 | Authenticated, but the role does not allow this operation. |
| `SETUP_CLOSED` | 403 | First-run admin setup was attempted after an account already exists. |
| `VERIFICATION_PENDING` | 409 | A KYC submission is already under review. |
| `NOT_FOUND` | 404 | The resource does not exist (or does not belong to the caller). |

## Authentication

- JWT access tokens (15 min) + rotating refresh tokens (30 days, stored server-side as SHA-256 hashes; reuse of a rotated token is rejected).
- Send `Authorization: Bearer <accessToken>` on authenticated routes.
- One user system with roles: `CUSTOMER`, `SUPPORT`, `FINANCE`, `SUPER_ADMIN`. Staff routes require a staff role; per-route role restrictions are listed below.
- API keys (`numora_live_…`) are issued in the dashboard for programmatic access; only their SHA-256 hash is stored and the secret is shown once.

### Auth endpoints

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/auth/register` | — | Creates CUSTOMER + wallet, issues tokens, sends verification email (honest no-op log if the mailer is unconfigured). 409 `EMAIL_TAKEN`. |
| POST | `/auth/login` | — | `{ email, password }` → `{ token, refreshToken, user }`. |
| POST | `/auth/refresh` | — | Rotates the refresh token; the old one stops working. |
| POST | `/auth/logout` | — | Revokes the session behind the refresh token. |
| POST | `/auth/verify-email` | — | `{ token }`; single-use. |
| POST | `/auth/resend-verification` | Bearer | Sends a fresh verification token. |
| POST | `/auth/forgot-password` | — | Always 201 — never reveals whether the account exists. |
| POST | `/auth/reset-password` | — | `{ token, password }`; revokes all existing sessions. |
| GET | `/auth/me` | Bearer | Current user incl. roles and `emailVerified`. |
| POST | `/auth/profile` | Bearer | `{ name }`. |
| POST | `/auth/change-password` | Bearer | Revokes other sessions. |

## Public (no auth)

| Method | Path | Notes |
|---|---|---|
| GET | `/public/site` | Brand, support email, hero, features, FAQs (all admin-editable), `paymentsConfigured`, and per-provider `{ provider, displayName, configured, isDefault }`. |
| GET | `/public/countries` | Countries with `priceSet` flag; price fields are `null` until an admin publishes them. |
| GET | `/public/pricing` | Priced countries, global usage rates (nullable), and active subscription plans. |

## Numbers & orders (Bearer, customer)

| Method | Path | Notes |
|---|---|---|
| GET | `/numbers/search?countryCode=US&type=&pattern=&provider=` | Merges warehouse inventory + live results from the selected provider (default: the admin-chosen active provider). 503 `PROVIDER_NOT_CONFIGURED` when the provider has no keys and no inventory matches. Results include `priceSet`, `monthlyPriceCents`, `setupFeeCents`, `source` (`live`/`inventory`). |
| POST | `/numbers/orders` | `{ countryCode, phoneNumber?, inventoryId?, paymentMethod: "wallet"\|"card", idempotencyKey? }`. State machine: `PENDING_PAYMENT → PAID → PROVISIONING → ACTIVE`; provisioning failure → `FAILED → REFUNDED` (wallet auto-refund). Errors: 400 `PRICE_NOT_SET`, 403 `EMAIL_NOT_VERIFIED`, 400 `INSUFFICIENT_BALANCE`, 503 `PAYMENTS_NOT_CONFIGURED` (card before Stripe is configured — no order is created). Card orders return `{ order, checkoutUrl }` and complete via the Stripe webhook. Replaying an `idempotencyKey` returns the original order without a second charge. |
| GET | `/numbers/orders` | The caller's orders. |
| GET | `/numbers/orders/:id` | One order. |
| GET | `/numbers` | The caller's numbers (incl. `nextRenewalAt`, `monthlyPriceCents`). |
| POST | `/numbers/:id/release` | Releases the number at its own provider (each number stays bound to the carrier it was bought from), cancels its subscription, returns warehouse stock to `AVAILABLE`. |

Each purchased number is permanently bound to its purchasing provider (`TELNYX` or `TWILIO`) for send/release operations, regardless of which provider is currently the default.

## Messaging & voice (Bearer, customer)

| Method | Path | Notes |
|---|---|---|
| GET | `/messages?numberId=` | Inbound + outbound messages, newest first. |
| GET | `/messages/:id` | One message. |
| POST | `/messages/send` | `{ customerNumberId, to, body }`. Sent through the number's own provider. When the provider is unconfigured the message is stored as `FAILED` with `errorCode: PROVIDER_NOT_CONFIGURED` and the call returns 503. When a per-country SMS rate is published it is charged from the wallet (`SMS_CHARGE`); if the balance cannot cover it the send fails with `INSUFFICIENT_BALANCE`. |
| GET | `/calls?numberId=` | Call history (direction, status, duration), fed by provider webhooks. |
| GET | `/calls/:id` | One call. |

## Billing (Bearer, customer)

| Method | Path | Notes |
|---|---|---|
| GET | `/billing/wallet` | `{ balanceCents, currency }`. |
| GET | `/billing/ledger` | Append-only ledger entries; balance always equals the signed sum. |
| POST | `/billing/topup` | `{ amountCents }` (min 100). → `{ checkoutUrl }`. 503 `PAYMENTS_NOT_CONFIGURED` until Stripe keys exist. |
| GET | `/billing/invoices` | Insert-only invoices (`INV-000001`…). |
| GET | `/billing/payments` | Card payment records. |
| GET | `/billing/subscriptions` | Number subscriptions. |
| GET | `/billing/usage` | Usage records (SMS/voice charges), newest first. |

## Portal (Bearer, customer)

| Method | Path | Notes |
|---|---|---|
| GET | `/portal/overview` | `{ walletBalanceCents, activeNumbers, recentMessages, recentCalls, upcomingRenewals, emailVerified }`. |
| GET/POST | `/portal/api-keys` | POST returns the secret once. |
| DELETE | `/portal/api-keys/:id` | Revokes the key. |
| GET/POST | `/portal/webhook-endpoints` | Customer webhook endpoints + subscribed events. |
| DELETE | `/portal/webhook-endpoints/:id` | |
| GET/POST | `/portal/tickets` | Support tickets with message threads. |
| POST | `/portal/tickets/:id/reply` | |
| GET | `/portal/notifications` | In-app notifications. |
| POST | `/portal/notifications/:id/read` | |
| GET | `/portal/sessions` | Active sessions. |
| DELETE | `/portal/sessions/:id` | Revoke a session. |
| GET | `/portal/verification` | `{ emailVerified, identity }` — latest KYC record or `null`. |
| POST | `/portal/verification` | `{ fullName, documentType, documentRef, country? }` → creates a `PENDING` review. 409 `VERIFICATION_PENDING` if one is already open. |

## Webhooks (no auth — signature-verified)

| Method | Path | Verification | Behaviour |
|---|---|---|---|
| POST | `/webhooks/stripe` | Stripe signature over the raw body. 503 `PAYMENTS_NOT_CONFIGURED` when Stripe is unset; 400 `INVALID_SIGNATURE`. | Idempotent via `WebhookEvent(STRIPE, eventId)`. `checkout.session.completed` completes top-ups (wallet credit + invoice) and card number orders; `charge.refunded`, `payment_intent.payment_failed` update payments. |
| POST | `/webhooks/telnyx` | Ed25519 (`telnyx-signature-ed25519`, `telnyx-timestamp`, 5-min tolerance) against `TELNYX_PUBLIC_KEY`. 503 `PROVIDER_NOT_CONFIGURED` when the key is unset; 401 `INVALID_SIGNATURE`. | `message.received` stores inbound SMS (deduped by provider message id; inbound rate charged when published), `message.finalized`/`message.sent` update delivery status, `call.*` upserts call records. |
| POST | `/webhooks/twilio` | `X-Twilio-Signature` HMAC-SHA1 over `PUBLIC_API_URL + /api/webhooks/twilio` + sorted form params. 503 when `TWILIO_AUTH_TOKEN` is unset; 401 on mismatch. | Inbound SMS; responds with empty TwiML (`<Response/>`), HTTP 200. |
| POST | `/webhooks/twilio/status` | Same signature scheme. | Message status callbacks → `DELIVERED`/`SENT`/`FAILED`. |
| POST | `/webhooks/twilio/voice` | Same signature scheme. | Call events upsert call records (incl. duration). Recording is never enabled (blueprint §9). |

## Admin (Bearer, staff)

First-run: `GET /admin/auth/state` → `{ setupRequired }`; `POST /admin/auth/setup` creates the first `SUPER_ADMIN` **only while zero user accounts exist** (403 `SETUP_CLOSED` afterwards).

| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/admin/stats` | staff | Real counts only: users, active/total numbers, orders (+failed), revenue (sum of invoices), invoices, open tickets, messages, calls, total wallet liability. |
| GET | `/admin/users?search=&limit=&offset=` | staff | `{ total, users[] }` with roles + wallet balance. |
| GET | `/admin/users/:id` | staff | Detail incl. numbers, orders, verifications. |
| POST | `/admin/users/:id/status` | SUPER_ADMIN | `{ status: ACTIVE\|SUSPENDED }`. Audited. |
| POST | `/admin/users/:id/role` | SUPER_ADMIN | `{ role, enabled }`. Audited. |
| POST | `/admin/users/:id/wallet/adjust` | FINANCE, SUPER_ADMIN | Signed amount; writes an `ADMIN_ADJUSTMENT` ledger entry. Audited. |
| GET | `/admin/providers` | staff | Both providers with `configured` (env keys present), `isDefault`, `credentialsRef` (env var names only — never values). |
| POST | `/admin/providers/:provider/activate` | SUPER_ADMIN | Makes Telnyx or Twilio the default for new searches/orders. Audited. |
| GET/POST | `/admin/inventory` | staff / SUPER_ADMIN | Warehouse stock CRUD. |
| PATCH | `/admin/inventory/:id` | SUPER_ADMIN | `{ status: AVAILABLE\|RESERVED\|SOLD\|UNAVAILABLE, smsEnabled?, voiceEnabled? }`. Audited. |
| DELETE | `/admin/inventory/:id` | SUPER_ADMIN | Audited. |
| GET | `/admin/pricing/countries` · PUT `/admin/pricing/countries/:code` | staff / SUPER_ADMIN | All price fields nullable — `null` = not published = not orderable. |
| GET | `/admin/pricing/usage-rates` · PUT `/admin/pricing/usage-rates/:key` | staff / SUPER_ADMIN | Global fallback rates (nullable). |
| GET/POST | `/admin/pricing/plans` · DELETE `/admin/pricing/plans/:id` | staff / SUPER_ADMIN | `{ name, description, monthlyFeeCents, includedSms, includedVoiceMinutes, active }`. |
| GET | `/admin/orders` | staff | All orders with customer email. |
| GET | `/admin/payments`, `/admin/invoices` | staff | |
| GET | `/admin/ledger` | FINANCE, SUPER_ADMIN | Global ledger. |
| POST | `/admin/refunds` | FINANCE, SUPER_ADMIN | Wallet refunds credit the ledger instantly (`PROCESSED`); card refunds go through Stripe when configured (else `RECORDED`). Audited. |
| GET | `/admin/tickets` · POST `/admin/tickets/:id/reply` · POST `/admin/tickets/:id/close` | staff | |
| GET | `/admin/audit-logs` | FINANCE, SUPER_ADMIN | `{ actorEmail, action, entity, entityId, details, createdAt }`. |
| GET/PUT | `/admin/settings` | staff / SUPER_ADMIN | Site content keys (`brandName`, `supportEmail`, `hero`, `features`, `faqs`) + live integration booleans. Secrets are never returned — only `configured` flags. |
