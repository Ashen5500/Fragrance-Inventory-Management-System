# Fragrance Asia — Perfume Inventory, Decanting, POS & Financial ERP

A production-ready **Perfume Retail Inventory, Decanting, POS, Purchasing, Supplier, Customer, and Financial Management System** built with Next.js (App Router), TypeScript, Tailwind CSS, Recharts, and Supabase (PostgreSQL + Auth + Storage + PL/pgSQL Transactional RPCs).

---

## Core Architecture & Volume Inventory Model

- **Internal Liquid Unit**: Every decantable perfume is tracked internally in **ML** (`NUMERIC(14,4)`).
- **Zero Double-Counting**: Converting sealed/open bottle liquid into prepared decants transfers liquid cost at the product's active costing rate (`Weighted Average` default or `FIFO`) while tracking packaging BOM materials (`5ml`/`10ml`/`15ml`/`20ml`/`30ml` bottles, atomizers, labels, seals, boxes) separately.
- **Atomic Database Transactions**: Purchases (`fn_receive_purchase`), Decanting (`fn_produce_decants`), POS Checkout (`fn_process_pos_sale`), and Stock Adjustments (`fn_apply_stock_adjustment`) execute inside PostgreSQL `SECURITY DEFINER` transactions with row locking (`FOR UPDATE`) and immutable `inventory_movements` + `audit_logs` records.
- **Sri Lanka Retail Defaults**: Currency `LKR`, Timezone `Asia/Colombo`, local payment methods (`Cash`, `Visa`, `Mastercard`, `AMEX`, `LankaQR`, `Bank Transfer`, `KOKO`, `Mintpay`, `Customer Credit`, `Gift Voucher`) plus integration-ready gateway adapters (`PayHere`, `WebxPay`, `Stripe`).

---

## Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and supply your Supabase project keys:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Optional payment gateway credentials (when left blank, payment methods operate in honest manual-recording mode):
```env
PAYHERE_MERCHANT_ID=
PAYHERE_MERCHANT_SECRET=
PAYHERE_SANDBOX=true
WEBXPAY_SECRET_KEY=
WEBXPAY_PUBLIC_KEY=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
```

### 3. Run Supabase Database Migrations & Seed
Execute the SQL files in order via the Supabase SQL Editor or Supabase CLI:
1. `supabase/migrations/0001_schema.sql`
2. `supabase/migrations/0002_rpc_transactions.sql`
3. `supabase/migrations/0003_rls_policies.sql`
4. `supabase/seed.sql` (production baseline roles/settings/payment methods + clearly labeled `[DEMO]` dataset)

Create a public Supabase Storage bucket named `product-images` if you want product image uploads from `/products/create` and `/products/[id]`.

### 4. Provision the Initial Admin User
1. Create a user in **Supabase Auth → Users** (e.g., `admin@fragranceasia.lk`).
2. Insert the matching profile row in `public.users`:
```sql
INSERT INTO public.users (id, role_id, full_name, email)
SELECT '<AUTH_USER_UUID>', id, 'Store Administrator', 'admin@fragranceasia.lk'
FROM public.user_roles
WHERE code = 'admin';
```

### 5. Run Verification & Start Development Server
```bash
npm run typecheck
npm test
npm run build
npm run dev
```
