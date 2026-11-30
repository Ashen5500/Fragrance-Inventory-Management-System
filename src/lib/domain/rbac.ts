import type { PermissionCode, UserRoleCode } from "@/types/database";

export const ROLE_PERMISSIONS: Record<UserRoleCode, PermissionCode[]> = {
  admin: [
    "pos.sell",
    "pos.discount",
    "pos.custom_price",
    "products.manage",
    "purchase.create",
    "purchase.edit_cost",
    "inventory.decant",
    "inventory.adjust",
    "inventory.approve_adjustment",
    "sales.refund",
    "sales.cancel",
    "reports.profit",
    "payments.manage",
    "expenses.manage",
    "settings.manage",
    "users.manage",
  ],
  manager: [
    "pos.sell",
    "pos.discount",
    "pos.custom_price",
    "products.manage",
    "purchase.create",
    "purchase.edit_cost",
    "inventory.decant",
    "inventory.adjust",
    "inventory.approve_adjustment",
    "sales.refund",
    "sales.cancel",
    "reports.profit",
    "payments.manage",
    "expenses.manage",
  ],
  cashier: ["pos.sell", "pos.discount"],
  inventory_staff: [
    "products.manage",
    "purchase.create",
    "inventory.decant",
    "inventory.adjust",
  ],
  accountant: [
    "purchase.edit_cost",
    "reports.profit",
    "payments.manage",
    "expenses.manage",
  ],
};

export function hasPermission(
  role: UserRoleCode | null | undefined,
  permission: PermissionCode,
  explicitPermissions?: PermissionCode[]
): boolean {
  if (!role) return false;
  if (role === "admin") return true;
  if (explicitPermissions && explicitPermissions.length > 0) {
    return explicitPermissions.includes(permission);
  }
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export const MODULE_ACCESS: Record<string, UserRoleCode[]> = {
  "/dashboard": ["admin", "manager", "cashier", "inventory_staff", "accountant"],
  "/pos": ["admin", "manager", "cashier"],
  "/sales": ["admin", "manager", "cashier", "accountant"],
  "/products": ["admin", "manager", "inventory_staff", "cashier"],
  "/inventory": ["admin", "manager", "inventory_staff", "accountant"],
  "/decants": ["admin", "manager", "inventory_staff"],
  "/purchases": ["admin", "manager", "inventory_staff", "accountant"],
  "/suppliers": ["admin", "manager", "inventory_staff", "accountant"],
  "/customers": ["admin", "manager", "cashier", "accountant"],
  "/payments": ["admin", "manager", "accountant"],
  "/expenses": ["admin", "manager", "accountant"],
  "/reports": ["admin", "manager", "accountant"],
  "/settings": ["admin", "manager"],
  "/users": ["admin"],
};

export function canAccessRoute(role: UserRoleCode, pathname: string): boolean {
  if (role === "admin") return true;
  const matchedPrefix = Object.keys(MODULE_ACCESS).find((prefix) =>
    pathname.startsWith(prefix)
  );
  if (!matchedPrefix) return true;
  return MODULE_ACCESS[matchedPrefix]?.includes(role) ?? false;
}
