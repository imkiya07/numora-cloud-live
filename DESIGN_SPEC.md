# Numora Cloud — Design Spec

## Brand

- **Name:** Numora Cloud
- **Support:** support@numoracloud.com
- **Personality:** premium, technical, trustworthy — a carrier-grade platform, not a toy. Copy is honest: features are described as they actually work, carrier connections and pricing are shown in their real state, and nothing is presented as live before it is.

## Palette

| Token | Value | Use |
|---|---|---|
| `ink` | `#06182E` | App background (deep navy) |
| `deep` | `#0A2242` | Raised background, inputs |
| `panel` | `#0D2A52` | Cards |
| `line` | `#1C3D68` | Borders/dividers |
| `accent` | `#2DE1C2` | Electric teal — primary actions, highlights, logo mark |
| `accent-dim` | `#17B99E` | Accent hover |
| `mist` | `#9DB8D6` | Secondary text |
| text | `#EAF3FB` | Primary text |

Status colors: teal = healthy/active, amber = pending/attention, red = failed/not configured, sky = informational.

## Typography

- **Inter** (Google Fonts, `--font-inter`) for everything; bold black-weight hero headlines, tight tracking on the wordmark.
- Money is always rendered from integer cents as `$X.XX`; `null` prices render as `—` or an explicit "not set" state — never as $0.00 unless the price is genuinely zero.

## Layout & components

- Marketing: sticky header with wordmark + nav + auth actions; footer with live brand/support data from `GET /public/site`.
- Dashboard & admin: left sidebar shell (collapses to a top bar on mobile), content max-width `6xl`.
- Shared primitives (`components/ui.tsx`): `Logo`, `Badge` + `statusTone`, `StatCard`, `PageHeader`, `EmptyState`, `Spinner`, `ErrorBox`, `Field`, pill buttons (`btnPrimary` teal fill, `btnGhost` outline), `cardCls`, `inputCls`.
- **Honest empty states everywhere:** no fake rows, no placeholder charts. Lists render real API data or an `EmptyState` explaining what will appear and why it is empty (e.g. carrier not connected, pricing not yet published).

## Surfaces

### Marketing (public, data from `/public/*`)
`/` home (hero from site settings, live country count + connected-carrier count, features, 4-step strip, country preview) · `/how-it-works` · `/pricing` (country price table — only priced countries; plans; usage rates) · `/countries` (searchable grid; unpriced = "Pricing being finalized") · `/use-cases` · `/faq` (accordion from site settings) · `/legal/[slug]` (terms, privacy, refund, acceptable-use — honest draft placeholders pending legal review).

### Customer auth
`/login`, `/signup`, `/verify-email?token=`, `/forgot-password`, `/reset-password?token=` — centered card on ink background.

### Customer dashboard (`/dashboard/*`)
Overview (real counts, renewals ≤30 days, recent messages, notifications) · Buy Number (live search; provider selector Telnyx/Twilio/default; 503 state explained, never faked; wallet/card payment) · My Numbers (release flow) · SMS Inbox (thread list + send form; FAILED sends surface their error) · Voice (call history) · Usage & Billing (wallet, top-up, full ledger, invoices) · API & Webhooks (keys shown once, endpoint manager, quick-start) · Profile & Security (profile, password, sessions, KYC submission) · Support (ticket threads).

### Admin (`/admin/*`)
First-run `/admin/setup`, `/admin/login`, then: Overview (real counts + connection badges) · Users (roles, suspend, wallet adjust) · Providers (Telnyx/Twilio cards, configured state, make-active) · Inventory (warehouse CRUD + status) · Pricing (per-country price grid with orderable badges, global usage rates, plans) · Orders · Payments (payments, refund form, invoices, global ledger) · Support Tickets · Audit Log · Settings (site content + integration status booleans only).

## Rules

1. No demo data. If the API has nothing, the UI says so.
2. Not-configured states are first-class UI: amber/red badges, explanatory copy, and the exact server env keys an admin needs (in admin only — never secret values).
3. Every destructive action (release number, revoke key/session, delete inventory/endpoint) confirms first.
4. Prices shown before payment, always — including "price not set" as a blocking state.
