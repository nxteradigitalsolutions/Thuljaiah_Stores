# Authentication, Authorization & Security Decisions — Thuljaiah Stores

---

## 1. Authentication Architecture (`@supabase/ssr`)

- **Identity Provider:** Supabase Auth using Email & Password.
- **Cookie & Session Persistence:** Managed by `@supabase/ssr` (`src/lib/supabase/server.ts`, `src/lib/supabase/client.ts`, `src/lib/supabase/proxy.ts`, and `src/proxy.ts`).
- **Server Verification Rule:** Every Server Component, Server Action, and Proxy check calls `supabase.auth.getUser()` to validate the JWT against Supabase Auth rather than trusting unverified `getSession()` cookies.
- **Implemented Auth Routes & Flows:**
  - `POST` Server Action `signUpAction` (`/register`) — Creates customer user, assigns `emailRedirectTo` pointing to `/auth/callback`, and redirects unverified users to `/verify-email`.
  - `GET /auth/callback` — Exchanges PKCE `code` (`exchangeCodeForSession`) or `token_hash` + `type` (`verifyOtp`), validates redirect target via `sanitizeNextPath()`, and rejects expired/invalid tokens back to `/login?error=...`.
  - `POST` Server Action `resendVerificationAction` (`/verify-email`) — Resends signup confirmation emails with rate limiting.
  - `POST` Server Action `signInAction` (`/login`) — Authenticates via `signInWithPassword`, resolves roles from `public.user_roles`, and redirects safely (default `/admin` for admins, `/account` for customers).
  - `POST` Server Action `signOutAction` — Clears Supabase session cookies and revalidates layout state.
  - `POST` Server Action `forgotPasswordAction` (`/forgot-password`) — Calls `resetPasswordForEmail` targeting `/auth/callback?next=/reset-password`, always returning a generic non-enumerating confirmation message.
  - `POST` Server Action `resetPasswordAction` (`/reset-password`) — Enforces `requireAuth()` and `passwordPolicySchema`, then updates password via `supabase.auth.updateUser({ password })`.

---

## 2. Authorization & Anti-Escalation Decisions

### 2.1 Four-Layer Independent Verification
1. **Next.js 16 Proxy (`src/proxy.ts` -> `src/lib/supabase/proxy.ts`):** Refreshes session cookies and optimistically redirects unauthenticated or expired sessions away from `/account/*`, `/checkout`, and `/admin/*` to `/login?next=...`. Sets `Cache-Control: no-store, max-age=0` on protected routes.
2. **Server Component Route Guards (`src/modules/auth/guards.ts`):**
   - `requireAuthPage(nextPath)` protects `/account/*`, `/checkout`, and `/reset-password`.
   - `requireAdminPage()` protects `/admin/*`: redirects unauthenticated users to `/login?next=/admin` and returns `notFound()` to authenticated non-admin customers so admin routes are hidden.
3. **Domain Service & Server Action Guards (`src/modules/auth/service.ts` & `actions.ts`):**
   - Every protected Server Action independently calls `requireAuth()` or `requireAdmin()` and validates inputs with Zod.
   - `src/modules/auth/repository.ts` scopes every profile, address, and order query explicitly to `userId` (`authUser.id`) as defense in depth alongside PostgreSQL RLS.
4. **PostgreSQL RLS & Privilege Revocations (`supabase/migrations/20261125000001_*.sql` & `20261125000005_*.sql`):**
   - `user_roles` is separated from `profiles`.
   - `INSERT`, `UPDATE`, and `DELETE` on `public.user_roles` are explicitly revoked from `anon` and `authenticated`, with zero client write RLS policies.
   - `handle_new_user()` trigger (`SECURITY DEFINER SET search_path = public, auth, pg_temp`) exclusively assigns `'customer'`.
   - Customer ownership policies enforce `auth.uid() = user_id` across `profiles`, `addresses`, `carts`, `cart_items`, `orders`, `order_items`, `payments`, `refunds`, `shipments`, and `order_status_history`.

### 2.2 Registration Role Isolation & Input Hardening
- `signUpSchema` uses `.strict()` and contains **no** `role` field.
- `signUpCustomer()` explicitly rejects any payload containing `role`, `roles`, or `isAdmin` with `ForbiddenError` before calling Supabase Auth.
- `sanitizeNextPath()` rejects protocol-relative (`//`), backslash (`/\`), and absolute URLs (`https://`) to prevent open-redirect attacks.
- Sliding-window rate limiting (`src/lib/rate-limit.ts`) protects signup, sign-in, verification resend, forgot-password, and password reset endpoints.

---

## 3. Secure Initial Admin Provisioning Procedure

Admin accounts **cannot** be created through `/register` or any public endpoint. To provision the initial store owner/admin:

1. The store owner registers normally via `/register` and completes email verification via `/auth/callback`.
2. In a secure operator terminal (with `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` set in the environment — never in `.env.example` or client bundles), run:
   ```bash
   node scripts/provision-admin.mjs --email owner@thuljaiahstores.in
   ```
3. [scripts/provision-admin.mjs](../scripts/provision-admin.mjs) verifies the user exists in `auth.users` **and** has `email_confirmed_at` set, upserts `role = 'admin'` into `public.user_roles`, and records `role.provision_admin` in `public.audit_logs`.

---

## 4. Security Verification & Test Results

Automated test suite (`npm test` via Vitest) covers all 7 required security scenarios across `tests/auth/auth-security.test.ts` and `tests/auth/rls-migration-audit.test.ts`:

| Scenario Tested | Test Scope & Method | Status |
| :--- | :--- | :--- |
| **Unauthenticated access** | Proxy redirects `/account`, `/account/orders`, `/checkout`, `/admin` to `/login?next=...`; `requireAuth()` & `requireAdmin()` throw `UnauthorizedError`. | Verified (Mocked SSR client & Proxy) |
| **Customer access** | Customer session passes `requireAuth()`, resolves `roles: ['customer']`, `isAdmin: false`, and is blocked by `requireAdmin()` (`ForbiddenError`); open-redirect `next` URLs sanitized. | Verified |
| **Admin access** | Admin session passes `requireAdmin()`, resolves `isAdmin: true`, and defaults login redirect to `/admin`. | Verified |
| **Unauthorized role changes** | `signUpCustomer()` rejects `role`/`roles`/`isAdmin` payloads with `ForbiddenError`; `.strict()` schema rejects extra fields; SQL audit confirms `REVOKE INSERT, UPDATE, DELETE ON public.user_roles` and customer-only `handle_new_user()`. | Verified (App + SQL Audit) |
| **Access to another customer's records** | `setDefaultCustomerAddress()` rejects cross-customer `addressId` (`ForbiddenError`); `getCustomerOrderDetail()` binds `user_id = authUser.id`; SQL audit confirms RLS enabled on all 21 tables. | Verified (App + SQL Audit) |
| **Expired sessions** | Expired JWT / `getUser()` error returns `null` context, throws `UnauthorizedError` on `requireAuth()` and `resetPassword()`, and redirects protected routes in `updateSession()`. | Verified |
| **Password reset flow & rate limiting** | `requestPasswordReset()` returns non-enumerating message and targets `/auth/callback?next=/reset-password`; `resetPassword()` enforces password complexity; `checkRateLimit()` throttles brute-force bursts. | Verified |

> **Scope Note:** Because no live Supabase instance or `.env.local` credentials are connected in this workspace yet, runtime Supabase SSR calls are exercised with mocked `@supabase/ssr` / `SupabaseClient` boundaries in Vitest, alongside static SQL policy audits of `/supabase/migrations/`. Live end-to-end verification against a real Supabase project should be executed once `.env.local` is configured and migrations are applied.
