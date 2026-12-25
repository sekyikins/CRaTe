# CRaTe - Ghana Physical-Products Commerce + Mini-Importation

CRaTe is a full-stack commerce platform built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, **Prisma ORM**, and **Vitest** for a Ghana-first (Accra) business.

## What the system covers

- **Storefront:** Home, Shop (search/filter/sort), Categories, Product details (gallery/variants/stock/preorder), cart (guest + authenticated merge), checkout, payment result, order confirmation, about/contact/FAQ/policy pages.
- **Customer account (`/account`):** profile, addresses, orders/tracking, payments, returns/refunds, notifications, import requests.
- **Inventory:** immutable `InventoryMovement` ledger, atomic reservation (`UPDATE ... WHERE available >= qty`), reservation TTL/expiry sweep, explicit post-return inspection before restock.
- **Separate lifecycles:** `orderStatus`, `paymentStatus`, `fulfilmentStatus`; collection orders bypass courier dispatch.
- **Mini-importation:** admin/customer import listings, import requests (guest or signed-in), quotations, deposit/full payments, import batches/POs/supplier payments, shipments, landed cost allocation, goods receiving (partial/damaged/excess, idempotency key), request-to-shipment tracking.
- **Mode A (ready stock, no procurement):** use Admin Inventory **Direct Receive Goods (no procurement)** / inventory receive API to receive stock directly into the same inventory ledger, then publish and sell normally (no PO/shipment/import batch required).
- **Mode B (mini-importation):** request -> quotation -> acceptance/deposit -> sourcing batch/PO -> supplier payment -> shipment/expenses -> receive to inventory -> allocate landed cost -> fulfill pickup/delivery.
- **Payments:** Paystack is the production online provider (initialize + server verify + webhook idempotency/amount-currency validation). Manual MoMo/bank transfer/cash reconciliation remains supported. Mock/simulated payments are dev/test only and blocked when simulation is not allowed.

## Quick start

```bash
npm install
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

Open http://localhost:3000.

### Seeded demo accounts
- **Super Administrator:** `admin@crate.shop` / `Admin123!`
- **Manager:** `manager@crate.shop` / `Admin123!`
- **Operations Staff:** `staff@crate.shop` / `Admin123!`
- **Support Agent:** `support@crate.shop` / `Admin123!`
- **Customer:** `alex@example.com` / `Customer123!`

## Configuration (Ghana / production posture)

Set in `.env` (see `.env.example`):
- `DEFAULT_CURRENCY=GHS`, `DEFAULT_COUNTRY_CODE=GH`, `BUSINESS_TIMEZONE=Africa/Accra`
- `PAYMENT_PROVIDER=paystack` for live online payments
- `PAYSTACK_SECRET_KEY` / `PAYSTACK_PUBLIC_KEY` and `APP_URL` (or `NEXT_PUBLIC_APP_URL`) for Paystack callback/verification
- `PAYMENT_PROVIDER=mock` only for local dev/test; simulated payment endpoints are server-gated

## Guest import request tracking

Guest import requests return a one-time tracking token. Guests can track status at `/request-import/track` using request reference + token, and can link the request to an account after sign-in (token is hash-stored server-side).

## Database safety / migration plan (no force-reset)

Current dev DB is SQLite and schema is currently synchronized via Prisma schema (`prisma migrate diff` from DB to schema reports no drift). There are no Prisma migration files yet.

Safe incremental plan (run on a DB copy first, never `--force-reset`):
1. Copy `prisma/dev.db` to a temp file.
2. Run `npx prisma migrate diff --from-url "file:./<copy>.db" --to-schema-datamodel prisma/schema.prisma --script` and review SQL.
3. Baseline/create migration with `prisma migrate dev --create-only` (or `migrate diff --from-empty --to-schema-datamodel ... --script` for initial SQL) and review.
4. Apply with `prisma migrate deploy` in staging/prod; for existing non-migrated DB use `prisma migrate resolve --applied <migration>` as appropriate.
5. Take backup before apply; preserve data.

## Validation

```bash
npm test
npm run build
```

## Notes / remaining operational integrations

- Real SMS/email provider, real courier/3PL, and live Paystack credentials are environment/business decisions.
- Manual reconciliation remains available for MoMo/bank/cash; online card/MoMo via Paystack uses verify/webhook confirmation.
