# CRaTe — Physical-Products E-Commerce Platform

CRaTe is a full-stack physical-products e-commerce platform built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, **Prisma ORM**, and **Vitest**.

## Key Capabilities

- **Public Storefront:** Homepage, Shop (search, category/brand/stock filters, sorting), Categories, Product Details (gallery, variants, live stock/preorder/out-of-stock indicators, specifications, related items), Persistent Shopping Cart (authenticated + guest token with merge on login), Guided Multi-Step Checkout, Payment Result, Order Confirmation, and About/Contact/FAQ/Terms/Privacy pages.
- **Customer Account Portal (`/account`):** Strictly user-scoped Profile, Saved Addresses, Order History & Tracking, Payment History, Returns & Refund Requests, and Notifications.
- **Inventory & Reservation Engine:** Immutable `InventoryMovement` ledger, concurrency-safe atomic stock reservations (`UPDATE ... WHERE available >= qty`), configurable reservation TTL, expiry sweeps, and explicit post-return inspection before restocking.
- **Separate Lifecycles:** Independent `orderStatus`, `paymentStatus`, and `fulfilmentStatus` tracking, with collection orders cleanly bypassing courier/dispatch steps.
- **Provider-Independent Fulfilment & Payments:** Working `ManualFulfilmentProvider`, `MockExternalFulfilmentProvider`, and `MockPaymentProvider` out of the box, plus a `StripePaymentProvider` adapter interface.
- **Config-Aware Admin Portal (`/admin`):** Dynamically hides disabled modules (e.g., Collection Counter, Exchanges) based on `StoreSetting`.

---

## Quick Start

```bash
npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Seeded Role Demo Accounts
- **Super Administrator:** `admin@crate.shop` / `Admin123!` (Full access + Staff & Permissions)
- **Manager:** `manager@crate.shop` / `Admin123!` (Dashboard, Orders + Cancel, Customers, Products, Inventory, Fulfilment, Returns + Refunds, Discounts)
- **Operations Staff:** `staff@crate.shop` / `Admin123!` (Operations Overview, Orders, Inventory & Ledger, Fulfilment Queue, Collection Counter, Returns Inspection)
- **Support Agent:** `support@crate.shop` / `Admin123!` (Customer Directory & Assistance, Orders view, Returns Review)
- **Customer:** `alex@example.com` / `Customer123!` (Customer Workspace `/account` only)

### Application Layout Separation (Next.js App Router Route Groups)
- `src/app/layout.tsx` — Root infrastructure only (`<html>`, `<body>`, global styles; no navigation or footer).
- `src/app/(storefront)/layout.tsx` — Public storefront chrome (`Navbar` + storefront pages + `Footer`).
- `src/app/(authentication)/layout.tsx` — Centered authentication & access-denied layout (`/login`, `/access-denied`).
- `src/app/(customer-account)/layout.tsx` — Server-guarded Customer Workspace (`CustomerShell`, no storefront footer or marketing navigation).
- `src/app/(staff-portal)/layout.tsx` — Server-guarded Staff & Administration Portal (configurable permission-filtered sidebar, topbar, breadcrumbs, mobile drawer; zero storefront components).

### Running Automated Tests (All 21 Scenarios)
```bash
npm test
```

### Switching to Production PostgreSQL
1. In `prisma/schema.prisma`, change `provider = "sqlite"` to `provider = "postgresql"`.
2. Set `DATABASE_URL` in `.env` to your PostgreSQL connection string.
3. Run `npx prisma migrate deploy`.

---

## Integrations Requiring Future Business Decisions & Credentials

Per Section 10 of the Implementation Addendum, no external courier, warehouse, dropshipping, or browser-automation workflows have been invented as confirmed requirements. The following adapters are architected behind clean interfaces and require business selection & live credentials before activation:

| Subsystem | Adapter / Interface | Required Decision & Credentials |
|---|---|---|
| **Live Payments** | `StripePaymentProvider` (`src/lib/services/payments.ts`) | Confirm payment gateway (Stripe or regional alternative); set `PAYMENT_PROVIDER=stripe`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`. |
| **External Couriers** | `FulfilmentProvider` (`src/lib/services/fulfilment.ts`) | Select carrier(s) (e.g., DHL, FedEx, UPS, local courier); supply API keys, account numbers, and tracking webhook secrets. |
| **3PL / Warehouse (WMS)** | `FulfilmentProvider` (`wms-placeholder`) | Confirm owned vs. 3PL warehouse partner; supply WMS API endpoint, warehouse codes, and stock sync webhook credentials. |
| **Dropshipping Suppliers** | `FulfilmentProvider` | Confirm supplier agreements, SKU mapping, and supplier order submission API credentials. |
| **Browser Automation** | `FulfilmentProvider` (optional) | Only if authorized for a specific external supplier portal lacking an API; requires Playwright runtime and explicit supplier credentials. |
| **Transactional Email / SMS** | `Notification` table (`src/lib/services/*`) | Select provider (Resend, SendGrid, Postmark, Twilio) and configure sender domain & API key. |
