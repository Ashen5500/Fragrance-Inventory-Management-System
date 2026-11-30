"use client";

import * as React from "react";
import { Check, X, Plus } from "lucide-react";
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
  Textarea,
} from "@/components/ui/primitives";
import { formatColomboDateTime, formatLKR } from "@/lib/format";
import { hasPermission } from "@/lib/domain/rbac";
import type { ProductWithStock, UserRoleCode } from "@/types/database";

interface AdjustmentRow {
  id: string;
  adjustment_number: string;
  reason: string;
  bottle_delta: number;
  ml_delta: number;
  unit_delta: number;
  cost_impact: number;
  status: string;
  notes: string | null;
  created_at: string;
  products?: { name: string; sku: string } | null;
  requester?: { full_name: string } | null;
  approver?: { full_name: string } | null;
}

export default function AdjustmentsClient({ userRole }: { userRole: UserRoleCode }) {
  const [adjustments, setAdjustments] = React.useState<AdjustmentRow[]>([]);
  const [products, setProducts] = React.useState<ProductWithStock[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const [form, setForm] = React.useState({
    product_id: "",
    reason: "leakage",
    bottle_delta: "0",
    ml_delta: "-5",
    unit_delta: "0",
    notes: "",
  });

  const canApprove = hasPermission(userRole, "inventory.approve_adjustment");

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [adjRes, prodRes] = await Promise.all([
        fetch("/api/inventory/adjustments"),
        fetch("/api/products"),
      ]);
      const adjJson = await adjRes.json();
      const prodJson = await prodRes.json();
      setAdjustments(adjJson.adjustments ?? []);
      setProducts(prodJson.products ?? []);
      if (!form.product_id && prodJson.products?.[0]?.id) {
        setForm((f) => ({ ...f, product_id: prodJson.products[0].id }));
      }
    } catch {
      toast.error("Failed to load adjustments");
    } finally {
      setLoading(false);
    }
  }, [form.product_id]);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/inventory/adjustments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          bottle_delta: Number(form.bottle_delta),
          ml_delta: Number(form.ml_delta),
          unit_delta: Number(form.unit_delta),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to record adjustment");
      toast.success(
        json.adjustment.status === "approved"
          ? "Stock adjustment applied"
          : "Adjustment submitted for manager approval"
      );
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Adjustment failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAction = async (id: string, action: "approve" | "reject") => {
    try {
      const res = await fetch("/api/inventory/adjustments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adjustment_id: id, action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Action failed");
      toast.success(`Adjustment ${action}d`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#141413]">
            Stock Adjustments
          </h1>
          <p className="text-xs text-[#6E6A63]">
            Record damage, leakage, counting variance, or internal use with threshold-based approval.
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" /> New Adjustment
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Adjustment Requests & History</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-48 w-full" />
          ) : adjustments.length === 0 ? (
            <p className="text-sm text-[#8A847B]">No stock adjustments recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E7E4DC] text-xs uppercase text-[#6E6A63]">
                  <tr>
                    <th className="py-2 pr-4">Number</th>
                    <th className="py-2 pr-4">Product</th>
                    <th className="py-2 pr-4">Reason</th>
                    <th className="py-2 pr-4">Delta</th>
                    <th className="py-2 pr-4">Cost Impact</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFE9]">
                  {adjustments.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 pr-4">
                        <div className="font-medium">{a.adjustment_number}</div>
                        <div className="text-xs text-[#6E6A63]">
                          {formatColomboDateTime(a.created_at)}
                        </div>
                      </td>
                      <td className="py-3 pr-4">{a.products?.name ?? "—"}</td>
                      <td className="py-3 pr-4 capitalize">{a.reason.replace("_", " ")}</td>
                      <td className="py-3 pr-4 tabular-nums">
                        {a.bottle_delta !== 0 && <span>{a.bottle_delta} btl </span>}
                        {a.ml_delta !== 0 && <span>{a.ml_delta} ml </span>}
                        {a.unit_delta !== 0 && <span>{a.unit_delta} units</span>}
                      </td>
                      <td className="py-3 pr-4 tabular-nums">{formatLKR(a.cost_impact)}</td>
                      <td className="py-3 pr-4">
                        <Badge
                          tone={
                            a.status === "approved"
                              ? "success"
                              : a.status === "rejected"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {a.status.replace("_", " ")}
                        </Badge>
                      </td>
                      <td className="py-3">
                        {a.status === "pending_approval" && canApprove ? (
                          <div className="flex gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleAction(a.id, "approve")}
                            >
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleAction(a.id, "reject")}
                            >
                              <X className="h-3.5 w-3.5 text-red-600" />
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#6E6A63]">
                            {a.approver?.full_name ?? "—"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Stock Adjustment"
        subtitle="Negative values deduct inventory; positive values add inventory."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Product</label>
            <Select
              value={form.product_id}
              onChange={(e) => setForm({ ...form, product_id: e.target.value })}
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Reason</label>
            <Select
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
            >
              <option value="leakage">Leakage</option>
              <option value="damage">Damage</option>
              <option value="theft">Theft</option>
              <option value="expiry">Expiry</option>
              <option value="counting_error">Counting Error</option>
              <option value="internal_use">Internal Use</option>
              <option value="promotional_use">Promotional Use</option>
              <option value="other">Other</option>
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Bottle Δ</label>
              <Input
                type="number"
                value={form.bottle_delta}
                onChange={(e) => setForm({ ...form, bottle_delta: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">ML Δ</label>
              <Input
                type="number"
                step="0.01"
                value={form.ml_delta}
                onChange={(e) => setForm({ ...form, ml_delta: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Unit Δ</label>
              <Input
                type="number"
                step="0.01"
                value={form.unit_delta}
                onChange={(e) => setForm({ ...form, unit_delta: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Notes</label>
            <Textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Explain variance or cause..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit Adjustment"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
