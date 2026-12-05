# Numora Cloud

A global virtual-number SaaS: customers buy virtual phone numbers for **SMS and voice**, pay through a transparent wallet ledger or by card, and manage everything from a web dashboard (with an admin console for the operator). Numbers are supplied by **two carrier providers — Telnyx (primary) and Twilio** — behind one provider abstraction; the active provider is selectable in the admin panel, and every purchased number stays bound to the carrier it was bought from.

Built from the Numora Cloud SaaS Development Blueprint (`docs/`). Phase 1: web platform + API. The mobile app comes next, wired to `API_CONTRACT.md`.

## Honest by design

No fake data anywhere. Until the owner supplies keys, the system runs in clear not-configured states instead of pretending:

- No `TELNYX_API_KEY` / Twilio credentials → number search & SMS send return **503 `PROVIDER_NOT_CONFIGURED`**; nothing is invented.
- No Stripe keys → card checkout & top-ups return **503 `PAYMENTS_NOT_CONFIGURED`**.
- Country prices are **seeded unset** — a country cannot be ordered until an admin publishes its prices (`PRICE_NOT_SET`).
- The seed creates roles, both provider accounts, 48 countries (prices unset), usage rates (unpublished) and site settings. **No fake users, numbers, orders or revenue.**

## Structure

```
numora-cloud/
├── apps/
│   ├── api/            NestJS + Prisma + PostgreSQL
│   │   ├── prisma/     schema.prisma (blueprint §11 entities) + migrations + seed.ts
│   │   ├── src/        auth, providers (Telnyx + Twilio), numbers, messaging,
│   │   │               wallet (append-only ledger), billing, portal, public,
│   │   │               webhooks (Stripe/Telnyx/Twilio), admin, mailer
│   │   └── test/       Jest suite against a real PostgreSQL (39 tests)
│   └── web/            Next.js 15 — marketing site + customer dashboard + admin
├── design-seed.json    Brand/site content seed
├── scripts/dev-db.sh   Local embedded PostgreSQL for development (port 5546)
├── API_CONTRACT.md     Every endpoint, auth model and error code
├── DESIGN_SPEC.md      Brand, palette, surfaces
└── SETUP_GUIDE.md      Go-live checklist (keys, hosting, compliance)
```

## Quick start (development)

```bash
# 1. Local Postgres (embedded, no install) — creates numora_dev / numora_test
bash scripts/dev-db.sh
#    (first run on a fresh machine also needs the databases created once;
#     `prisma migrate dev` below will create numora_dev if it is missing)

# 2. API
cp .env.example apps/api/.env   # or export the variables; see .env.example
cd apps/api
npx prisma migrate dev
npx prisma db seed              # roles, providers, countries (prices unset)
npm run start:dev               # http://localhost:4100/api

# 3. Web
cd ../web
NEXT_PUBLIC_API_URL=http://localhost:4100/api npm run dev   # http://localhost:3100
```

Then open `http://localhost:3100/admin/setup` to create the first administrator (only possible while zero accounts exist).

## Tests

```bash
cd apps/api && npm test    # 39 tests, 5 suites — auth, RBAC, ledger
                           # idempotency, order state machine, and webhook
                           # signature checks for Stripe, Telnyx (Ed25519)
                           # and Twilio (HMAC-SHA1), against real PostgreSQL
cd apps/web && npm run build   # production build (35 routes)
```

## Key behaviours

- **Order state machine:** `PENDING_PAYMENT → PAID → PROVISIONING → ACTIVE`; provisioning failure auto-refunds wallet payments (`REFUNDED`) and creates a refund record. Card orders complete through the Stripe webhook.
- **Wallet:** append-only ledger with per-entry `balanceAfterCents` and idempotency keys — a balance is always the signed sum of its entries.
- **Webhooks:** Stripe (raw-body signature), Telnyx (Ed25519), Twilio (HMAC-SHA1) — all verified, all idempotent via a `WebhookEvent` dedupe table.
- **RBAC:** `CUSTOMER`, `SUPPORT` (read-only), `FINANCE` (wallets/refunds/ledger), `SUPER_ADMIN` (everything, incl. pricing, provider switching, settings). Sensitive admin actions are audit-logged.
- **Providers:** Telnyx + Twilio implement one `TelecomProvider` interface (search / order / release / send SMS). Admin → Providers switches the default; existing numbers keep their own carrier.
