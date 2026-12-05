# Domain Modules (`src/modules/`)

Business logic lives here, strictly separated from Next.js routing and UI components:

- `auth/` — Email/password authentication, role guards, profile & address management
- `categories/` — Category hierarchy management & storefront category tree
- `catalogue/` — Products, variants, images, search & filtering
- `inventory/` — Stock availability, reservations, movements ledger
- `cart/` — Guest signed-cookie cart, user cart & atomic merge
- `checkout/` — Server-side totals, coupons, shipping & order creation
- `orders/` — Order snapshots, status transitions, cancellation & tracking
- `payments/` — Razorpay orders, HMAC verification, webhooks, COD & refunds
- `notifications/` — Resend transactional email dispatch & templates
- `storefront/` — Homepage curation, store settings & SEO metadata
- `admin/` — KPI dashboard, coupons, settings & audit log viewer
