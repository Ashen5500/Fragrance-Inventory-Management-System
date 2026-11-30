export type UserRoleCode =
  | "admin"
  | "manager"
  | "cashier"
  | "inventory_staff"
  | "accountant";

export type PermissionCode =
  | "pos.sell"
  | "pos.discount"
  | "pos.custom_price"
  | "products.manage"
  | "purchase.create"
  | "purchase.edit_cost"
  | "inventory.decant"
  | "inventory.adjust"
  | "inventory.approve_adjustment"
  | "sales.refund"
  | "sales.cancel"
  | "reports.profit"
  | "payments.manage"
  | "expenses.manage"
  | "settings.manage"
  | "users.manage";

export type ProductType =
  | "volume_based"
  | "unit_based"
  | "decantable"
  | "non_decantable"
  | "accessory"
  | "packaging";

export type CostingMethod = "weighted_average" | "fifo";
export type DecantSaleMethod = "pre_prepared" | "on_demand";
export type SaleStatus = "completed" | "held" | "cancelled" | "refunded" | "partially_refunded";
export type PaymentStatus = "paid" | "partial" | "unpaid" | "refunded";
export type SaleItemKind =
  | "full_bottle"
  | "pre_prepared_decant"
  | "on_demand_decant"
  | "custom_ml"
  | "unit_item";

export type MovementType =
  | "purchase"
  | "sale"
  | "decant_production"
  | "decant_sale"
  | "full_bottle_sale"
  | "customer_return"
  | "supplier_return"
  | "damage"
  | "leakage"
  | "stock_adjustment"
  | "internal_transfer"
  | "opening_stock"
  | "packaging_consumption";

export type AdjustmentReason =
  | "damage"
  | "leakage"
  | "theft"
  | "expiry"
  | "counting_error"
  | "internal_use"
  | "promotional_use"
  | "other";

export type ReturnCondition =
  | "sealed_resellable"
  | "opened_liquid_usable"
  | "damaged_non_sellable";

export interface BusinessSettings {
  id: string;
  business_name: string;
  logo_url: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  currency: string;
  timezone: string;
  invoice_prefix: string;
  receipt_format: string;
  receipt_footer: string | null;
  default_payment_method_code: string | null;
  allow_discounts: boolean;
  allow_negative_stock: boolean;
  custom_ml_sales_enabled: boolean;
  min_decant_size_ml: number;
  default_decant_sale_method: DecantSaleMethod;
  allow_assemble_bottle_from_liquid: boolean;
  costing_method: CostingMethod;
  low_stock_threshold_bottles: number;
  low_ml_threshold: number;
  stock_adjustment_approval_threshold_lkr: number;
  require_adjustment_approval: boolean;
  decant_return_policy: string;
  tax_enabled: boolean;
  tax_rate: number;
  tax_name: string;
}

export interface Brand {
  id: string;
  name: string;
  country: string | null;
  description: string | null;
  is_active: boolean;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  is_active: boolean;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  company: string | null;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  country: string | null;
  payment_terms: string | null;
  credit_limit: number;
  opening_balance: number;
  current_balance: number;
  notes: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  phone: string | null;
  whatsapp_number: string | null;
  email: string | null;
  address: string | null;
  birthday: string | null;
  customer_type: "retail" | "wholesale" | "corporate" | "vip";
  loyalty_points: number;
  credit_limit: number;
  outstanding_balance: number;
  store_credit: number;
  notes: string | null;
  is_active: boolean;
  created_at: string;
}

export interface InventoryBalance {
  product_id: string;
  sealed_bottles: number;
  open_bottles: number;
  open_bottle_ml: number;
  avg_cost_per_ml: number;
  unit_qty: number;
  avg_unit_cost: number;
  updated_at: string;
}

export interface DecantProduct {
  id: string;
  product_id: string;
  decant_size_ml: number;
  available_qty: number;
  avg_liquid_cost_per_ml: number;
  avg_packaging_cost_per_unit: number;
  selling_price: number;
  is_active: boolean;
}

export interface ProductWithStock {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  brand_id: string | null;
  brand_name?: string | null;
  fragrance_name: string;
  fragrance_variant: string | null;
  category_id: string | null;
  category_name?: string | null;
  product_type: ProductType;
  is_decantable: boolean;
  description: string | null;
  image_url: string | null;
  default_supplier_id: string | null;
  bottle_size_ml: number;
  unit_of_measure: "ml" | "bottle" | "piece" | "set";
  purchase_cost: number;
  selling_price: number;
  price_per_ml: number;
  min_stock_level: number;
  max_stock_level: number;
  reorder_level: number;
  status: "active" | "inactive" | "discontinued";
  created_at: string;
  updated_at: string;
  balance?: InventoryBalance | null;
  decants?: DecantProduct[];
}

export interface PaymentMethod {
  id: string;
  code: string;
  name: string;
  category: "cash" | "card" | "bank" | "qr" | "bnpl" | "credit" | "voucher" | "gateway" | "other";
  gateway_provider: string | null;
  is_gateway: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface StaffUser {
  id: string;
  role_id: string;
  role_code: UserRoleCode;
  role_name: string;
  full_name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  permissions: PermissionCode[];
}
