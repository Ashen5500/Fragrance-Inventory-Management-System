-- Fragrance Asia IMS - Phase 1: Core PostgreSQL Schema
-- Currency default: LKR | Timezone default: Asia/Colombo

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. ROLES, PERMISSIONS & USERS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL CHECK (code IN ('admin', 'manager', 'cashier', 'inventory_staff', 'accountant')),
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  module TEXT NOT NULL,
  description TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.role_permissions (
  role_id UUID NOT NULL REFERENCES public.user_roles(id) ON DELETE CASCADE,
  permission_id UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES public.user_roles(id),
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  record_id TEXT,
  previous_value JSONB,
  new_value JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_module_created ON public.audit_logs(module, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON public.audit_logs(user_id, created_at DESC);

-- ============================================================================
-- 2. BUSINESS, POS, INVENTORY & TAX SETTINGS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.business_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name TEXT NOT NULL DEFAULT 'Fragrance Asia',
  logo_url TEXT,
  address TEXT DEFAULT 'Colombo, Sri Lanka',
  phone TEXT DEFAULT '+94 11 234 5678',
  email TEXT DEFAULT 'info@fragranceasia.lk',
  website TEXT DEFAULT 'https://fragranceasia.lk',
  currency TEXT NOT NULL DEFAULT 'LKR',
  timezone TEXT NOT NULL DEFAULT 'Asia/Colombo',
  invoice_prefix TEXT NOT NULL DEFAULT 'FA-INV-',
  receipt_format TEXT NOT NULL DEFAULT '80mm_thermal',
  receipt_footer TEXT DEFAULT 'Thank you for shopping with Fragrance Asia.',
  default_payment_method_code TEXT DEFAULT 'cash',
  allow_discounts BOOLEAN NOT NULL DEFAULT TRUE,
  allow_negative_stock BOOLEAN NOT NULL DEFAULT FALSE,
  custom_ml_sales_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  min_decant_size_ml NUMERIC(10,2) NOT NULL DEFAULT 2,
  default_decant_sale_method TEXT NOT NULL DEFAULT 'pre_prepared' CHECK (default_decant_sale_method IN ('pre_prepared', 'on_demand')),
  allow_assemble_bottle_from_liquid BOOLEAN NOT NULL DEFAULT FALSE,
  costing_method TEXT NOT NULL DEFAULT 'weighted_average' CHECK (costing_method IN ('weighted_average', 'fifo')),
  low_stock_threshold_bottles INTEGER NOT NULL DEFAULT 3,
  low_ml_threshold NUMERIC(10,2) NOT NULL DEFAULT 150,
  stock_adjustment_approval_threshold_lkr NUMERIC(14,2) NOT NULL DEFAULT 5000,
  require_adjustment_approval BOOLEAN NOT NULL DEFAULT TRUE,
  decant_return_policy TEXT NOT NULL DEFAULT 'no_return_opened',
  tax_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  tax_rate NUMERIC(6,3) NOT NULL DEFAULT 0,
  tax_name TEXT NOT NULL DEFAULT 'VAT',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.tax_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  rate NUMERIC(6,3) NOT NULL CHECK (rate >= 0 AND rate <= 100),
  is_inclusive BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payment_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('cash', 'card', 'bank', 'qr', 'bnpl', 'credit', 'voucher', 'gateway', 'other')),
  gateway_provider TEXT,
  is_gateway BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. CATALOG: BRANDS, CATEGORIES, SUPPLIERS, PRODUCTS & PACKAGING
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.brands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  country TEXT,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  company TEXT,
  contact_person TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  country TEXT DEFAULT 'Sri Lanka',
  payment_terms TEXT DEFAULT 'Net 30',
  credit_limit NUMERIC(14,2) NOT NULL DEFAULT 0,
  opening_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  current_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT UNIQUE NOT NULL,
  barcode TEXT UNIQUE,
  name TEXT NOT NULL,
  brand_id UUID REFERENCES public.brands(id) ON DELETE SET NULL,
  fragrance_name TEXT NOT NULL,
  fragrance_variant TEXT,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  product_type TEXT NOT NULL DEFAULT 'decantable' CHECK (
    product_type IN ('volume_based', 'unit_based', 'decantable', 'non_decantable', 'accessory', 'packaging')
  ),
  is_decantable BOOLEAN NOT NULL DEFAULT TRUE,
  description TEXT,
  image_url TEXT,
  default_supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  bottle_size_ml NUMERIC(10,2) NOT NULL DEFAULT 100 CHECK (bottle_size_ml >= 0),
  unit_of_measure TEXT NOT NULL DEFAULT 'ml' CHECK (unit_of_measure IN ('ml', 'bottle', 'piece', 'set')),
  purchase_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (purchase_cost >= 0),
  selling_price NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  price_per_ml NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (price_per_ml >= 0),
  min_stock_level NUMERIC(12,2) NOT NULL DEFAULT 2,
  max_stock_level NUMERIC(12,2) NOT NULL DEFAULT 50,
  reorder_level NUMERIC(12,2) NOT NULL DEFAULT 3,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'discontinued')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_sku ON public.products(sku);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products(barcode);
CREATE INDEX IF NOT EXISTS idx_products_brand ON public.products(brand_id);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);

CREATE TABLE IF NOT EXISTS public.product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_fragrance TEXT NOT NULL,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_name TEXT NOT NULL,
  concentration TEXT,
  UNIQUE(parent_fragrance, product_id)
);

-- ============================================================================
-- 4. PACKAGING & DECANT CONFIGURATIONS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.packaging_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  packaging_type TEXT NOT NULL CHECK (packaging_type IN ('bottle', 'atomizer', 'label', 'box', 'sealing', 'other')),
  size_ml NUMERIC(10,2),
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  reorder_level INTEGER NOT NULL DEFAULT 25,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.packaging_inventory (
  packaging_product_id UUID PRIMARY KEY REFERENCES public.packaging_products(id) ON DELETE CASCADE,
  qty_on_hand INTEGER NOT NULL DEFAULT 0,
  avg_unit_cost NUMERIC(14,4) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.packaging_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  packaging_product_id UUID NOT NULL REFERENCES public.packaging_products(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('purchase', 'decant_production', 'decant_sale', 'adjustment', 'damage')),
  qty_delta INTEGER NOT NULL,
  previous_qty INTEGER NOT NULL,
  new_qty INTEGER NOT NULL,
  unit_cost NUMERIC(14,4) NOT NULL DEFAULT 0,
  total_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  reference_type TEXT,
  reference_id UUID,
  notes TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.decant_size_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  size_ml NUMERIC(10,2) UNIQUE NOT NULL CHECK (size_ml > 0),
  label TEXT NOT NULL,
  is_standard BOOLEAN NOT NULL DEFAULT TRUE,
  default_markup_percent NUMERIC(6,2) NOT NULL DEFAULT 50,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.decant_packaging_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  decant_size_ml NUMERIC(10,2) NOT NULL,
  packaging_product_id UUID NOT NULL REFERENCES public.packaging_products(id) ON DELETE CASCADE,
  qty_per_decant INTEGER NOT NULL DEFAULT 1 CHECK (qty_per_decant > 0),
  UNIQUE(decant_size_ml, packaging_product_id)
);

-- ============================================================================
-- 5. VOLUME-BASED INVENTORY, BATCHES, DECANTS & LEDGER
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.inventory_balances (
  product_id UUID PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  sealed_bottles INTEGER NOT NULL DEFAULT 0,
  open_bottles INTEGER NOT NULL DEFAULT 0,
  open_bottle_ml NUMERIC(14,4) NOT NULL DEFAULT 0,
  avg_cost_per_ml NUMERIC(14,6) NOT NULL DEFAULT 0,
  unit_qty NUMERIC(14,4) NOT NULL DEFAULT 0,
  avg_unit_cost NUMERIC(14,4) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inventory_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  purchase_item_id UUID,
  batch_code TEXT NOT NULL,
  initial_ml NUMERIC(14,4) NOT NULL DEFAULT 0,
  remaining_ml NUMERIC(14,4) NOT NULL DEFAULT 0,
  initial_units NUMERIC(14,4) NOT NULL DEFAULT 0,
  remaining_units NUMERIC(14,4) NOT NULL DEFAULT 0,
  cost_per_ml NUMERIC(14,6) NOT NULL DEFAULT 0,
  unit_cost NUMERIC(14,4) NOT NULL DEFAULT 0,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_batches_product ON public.inventory_batches(product_id, received_at ASC);

CREATE TABLE IF NOT EXISTS public.bottle_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_id UUID REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'sealed' CHECK (status IN ('sealed', 'open', 'empty', 'sold', 'damaged')),
  initial_ml NUMERIC(10,2) NOT NULL,
  remaining_ml NUMERIC(10,2) NOT NULL,
  cost_per_ml NUMERIC(14,6) NOT NULL DEFAULT 0,
  opened_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.decant_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  decant_size_ml NUMERIC(10,2) NOT NULL CHECK (decant_size_ml > 0),
  available_qty INTEGER NOT NULL DEFAULT 0,
  avg_liquid_cost_per_ml NUMERIC(14,6) NOT NULL DEFAULT 0,
  avg_packaging_cost_per_unit NUMERIC(14,4) NOT NULL DEFAULT 0,
  selling_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(product_id, decant_size_ml)
);

CREATE TABLE IF NOT EXISTS public.decant_production (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  production_number TEXT UNIQUE NOT NULL,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  source_type TEXT NOT NULL DEFAULT 'auto' CHECK (source_type IN ('auto', 'open_bottle', 'sealed_bottle')),
  total_ml_used NUMERIC(14,4) NOT NULL CHECK (total_ml_used > 0),
  liquid_cost_per_ml NUMERIC(14,6) NOT NULL,
  total_liquid_cost NUMERIC(14,2) NOT NULL,
  total_packaging_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_cost NUMERIC(14,2) NOT NULL,
  notes TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.decant_production_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  production_id UUID NOT NULL REFERENCES public.decant_production(id) ON DELETE CASCADE,
  decant_size_ml NUMERIC(10,2) NOT NULL CHECK (decant_size_ml > 0),
  qty_produced INTEGER NOT NULL CHECK (qty_produced > 0),
  ml_used NUMERIC(14,4) NOT NULL,
  liquid_cost NUMERIC(14,2) NOT NULL,
  packaging_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  unit_total_cost NUMERIC(14,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  batch_id UUID REFERENCES public.inventory_batches(id) ON DELETE SET NULL,
  movement_type TEXT NOT NULL CHECK (
    movement_type IN (
      'purchase', 'sale', 'decant_production', 'decant_sale', 'full_bottle_sale',
      'customer_return', 'supplier_return', 'damage', 'leakage',
      'stock_adjustment', 'internal_transfer', 'opening_stock', 'packaging_consumption'
    )
  ),
  qty_delta NUMERIC(14,4) NOT NULL DEFAULT 0,
  ml_delta NUMERIC(14,4) NOT NULL DEFAULT 0,
  previous_bottles INTEGER NOT NULL DEFAULT 0,
  new_bottles INTEGER NOT NULL DEFAULT 0,
  previous_ml NUMERIC(14,4) NOT NULL DEFAULT 0,
  new_ml NUMERIC(14,4) NOT NULL DEFAULT 0,
  unit_cost NUMERIC(14,6) NOT NULL DEFAULT 0,
  total_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  reference_type TEXT,
  reference_id UUID,
  notes TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_product ON public.inventory_movements(product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_type ON public.inventory_movements(movement_type, created_at DESC);

CREATE TABLE IF NOT EXISTS public.stock_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  adjustment_number TEXT UNIQUE NOT NULL,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL CHECK (
    reason IN ('damage', 'leakage', 'theft', 'expiry', 'counting_error', 'internal_use', 'promotional_use', 'other')
  ),
  bottle_delta INTEGER NOT NULL DEFAULT 0,
  ml_delta NUMERIC(14,4) NOT NULL DEFAULT 0,
  unit_delta NUMERIC(14,4) NOT NULL DEFAULT 0,
  cost_impact NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'approved', 'rejected')),
  notes TEXT,
  requested_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 6. PURCHASING & SUPPLIER PAYMENTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_number TEXT UNIQUE NOT NULL,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ordered', 'partially_received', 'received', 'cancelled')),
  order_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_date DATE,
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  additional_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.purchase_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id UUID NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  entry_mode TEXT NOT NULL DEFAULT 'full_bottle' CHECK (entry_mode IN ('full_bottle', 'liquid_ml', 'unit')),
  bottle_size_ml NUMERIC(10,2) NOT NULL DEFAULT 100,
  ordered_qty NUMERIC(14,4) NOT NULL DEFAULT 0,
  ordered_ml NUMERIC(14,4) NOT NULL DEFAULT 0,
  received_qty NUMERIC(14,4) NOT NULL DEFAULT 0,
  received_ml NUMERIC(14,4) NOT NULL DEFAULT 0,
  unit_cost NUMERIC(14,4) NOT NULL DEFAULT 0,
  line_total NUMERIC(14,2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_number TEXT UNIQUE NOT NULL,
  purchase_order_id UUID REFERENCES public.purchase_orders(id) ON DELETE SET NULL,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  invoice_number TEXT,
  purchase_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('draft', 'ordered', 'partially_received', 'received', 'cancelled')),
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  shipping_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  customs_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  import_duty_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  transport_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  other_charges NUMERIC(14,2) NOT NULL DEFAULT 0,
  cost_allocation_method TEXT NOT NULL DEFAULT 'by_value' CHECK (cost_allocation_method IN ('by_value', 'by_volume')),
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  outstanding_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.purchase_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL REFERENCES public.purchases(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  entry_mode TEXT NOT NULL DEFAULT 'full_bottle' CHECK (entry_mode IN ('full_bottle', 'liquid_ml', 'unit')),
  bottle_size_ml NUMERIC(10,2) NOT NULL DEFAULT 100,
  ordered_qty NUMERIC(14,4) NOT NULL DEFAULT 0,
  ordered_ml NUMERIC(14,4) NOT NULL DEFAULT 0,
  received_qty NUMERIC(14,4) NOT NULL DEFAULT 0,
  received_ml NUMERIC(14,4) NOT NULL DEFAULT 0,
  unit_cost NUMERIC(14,4) NOT NULL DEFAULT 0,
  allocated_extra_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  effective_cost_per_ml NUMERIC(14,6) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.supplier_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_number TEXT UNIQUE NOT NULL,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  purchase_id UUID REFERENCES public.purchases(id) ON DELETE SET NULL,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_method_id UUID REFERENCES public.payment_methods(id) ON DELETE SET NULL,
  reference_number TEXT,
  is_advance BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 7. CUSTOMERS, POS SALES, PAYMENTS & RETURNS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  whatsapp_number TEXT,
  email TEXT,
  address TEXT,
  birthday DATE,
  customer_type TEXT NOT NULL DEFAULT 'retail' CHECK (customer_type IN ('retail', 'wholesale', 'corporate', 'vip')),
  loyalty_points INTEGER NOT NULL DEFAULT 0,
  credit_limit NUMERIC(14,2) NOT NULL DEFAULT 0,
  outstanding_balance NUMERIC(14,2) NOT NULL DEFAULT 0,
  store_credit NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT UNIQUE NOT NULL,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  salesperson_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  sale_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'held', 'cancelled', 'refunded', 'partially_refunded')),
  subtotal NUMERIC(14,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_liquid_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_packaging_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  gross_profit NUMERIC(14,2) NOT NULL DEFAULT 0,
  paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  balance_due NUMERIC(14,2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'partial', 'unpaid', 'refunded')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sales_date ON public.sales(sale_date DESC);
CREATE INDEX IF NOT EXISTS idx_sales_customer ON public.sales(customer_id);
CREATE INDEX IF NOT EXISTS idx_sales_status ON public.sales(status);

CREATE TABLE IF NOT EXISTS public.sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  item_kind TEXT NOT NULL CHECK (item_kind IN ('full_bottle', 'pre_prepared_decant', 'on_demand_decant', 'custom_ml', 'unit_item')),
  decant_size_ml NUMERIC(10,2),
  quantity NUMERIC(14,4) NOT NULL CHECK (quantity > 0),
  ml_per_unit NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_ml NUMERIC(14,4) NOT NULL DEFAULT 0,
  unit_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  line_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  liquid_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  packaging_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  total_cost NUMERIC(14,2) NOT NULL DEFAULT 0,
  gross_profit NUMERIC(14,2) NOT NULL DEFAULT 0,
  is_custom_price BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.sale_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  payment_method_id UUID NOT NULL REFERENCES public.payment_methods(id) ON DELETE RESTRICT,
  gateway_provider TEXT,
  gateway_transaction_id TEXT,
  payment_status TEXT NOT NULL DEFAULT 'captured' CHECK (payment_status IN ('pending', 'captured', 'failed', 'refunded')),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  fee_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  reference_number TEXT,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.customer_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_number TEXT UNIQUE NOT NULL,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_method_id UUID REFERENCES public.payment_methods(id) ON DELETE SET NULL,
  reference_number TEXT,
  notes TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_number TEXT UNIQUE NOT NULL,
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE RESTRICT,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  return_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  disposition TEXT NOT NULL CHECK (disposition IN ('refund', 'exchange', 'store_credit')),
  refund_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  payment_method_id UUID REFERENCES public.payment_methods(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  notes TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.return_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_id UUID NOT NULL REFERENCES public.returns(id) ON DELETE CASCADE,
  sale_item_id UUID NOT NULL REFERENCES public.sale_items(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  quantity NUMERIC(14,4) NOT NULL CHECK (quantity > 0),
  ml_returned NUMERIC(14,4) NOT NULL DEFAULT 0,
  condition TEXT NOT NULL CHECK (condition IN ('sealed_resellable', 'opened_liquid_usable', 'damaged_non_sellable')),
  restock_approved BOOLEAN NOT NULL DEFAULT FALSE,
  refund_amount NUMERIC(14,2) NOT NULL DEFAULT 0
);

-- ============================================================================
-- 8. EXPENSES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.expense_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_number TEXT UNIQUE NOT NULL,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  category_id UUID NOT NULL REFERENCES public.expense_categories(id) ON DELETE RESTRICT,
  description TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_method_id UUID REFERENCES public.payment_methods(id) ON DELETE SET NULL,
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  reference_number TEXT,
  attachment_url TEXT,
  notes TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 9. UPDATED_AT TRIGGER HELPER
-- ============================================================================

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_suppliers_updated_at BEFORE UPDATE ON public.suppliers FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_customers_updated_at BEFORE UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_purchases_updated_at BEFORE UPDATE ON public.purchases FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_sales_updated_at BEFORE UPDATE ON public.sales FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
