# LendLoop — Architecture & Security Design Document

*   **Author:** Fabrizio Benjamín Torrico
*   **Date:** 2026-12-26

See the full design specification and security decisions documented alongside `README.md`.

## Key Architectural Decisions

1.  **Local Zero-Tunnel Topology**: Local development runs `npx convex dev --local` (`127.0.0.1:3210` / HTTP Actions `127.0.0.1:3211`) alongside Docker `n8nio/n8n:1.80.3` (`127.0.0.1:5678`, `host.docker.internal:3211`). Cloud deployments (Vercel + Convex Cloud + hosted n8n) swap base URLs to HTTPS without changing code or workflow logic.
2.  **Data Minimization**:
    *   Public `/` queries project strictly `{ _id, name, category }` for active available tools — zero owner IDs, names, emails, descriptions, or conditions.
    *   `users.email` is never persisted in Convex; verified Clerk JWT email claims are evaluated transiently during session sync solely for `ADMIN_EMAILS` role derivation.
    *   Neighbor `displayName` never falls back to an email address.
3.  **Server-Side RBAC**: Every query and mutation enforces authentication, role (`admin` vs `user`), and resource ownership in Convex using centralized guards backed by unit-tested pure policy predicates in `convex/lib/loanRules.ts`. Admin role is derived symmetrically from `ADMIN_EMAILS` with `identity.emailVerified === true` so revocation takes effect automatically.
4.  **Soft-Delete Referential Integrity**: Archiving a tool (`isArchived: true`) prevents dangling `loans.toolId` references. Regular owners cannot archive a tool while an `approved` loan is active; admins can moderate/archive immediately, cancelling open `pending` requests while preserving returnability of any active loan.
5.  **Bidirectional HMAC-SHA256 + Idempotency**:
    *   Unified canonical payload: `${timestamp}.${method.toUpperCase()}.${pathname}${search}.${rawBody}`.
    *   Separate inbound (`CONVEX_INBOUND_SECRET`) and outbound (`N8N_OUTBOUND_SECRET`) secrets (`>= 32` chars), 300-second replay window, constant-time signature verification, and raw-body capture in n8n (`options.rawBody: true` + `responseMode: "responseNode"`).
    *   Deterministic `loans.version` counter for request idempotency keys (`req:<loanId>:<eventType>:v<version>`), daily overdue exclusion in `GET /api/n8n/overdue-loans`, and unique index `by_idempotency_key` on `automationEvents`.
