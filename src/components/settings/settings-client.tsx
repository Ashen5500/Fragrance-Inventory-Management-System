"use client";

import * as React from "react";
import { Save, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Select,
  Skeleton,
} from "@/components/ui/primitives";
import type { BusinessSettings, PaymentMethod } from "@/types/database";
import type { GatewayStatus } from "@/lib/payments/gateway";

export default function SettingsClient() {
  const [settings, setSettings] = React.useState<BusinessSettings | null>(null);
  const [methods, setMethods] = React.useState<PaymentMethod[]>([]);
  const [gateways, setGateways] = React.useState<GatewayStatus[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [newMethodName, setNewMethodName] = React.useState("");
  const [newMethodCat, setNewMethodCat] = React.useState("other");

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
    </div>
  );
}
