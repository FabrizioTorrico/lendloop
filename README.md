# LendLoop

> **Borrow what you need. Lend what you don't.**

LendLoop is a neighborhood tool-lending board built with **Next.js 15 (App Router)**, **TypeScript**, **Clerk**, **Convex**, and **self-hosted n8n (Docker)** for HMAC-secured automated workflows.

Author: [Fabrizio Benjamín Torrico](https://fabriziotorrico.com) · [GitHub](https://github.com/FabrizioTorrico)

## Demo Video (60s End-to-End Walkthrough)

[![LendLoop end-to-end demo preview](docs/assets/lendloop-demo-preview.gif)](https://github.com/FabrizioTorrico/lendloop/raw/main/docs/assets/lendloop-demo.mp4)

> Click the preview above (or [download/play the optimized HD MP4 · 1.2 MB](https://github.com/FabrizioTorrico/lendloop/raw/main/docs/assets/lendloop-demo.mp4)) to watch the full walkthrough:
> **00:00** Public board (strict `{ _id, name, category }` projection) → **00:08** Clerk `user` sign-in & borrow request → **00:16** Real-time n8n HMAC callback in `My requests` → **00:24** `admin` panel (`Trusted Lenders`, moderation, all loans) → **00:41** Self-hosted n8n 1.123 workflows, HMAC canvas & 5 green Executions.

### Screenshots

| Public Board (`/`) | Admin Panel (`/dashboard`) | n8n Live Executions (`:5678`) |
| :---: | :---: | :---: |
| ![Public Board](docs/assets/public-board.png) | ![Admin Panel](docs/assets/admin-panel.png) | ![n8n Executions](docs/assets/n8n-executions.png) |

---

## Architecture Overview

```text
+-------------------------------------------------------------------+
|                   Browser (Next.js 15 App Router)                 |
|  Public Page (/)         |  Authenticated App (/dashboard)        |
|  - Name + Category only  |  - Browse / My listings / My requests  |
|  - Clerk Modal Sign-In   |  - Incoming requests / Admin Panel     |
|                          |  - Loan automation activity timeline   |
+------------+---------------------------------+--------------------+
             | Clerk Session JWT (JWKS)        | Convex React Client
             v                                 v (ws://127.0.0.1:3210)
+------------------------+       +----------------------------------+
|         Clerk          |       |    Local Convex Backend          |
|  - Auth & Sessions     |------>|  (npx convex dev --local)        |
|  - JWT Template:       | JWKS  |  - users, tools, loans,          |
|    "convex"            |       |    automationEvents              |
+------------------------+       |  - Server RBAC & pure rules      |
                                 |  - Outbound Action (3 retries)   |
                                 |  - HTTP Actions (:3211/api/n8n/*)|
                                 +-----+-----------------------^----+
                                       |                       |
   POST http://127.0.0.1:5678          |                       | GET /api/n8n/overdue-loans
   /webhook/lendloop-loan-event        |                       | POST /api/n8n/automation-events
   (HMAC-SHA256 signed rawBody)        v                       | (via host.docker.internal:3211)
                                 +----------------------------------+
                                 |   n8n 1.123 (Docker :5678)       |
                                 |  1. Request Notification         |
                                 |  2. Overdue Reminders (Cron)     |
                                 |  3. Error Handler                |
                                 |  - Secrets via .env.n8n only     |
                                 |  - rawBody + Respond to Webhook  |
                                 +----------------------------------+
```

**Why local Convex (`npx convex dev --local`) for development:** A cloud Convex deployment cannot send outbound webhooks to `http://localhost:5678` without a third-party HTTPS tunnel. Running Convex locally allows bidirectional webhooks (`127.0.0.1:5678` ↔ `host.docker.internal:3211`) with zero external tunnels and no Convex Cloud account required for local evaluation. The same code and workflow definitions work on Convex Cloud + Vercel + hosted n8n by swapping the base URLs to HTTPS.

---

## Features Implemented

### Public Page (`/`)
- Displays **LendLoop**, tagline, a Clerk-wired **"Sign in to lend or borrow"** modal button, and a read-only list of available tools from Convex.
- **Data minimization enforced on the backend:** `tools.listPublicAvailable` returns only `{ _id, name, category }` for active tools not currently on loan. No owner IDs, display names, emails, descriptions, or unavailable tools are transmitted.

### Authenticated Experience (`/dashboard`)
- **Browse:** All active tools with availability status (`Available` / `On loan`), category filter, `Trusted Lender` badge, and date-range borrow request modal (UTC calendar dates).
- **My listings:** Create, edit, and archive your own tools (`name`, `category`, `condition`, `description`).
- **My requests:** Track your borrow requests, cancel open pending requests, and inspect recent automation activity.
- **Incoming requests:** Approve or decline requests on your own tools, mark approved loans as returned, and view automation activity.
- **Admin panel (admins only):** Archive any listing (automatically cancelling open pending requests while keeping active approved loans returnable), view all loans across all neighbors, and toggle **Trusted Lender** on any neighbor.
- **Bonus — Automation activity on loans:** Every loan card renders recent workflow activity recorded via idempotent write-backs (e.g., *"Notification logged for lender — 2 minutes ago"* or *"Overdue reminder logged (2 days overdue) — 1 hour ago"*).

### n8n Workflows (`n8n/workflows/`)
Zero secrets exist in any exported workflow JSON. All secrets are injected via `.env.n8n`:
1. [`n8n/workflows/01-request-notification.json`](n8n/workflows/01-request-notification.json) — Receives HMAC-signed loan lifecycle webhooks from Convex (`options.rawBody: true`, `responseMode: "responseNode"`), verifies `X-LendLoop-Signature` and 5-minute timestamp window in constant time, returns `401` on invalid signatures (without triggering error alerts), logs a minimal-field notification to stdout (plus optional Slack/Discord webhook), and writes back idempotently to Convex.
2. [`n8n/workflows/02-overdue-reminders.json`](n8n/workflows/02-overdue-reminders.json) — Runs daily at `09:00 UTC` (plus a Manual Trigger for immediate testing), signs `GET /api/n8n/overdue-loans`, short-circuits cleanly if zero loans are overdue, logs one reminder per borrower (plus optional Slack/Discord), and posts an idempotent write-back (`overdue:<loanId>:<YYYY-MM-DD>`).
3. [`n8n/workflows/03-error-handler.json`](n8n/workflows/03-error-handler.json) — Error workflow linked to Workflows 1 and 2; logs structured failure metadata (`workflowName`, `executionId`, `failedNode`, `errorMessage`) and optionally dispatches an alert to `ERROR_WEBHOOK_URL`.

---

## Local Setup

### Prerequisites
- **Node.js >= 20.9** (tested on Node 24) and **npm**
- **Docker** + **Docker Compose** (for self-hosted n8n `1.123.112`)
- A free **Clerk** account ([dashboard.clerk.com](https://dashboard.clerk.com)) — uses **Clerk Core 3 (`@clerk/nextjs` v7)**

### Step 1: Clone & Install
```bash
git clone <repo-url>
cd fluence-lendloop
npm install
```

### Step 2: Configure Clerk (Free Tier)
1. Create a Clerk application and copy `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.
2. In Clerk Dashboard → **JWT Templates** → **New template** → select **Convex** (name it `convex`).
3. Ensure the template claims include `email`, `email_verified`, and `given_name` (or `name`), and copy the **Issuer URL** (e.g. `https://<your-instance>.clerk.accounts.dev`).
4. Copy `.env.example` to `.env.local` and fill in your Clerk keys:
   ```bash
   cp .env.example .env.local
   ```

### Step 3: Generate Two 32-Byte HMAC Secrets & Configure `.env.n8n`
Generate two independent random 64-hex-character secrets (one for Convex → n8n, one for n8n → Convex):
```bash
node -e "console.log('N8N_OUTBOUND_SECRET=' + require('crypto').randomBytes(32).toString('hex')); console.log('CONVEX_INBOUND_SECRET=' + require('crypto').randomBytes(32).toString('hex'));"
```
Copy `.env.n8n.example` to `.env.n8n` and paste both generated secrets.

### Step 4: Start Local Convex Backend & Set Convex Environment Variables
In Terminal 1 (runs completely locally with zero Convex Cloud account required):
```bash
# macOS / Linux
CONVEX_AGENT_MODE=anonymous npx convex dev

# Windows PowerShell
$env:CONVEX_AGENT_MODE="anonymous"; npx convex dev
```
*(If you prefer linking to a free Convex Cloud account instead, run `npx convex dev` and follow the interactive prompt.)*

In Terminal 2 (once local Convex is running on `127.0.0.1:3210` / HTTP Actions on `127.0.0.1:3211`), set the Convex environment variables:
```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN "https://<your-instance>.clerk.accounts.dev"
npx convex env set ADMIN_EMAILS "your-verified-clerk-email@example.com"
npx convex env set N8N_REQUEST_WEBHOOK_URL "http://127.0.0.1:5678/webhook/lendloop-loan-event"
npx convex env set N8N_OUTBOUND_SECRET "<same-outbound-secret-as-.env.n8n>"
npx convex env set CONVEX_INBOUND_SECRET "<same-inbound-secret-as-.env.n8n>"
```

### Step 4b (Optional): Seed Realistic Demo Data (or Reset Cleanly)
To preview the board immediately with 3 demo neighbors (including a Trusted Lender), 6 tools across categories, and 3 loans (including **1 overdue loan** ready to test Workflow 02 right away):
```bash
npm run seed
```
`npm run seed` is idempotent (running it twice will not duplicate records). To remove only the seeded demo records while keeping any real Clerk users intact:
```bash
npm run seed:clear
```

> **Windows note:** Ensure `.env.n8n` is saved as plain UTF-8 (without BOM) and LF line endings so Docker Compose injects `N8N_OUTBOUND_SECRET` cleanly.

### Step 5: Start Self-Hosted n8n via Docker & Import Workflows
```bash
docker compose up -d
```
1. Open [http://localhost:5678](http://localhost:5678) and complete n8n's first-run local owner account setup.
2. Import all 3 workflows in deterministic order (Error Handler first):
   ```bash
   npm run n8n:import
   ```
   *(Alternatively, import `03-error-handler.json`, `01-request-notification.json`, and `02-overdue-reminders.json` via the n8n UI, then open **Settings → Error Workflow** in Workflows 01 and 02 and select **LendLoop 03 - Error Handler**.)*
3. Toggle **Active** on `LendLoop 01 - Request Notification` and `LendLoop 02 - Overdue Reminders`.

### Step 6: Start Next.js
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000):
- Verify the public page shows only tool `name` and `category`.
- Click **Sign in to lend or borrow** to access `/dashboard`.
- Sign in with the email listed in `ADMIN_EMAILS` to see the **Admin** tab.

---

## Environment Variables Reference

| Location | Variable | Required | Purpose |
|---|---|---|---|
| `.env.local` | `NEXT_PUBLIC_CONVEX_URL` | Yes | Local Convex URL (`http://127.0.0.1:3210`) |
| `.env.local` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Yes | Clerk frontend key |
| `.env.local` | `CLERK_SECRET_KEY` | Yes | Clerk Next.js middleware key |
| Convex (`npx convex env set`) | `CLERK_JWT_ISSUER_DOMAIN` | Yes | Clerk `"convex"` JWT template Issuer URL |
| Convex (`npx convex env set`) | `ADMIN_EMAILS` | No | Comma-separated verified emails assigned `role: "admin"` |
| Convex (`npx convex env set`) | `N8N_REQUEST_WEBHOOK_URL` | Yes* | `http://127.0.0.1:5678/webhook/lendloop-loan-event` |
| Convex (`npx convex env set`) | `N8N_OUTBOUND_SECRET` | Yes* | Shared HMAC-SHA256 secret (≥32 chars) for Convex → n8n |
| Convex (`npx convex env set`) | `CONVEX_INBOUND_SECRET` | Yes | Shared HMAC-SHA256 secret (≥32 chars) for n8n → Convex |
| `.env.n8n` (Docker) | `N8N_OUTBOUND_SECRET` | Yes | Must match Convex `N8N_OUTBOUND_SECRET` |
| `.env.n8n` (Docker) | `CONVEX_INBOUND_SECRET` | Yes | Must match Convex `CONVEX_INBOUND_SECRET` |
| `.env.n8n` (Docker) | `CONVEX_SITE_URL` | Yes | `http://host.docker.internal:3211` (local) or `https://<app>.convex.site` |
| `.env.n8n` (Docker) | `NOTIFICATION_WEBHOOK_URL` | No | Optional Slack or Discord webhook (`{ text, content }`) |
| `.env.n8n` (Docker) | `ERROR_WEBHOOK_URL` | No | Optional Slack or Discord webhook for Error Handler alerts |

*\*If unset during offline UI testing, core mutations still succeed and log a visible `failed` event on the loan card rather than failing silently.*

---

## Security & Data-Minimization Decisions

1. **Zero Personal Email Persistence:** `users` does not store an `email` column. During `users.syncCurrentUser`, Convex evaluates `identity.emailVerified === true` and `identity.email` transiently from the signed Clerk JWT solely to derive `role`, then discards it. `deriveSafeDisplayName` explicitly rejects strings containing `@` so email addresses never leak into neighbor views or webhook payloads.
2. **Backend-Enforced Public Projection:** `tools.listPublicAvailable` maps each active, available tool through `projectPublicTool()` (`{ _id, name, category }`) before returning from Convex, preventing accidental over-fetching or client-side DevTools inspection of owner data.
3. **Server-Side RBAC & IDOR Protection:** Every authenticated query and mutation calls centralized guards in `convex/lib/auth.ts` backed by unit-tested pure policy predicates in `convex/lib/loanRules.ts`. Admin role is derived symmetrically from `ADMIN_EMAILS` on every session sync (removing an email revokes admin access on next sync). Reading a loan or its automation timeline verifies `ownerId === user._id || borrowerId === user._id || user.role === "admin"`.
4. **Soft-Delete Referential Integrity:** Archiving a tool (`isArchived: true`) prevents dangling `loans.toolId` foreign keys. Regular owners cannot archive a tool while an `approved` loan is out; admins can moderate/archive immediately, cancelling open `pending` requests while preserving returnability of any active loan.
5. **Bidirectional HMAC-SHA256 & Anti-Replay:**
   - Single canonical string for all methods: `${timestamp}.${METHOD}.${pathname}${search}.${rawBody}`.
   - Separate inbound and outbound secrets (`≥32` chars, fail-closed `500` if misconfigured).
   - Strict `±300s` replay window and regex check `/^v1=([0-9a-f]{64})$/` prior to constant-time comparison (`crypto.timingSafeEqual` in n8n; length-safe constant-time XOR in Convex V8 runtime).
   - n8n Workflow 1 captures raw HTTP bytes (`options.rawBody: true` → `getBinaryDataBuffer(0, 'data')`) and uses `responseMode: "responseNode"` so invalid signatures return HTTP `401` cleanly without tripping the Error Handler.
   - Convex HTTP Actions enforce a `16 KB` payload cap (`413`), safe JSON parsing (`400`), and `ctx.db.normalizeId("loans", loanId)` (`400`/`404`).
6. **End-to-End Idempotency & Bounded Retries:**
   - `loans.version` increments on every state change, producing deterministic keys (`req:<loanId>:<eventType>:v<version>`).
   - `GET /api/n8n/overdue-loans` excludes loans already reminded today (`overdue:<loanId>:<YYYY-MM-DD>`), preventing duplicate external notifications on mid-batch retries.
   - `automationEvents` enforces deduplication via `by_idempotency_key`; failed outbound deliveries log under `fail:<baseKey>:<ts>` so subsequent retries can still succeed.
   - Convex outbound webhook dispatch retries up to 3 times on network/`5xx`/`429`; n8n HTTP Request nodes retry 3 times (2s delay) and route terminal failures to `03-error-handler.json`.
7. **HTTP Security Headers & Abuse Quotas:** `next.config.ts` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`. Mutations cap active tools at 25/user and open pending requests at 10/borrower.
8. **Clinical / Regulated Environment Parallel:** These same patterns translate directly to healthcare/B2B clinician platforms: strict server-side projection prevents Protected Health Information (PHI) from leaking into list views or automation logs; webhook payloads carry opaque record IDs instead of patient/clinician PII; role checks live inside backend mutations rather than React; and idempotent, signed callbacks prevent duplicate clinical notifications.

---

## Testing & Verification

```bash
# 1. Unit tests (HMAC signing/replay, RBAC predicates, state machine, calendar dates, DTO minimization)
npm test

# 2. Static checks & production build
npm run typecheck
npm run lint
npm run build

# 3. Live webhook security & idempotency smoke test (requires local Convex running)
CONVEX_SITE_URL=http://127.0.0.1:3211 \
CONVEX_INBOUND_SECRET=<your-inbound-secret> \
npm run test:webhooks
```

---

## What I Would Change for Production

1. **Secret Management & Zero-Downtime Rotation:** Store Clerk keys and HMAC secrets in **AWS Secrets Manager** (and n8n Credentials rather than `N8N_BLOCK_ENV_ACCESS_IN_NODE=false`). Support dual-key signature verification (`v1` primary + `v2` secondary) during secret rotation windows.
2. **Persistent Outbox + Dead-Letter Queue (DLQ):** Replace in-action outbound retries with a durable Convex outbox table processed by a scheduled sweeper, and route `03-error-handler.json` alerts to **Sentry**, **Datadog**, and PagerDuty with structured trace IDs.
3. **Immutable Audit Trail:** Add an append-only `auditLogs` table recording actor ID, action, resource ID, before/after state hashes, and timestamp, exported periodically to immutable storage (e.g., AWS S3 Object Lock / CloudTrail) for compliance reviews.
4. **Edge WAF, Rate Limiting & CSP:** Serve behind CloudFront + AWS WAF with per-IP rate limiting on `/api/n8n/*`, enforce `Strict-Transport-Security`, and add a Clerk/Convex-scoped `Content-Security-Policy`.
5. **Automated E2E CI Pipeline:** Run Playwright tests in GitHub Actions against ephemeral Clerk test users, local Convex, and containerized n8n to verify full UI + webhook round-trips on every pull request.
