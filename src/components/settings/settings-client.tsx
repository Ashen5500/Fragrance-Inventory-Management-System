"use client";

import * as React from "react";
import { Save, Plus, AlertTriangle, RotateCcw, Lock } from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Modal,
  Select,
  Skeleton,
} from "@/components/ui/primitives";
import type { BusinessSettings, PaymentMethod, UserRoleCode } from "@/types/database";
import type { GatewayStatus } from "@/lib/payments/gateway";

export default function SettingsClient({
  userRole = "manager",
}: {
  userRole?: UserRoleCode;
}) {
  const [settings, setSettings] = React.useState<BusinessSettings | null>(null);
  const [methods, setMethods] = React.useState<PaymentMethod[]>([]);
  const [gateways, setGateways] = React.useState<GatewayStatus[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [newMethodName, setNewMethodName] = React.useState("");
  const [newMethodCat, setNewMethodCat] = React.useState("other");

  // Admin Database Reset state
  const [resetModalOpen, setResetModalOpen] = React.useState(false);
  const [resetScope, setResetScope] = React.useState<
    "transactions_and_inventory" | "full_factory_reset"
  >("transactions_and_inventory");
  const [resetConfirmText, setResetConfirmText] = React.useState("");
  const [resetPassword, setResetPassword] = React.useState("");
  const [resetting, setResetting] = React.useState(false);

  const isAdmin = userRole === "admin";

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/settings");
      const json = await res.json();
      setSettings(json.settings);
      setMethods(json.paymentMethods ?? []);
      setGateways(json.gateways ?? []);
    } catch {
      toast.error("Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to update settings");
      setSettings(json.settings);
      toast.success("Business & inventory settings saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSaving(false);
    }
  };

  const addPaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMethodName.trim()) return;
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_payment_method",
          name: newMethodName.trim(),
          category: newMethodCat,
        }),
      });
      if (!res.ok) throw new Error("Failed to add payment method");
      setNewMethodName("");
      toast.success("Payment method added");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  };

  if (loading) return <Skeleton className="h-96 w-full" />;
  if (!settings) return <div className="p-6 text-sm">No settings record found. Run seed SQL.</div>;

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-serif text-2xl font-semibold text-[#141413]">System Settings</h1>
            <p className="text-xs text-[#6E6A63]">
              Configure Sri Lanka retail defaults (LKR, Asia/Colombo), costing, decant rules, and tax.
            </p>
          </div>
          <Button type="submit" disabled={saving}>
            <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save Settings"}
          </Button>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Business Profile</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <div><label className="mb-1 block text-xs font-medium">Business Name</label><Input value={settings.business_name} onChange={(e) => setSettings({ ...settings, business_name: e.target.value })} /></div>
              <div><label className="mb-1 block text-xs font-medium">Phone</label><Input value={settings.phone ?? ""} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} /></div>
              <div><label className="mb-1 block text-xs font-medium">Email</label><Input value={settings.email ?? ""} onChange={(e) => setSettings({ ...settings, email: e.target.value })} /></div>
              <div><label className="mb-1 block text-xs font-medium">Website</label><Input value={settings.website ?? ""} onChange={(e) => setSettings({ ...settings, website: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className="mb-1 block text-xs font-medium">Address</label><Input value={settings.address ?? ""} onChange={(e) => setSettings({ ...settings, address: e.target.value })} /></div>
              <div><label className="mb-1 block text-xs font-medium">Currency</label><Input value={settings.currency} onChange={(e) => setSettings({ ...settings, currency: e.target.value })} /></div>
              <div><label className="mb-1 block text-xs font-medium">Time Zone</label><Input value={settings.timezone} onChange={(e) => setSettings({ ...settings, timezone: e.target.value })} /></div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>POS, Decant & Inventory Rules</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Costing Method</label>
                <Select
                  value={settings.costing_method}
                  onChange={(e) =>
                    setSettings({ ...settings, costing_method: e.target.value as "weighted_average" | "fifo" })
                  }
                >
                  <option value="weighted_average">Weighted Average Cost (Default)</option>
                  <option value="fifo">FIFO (First-In, First-Out)</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Default Decant Sale Method</label>
                <Select
                  value={settings.default_decant_sale_method}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      default_decant_sale_method: e.target.value as "pre_prepared" | "on_demand",
                    })
                  }
                >
                  <option value="pre_prepared">Pre-Prepared Decants</option>
                  <option value="on_demand">Prepare on Demand</option>
                </Select>
              </div>
              <div><label className="mb-1 block text-xs font-medium">Invoice Prefix</label><Input value={settings.invoice_prefix} onChange={(e) => setSettings({ ...settings, invoice_prefix: e.target.value })} /></div>
              <div><label className="mb-1 block text-xs font-medium">Minimum Decant / Custom ML</label><Input type="number" value={settings.min_decant_size_ml} onChange={(e) => setSettings({ ...settings, min_decant_size_ml: Number(e.target.value) })} /></div>
              <div><label className="mb-1 block text-xs font-medium">Low ML Alert Threshold</label><Input type="number" value={settings.low_ml_threshold} onChange={(e) => setSettings({ ...settings, low_ml_threshold: Number(e.target.value) })} /></div>
              <div><label className="mb-1 block text-xs font-medium">Adjustment Approval Threshold (LKR)</label><Input type="number" value={settings.stock_adjustment_approval_threshold_lkr} onChange={(e) => setSettings({ ...settings, stock_adjustment_approval_threshold_lkr: Number(e.target.value) })} /></div>

              <div className="sm:col-span-2 grid gap-2 pt-1 text-xs">
                <label className="flex items-center gap-2"><input type="checkbox" checked={settings.allow_discounts} onChange={(e) => setSettings({ ...settings, allow_discounts: e.target.checked })} /> Allow POS discounts</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={settings.custom_ml_sales_enabled} onChange={(e) => setSettings({ ...settings, custom_ml_sales_enabled: e.target.checked })} /> Enable Custom ML sales</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={settings.allow_negative_stock} onChange={(e) => setSettings({ ...settings, allow_negative_stock: e.target.checked })} /> Allow negative stock (Not recommended)</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={settings.allow_assemble_bottle_from_liquid} onChange={(e) => setSettings({ ...settings, allow_assemble_bottle_from_liquid: e.target.checked })} /> Allow assembling full bottle from liquid inventory when sealed stock is 0</label>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Tax Configuration</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              <div className="flex items-center gap-2 pt-5">
                <input id="tax-en" type="checkbox" checked={settings.tax_enabled} onChange={(e) => setSettings({ ...settings, tax_enabled: e.target.checked })} />
                <label htmlFor="tax-en" className="text-xs font-medium">Enable Tax</label>
              </div>
              <div><label className="mb-1 block text-xs font-medium">Tax Name</label><Input value={settings.tax_name} onChange={(e) => setSettings({ ...settings, tax_name: e.target.value })} /></div>
              <div><label className="mb-1 block text-xs font-medium">Tax Rate (%)</label><Input type="number" step="0.01" value={settings.tax_rate} onChange={(e) => setSettings({ ...settings, tax_rate: Number(e.target.value) })} /></div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Payment Gateway Env Status</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {gateways.map((g) => (
                <div key={g.provider} className="flex items-center justify-between rounded-lg border border-[#F1EFE9] p-2.5">
                  <div>
                    <div className="font-medium">{g.displayName}</div>
                    <div className="text-[#6E6A63]">Env: {g.requiredEnvVars.join(", ")}</div>
                  </div>
                  <Badge tone={g.configured ? "success" : "warning"}>
                    {g.configured ? "Connected" : "Unconfigured"}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </form>

      <Card>
        <CardHeader><CardTitle>Payment Methods</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={addPaymentMethod} className="flex flex-wrap gap-2">
            <Input className="max-w-xs" placeholder="Add custom payment method..." value={newMethodName} onChange={(e) => setNewMethodName(e.target.value)} />
            <Select className="w-40" value={newMethodCat} onChange={(e) => setNewMethodCat(e.target.value)}>
              <option value="other">Other</option>
              <option value="qr">QR Payment</option>
              <option value="bank">Bank Transfer</option>
              <option value="bnpl">Installments / BNPL</option>
              <option value="voucher">Gift Voucher</option>
            </Select>
            <Button type="submit" size="sm"><Plus className="h-3.5 w-3.5" /> Add Method</Button>
          </form>

          <div className="flex flex-wrap gap-2">
            {methods.map((m) => (
              <Badge key={m.id} tone={m.is_active ? "gold" : "neutral"}>
                {m.name} ({m.category})
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      {isAdmin && (
        <Card className="border-red-200 bg-red-50/35">
          <CardHeader className="border-red-100">
            <CardTitle className="flex items-center gap-2 text-red-800">
              <AlertTriangle className="h-4 w-4 text-red-600" />
              Danger Zone — Database Reset
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-2xl space-y-1 text-xs text-[#5C5852]">
              <p className="font-semibold text-[#141413]">
                Reset operational data, inventory balances, sales, purchases, decant runs, and expenses
              </p>
              <p>
                Useful for clearing demo/test transactions before going live. Requires Admin password verification and explicit confirmation. Staff accounts, roles, and settings are always preserved.
              </p>
            </div>
            <Button
              variant="danger"
              onClick={() => {
                setResetConfirmText("");
                setResetPassword("");
                setResetModalOpen(true);
              }}
            >
              <RotateCcw className="h-4 w-4" /> Reset Database
            </Button>
          </CardContent>
        </Card>
      )}

      <Modal
        open={resetModalOpen}
        onClose={() => !resetting && setResetModalOpen(false)}
        title="Confirm Database Reset"
        subtitle="This action permanently deletes operational records and cannot be undone."
        maxWidth="max-w-lg"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (resetConfirmText.trim() !== "RESET DATABASE") {
              toast.error('Type "RESET DATABASE" exactly to confirm.');
              return;
            }
            setResetting(true);
            try {
              const res = await fetch("/api/settings/reset-database", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  password: resetPassword,
                  confirmationText: resetConfirmText.trim(),
                  scope: resetScope,
                }),
              });
              const json = await res.json();
              if (!res.ok) throw new Error(json.error ?? "Reset failed");
              toast.success(json.message ?? "Database reset completed");
              setResetModalOpen(false);
              setResetPassword("");
              setResetConfirmText("");
              await load();
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Database reset failed");
            } finally {
              setResetting(false);
            }
          }}
          className="space-y-4"
        >
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
            <strong>Warning:</strong> All selected records will be permanently removed.
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#5C5852]">
              Reset Scope
            </label>
            <Select
              value={resetScope}
              onChange={(e) =>
                setResetScope(
                  e.target.value as "transactions_and_inventory" | "full_factory_reset"
                )
              }
            >
              <option value="transactions_and_inventory">
                Clear Sales, Purchases, Decants, Expenses &amp; Zero All Stock (Keep Products, Suppliers &amp; Customers)
              </option>
              <option value="full_factory_reset">
                Full Factory Reset (Also Delete Products, Brands, Categories, Suppliers &amp; Customers)
              </option>
            </Select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#5C5852]">
              Type <code className="rounded bg-[#F4F1EA] px-1.5 py-0.5 font-semibold text-red-700">RESET DATABASE</code> to confirm
            </label>
            <Input
              required
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="RESET DATABASE"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#5C5852]">
              Confirm Admin Password *
            </label>
            <Input
              required
              type="password"
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              placeholder="Enter your login password"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              disabled={resetting}
              onClick={() => setResetModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              disabled={resetting || resetConfirmText.trim() !== "RESET DATABASE" || !resetPassword}
            >
              <Lock className="h-3.5 w-3.5" />
              {resetting ? "Resetting Database..." : "Confirm & Reset Database"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
