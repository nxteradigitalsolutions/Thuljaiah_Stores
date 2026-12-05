# Thuljaiah Stores — Project Documentation

> **Status:** Planning & Architecture Draft (Awaiting Review & Approval)  
> **Source of Truth:** All files in `/project-docs` govern implementation, database migrations, security controls, and module boundaries.

---

## 1. Document Index

| Document | Purpose |
| :--- | :--- |
| [SYSTEM_ARCHITECTURE.md](./SYSTEM_ARCHITECTURE.md) | Comprehensive end-to-end system architecture with Mermaid diagrams, frontend/backend layers, Supabase SSR, payment/caching/storage, error handling, monitoring, and deployment |
| [DATABASE.md](./DATABASE.md) | Complete PostgreSQL table, column, relationship, constraint, index, RLS, and RPC reference matching `/supabase/migrations` |
| [DEPENDENCIES.md](./DEPENDENCIES.md) | Installed npm runtime and dev dependencies with version specs and architectural rationale |
| [AUTH_AND_SECURITY.md](./AUTH_AND_SECURITY.md) | Authentication, RBAC, RLS ownership enforcement, initial admin provisioning procedure, and security test results |
| [PAYMENTS_AND_PRODUCTION.md](./PAYMENTS_AND_PRODUCTION.md) | Razorpay verification guarantees, webhook operations, sandbox vs. production env vars, CSP, and live go-live checklist |
| [PRODUCTION_READINESS_REPORT.md](./PRODUCTION_READINESS_REPORT.md) | Complete security, performance, testing, and reliability audit with findings, severity, root causes, fixes, and go-live gates |
| [01-architecture.md](./01-architecture.md) | Modular monolithic architecture, Next.js App Router layout, module boundaries, caching, performance, and environment configuration |
| [02-database-design.md](./02-database-design.md) | Normalized PostgreSQL schema (UUID PKs, integer paise), constraints, indexes, transactional checkout & inventory reservation design, and RLS matrix |
| [03-security-and-compliance.md](./03-security-and-compliance.md) | Authentication, role protection, RLS enforcement, Razorpay signature/webhook verification, rate limiting, and Storage security |
| [04-api-and-flows.md](./04-api-and-flows.md) | Server Action & Route Handler contracts, cart-merge flow, Razorpay & COD checkout state machines, order lifecycle, and Resend email triggers |
| [05-development-plan.md](./05-development-plan.md) | Phased module-by-module build plan, dependencies, testing strategy, migration sequence, and release gates |

---

## 2. Project Overview & Confirmed Requirements

### 2.1 Business Scope
- **Vendor Model:** Single vendor (**Thuljaiah Stores**).
- **Product Categories:**
  - **Puja Items** (incense, camphor, brassware, wicks, kalash, samagri kits, etc.)
  - **Kirana Items** (staples, pulses, spices, oils, dry fruits, packaged groceries, etc.)
  - **Ayurvedic General Items** (churnas, herbal oils, rasayanas, wellness tonics, etc.)
- **Platform:** Responsive web application (mobile-first and desktop).
- **Expected Initial Scale:** 100–1,000 orders per day.
- **Performance Target:** Page load under 3 seconds under agreed testing conditions (Core Web Vitals green across storefront routes).

### 2.2 Confirmed Product & Technical Decisions
1. **Currency & Pricing Model:**
   - Currency: **INR (`₹`)**, stored exclusively as integer **paise** (`1 INR = 100 paise`). No floating-point types (`FLOAT`, `DOUBLE`, `REAL`) anywhere in DB or monetary arithmetic.
   - Pricing: **Tax-inclusive MRP** (`mrp_paise`) and tax-inclusive selling price (`price_paise`), with optional per-product/variant **GST rate** (`gst_rate_bps` in basis points, e.g., `500` = 5.00%) and **HSN code** (`hsn_code`) stored for invoice breakdown and order snapshots.
2. **Payment Gateway & Methods:**
   - **Razorpay** (UPI, Cards, Netbanking, Wallets) for online prepaid orders.
   - **Cash on Delivery (COD)** as an additional payment method, configurable via admin store settings (enable/disable, max COD order limit, optional COD fee).
3. **Cart & Checkout Authentication:**
   - **Guest Cart:** Anonymous visitors receive an HTTP-only signed/random guest cart token cookie so they can browse and add/update cart items freely.
   - **Login Required at Checkout:** Customers sign in (or register) with email & password before placing an order; upon login/registration, their guest cart merges atomically into their authenticated customer cart.
4. **Shipping & Fulfillment (Phase 1 — Pre-Courier Integration):**
   - Third-party courier API integration is deferred to a future release.
   - Configurable **flat-rate shipping fee** with a **free-shipping order subtotal threshold** managed in Admin Settings.
   - **Manual admin dispatch tracking:** Admins update order status (`confirmed` -> `packed` -> `shipped` -> `delivered`) and optionally record carrier name, tracking reference, and dispatch notes.
5. **Notifications:**
   - **Transactional Emails via Resend** for order confirmation, payment confirmation, order status updates (shipped/delivered/cancelled/refunded), and account/auth notifications (supplemented by Supabase Auth templates for email verification & password reset).

### 2.3 Technology Stack
| Layer | Technology |
| :--- | :--- |
| Framework | Next.js (App Router, TypeScript strict mode) |
| Styling & UI | Tailwind CSS, shadcn/ui, Lucide icons |
| Forms & Validation | React Hook Form, Zod |
| Database & Auth | Supabase PostgreSQL, Supabase Auth (`@supabase/ssr`), Supabase Storage, Row Level Security (RLS) |
| Payments | Razorpay (Checkout JS + Orders API + HMAC-SHA256 Webhooks) |
| Email | Resend |
| Deployment & CI | Vercel, GitHub, GitHub Actions |
| Testing | Vitest (unit/integration), Playwright (E2E) |

---

## 3. Approval Gate

> [!IMPORTANT]
> Per project governance, **no application code or SQL migration files will be generated until this `/project-docs` planning suite is reviewed and approved.** Once approved, implementation proceeds strictly module by module according to [05-development-plan.md](./05-development-plan.md).
