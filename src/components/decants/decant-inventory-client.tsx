"use client";

import * as React from "react";
import Link from "next/link";
import { Droplets, Plus } from "lucide-react";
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
import { formatLKR, profitMarginPercent } from "@/lib/format";

export default function DecantInventoryClient() {
  const [prepared, setPrepared] = React.useState<Array<Record<string, unknown>>>([]);
  const [packaging, setPackaging] = React.useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = React.useState(true);
  const [restockOpen, setRestockOpen] = React.useState(false);
  const [pkgId, setPkgId] = React.useState("");
  const [qtyAdded, setQtyAdded] = React.useState("50");
  const [unitCost, setUnitCost] = React.useState("140");

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/decants");
      const json = await res.json();
      setPrepared(json.preparedDecants ?? []);
      setPackaging(json.packaging ?? []);
      if (!pkgId && json.packaging?.[0]?.id) {
        setPkgId(String(json.packaging[0].id));
      }
    } catch {
      toast.error("Failed to load decant inventory");
    } finally {
      setLoading(false);
    }
  }, [pkgId]);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/packaging", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packaging_product_id: pkgId,
          qty_added: Number(qtyAdded),
          unit_cost: Number(unitCost),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Restock failed");
      toast.success("Packaging inventory updated");
      setRestockOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#141413]">
            Prepared Decants & Packaging Stock
          </h1>
          <p className="text-xs text-[#6E6A63]">
            Track ready-to-sell decant units, liquid vs packaging cost breakdown, and atomizer/label supplies.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setRestockOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Add Packaging Stock
          </Button>
          <Link href="/decants/production">
            <Button variant="gold" size="sm">
              <Droplets className="h-3.5 w-3.5" /> Prepare Decants
            </Button>
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Prepared Decant Inventory</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-44 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E7E4DC] text-xs uppercase text-[#6E6A63]">
                  <tr>
                    <th className="py-2 pr-4">Perfume</th>
                    <th className="py-2 pr-4">Size</th>
                    <th className="py-2 pr-4">Available Qty</th>
                    <th className="py-2 pr-4">Liquid Cost</th>
                    <th className="py-2 pr-4">Packaging Cost</th>
                    <th className="py-2 pr-4">Total Unit Cost</th>
                    <th className="py-2 pr-4">Selling Price</th>
                    <th className="py-2">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFE9]">
                  {prepared.map((d) => {
                    const prod = Array.isArray(d.products) ? d.products[0] : d.products;
                    const size = Number(d.decant_size_ml);
                    const liq = size * Number(d.avg_liquid_cost_per_ml);
                    const pkg = Number(d.avg_packaging_cost_per_unit);
                    const total = liq + pkg;
                    const sell = Number(d.selling_price);
                    const margin = profitMarginPercent(sell, total);
                    return (
                      <tr key={String(d.id)}>
                        <td className="py-3 pr-4 font-medium">
                          {String((prod as { name?: string } | null)?.name ?? "—")}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge tone="gold">{size}ml</Badge>
                        </td>
                        <td className="py-3 pr-4 font-semibold tabular-nums">
                          {String(d.available_qty)} units
                        </td>
                        <td className="py-3 pr-4 tabular-nums">{formatLKR(liq)}</td>
                        <td className="py-3 pr-4 tabular-nums">{formatLKR(pkg)}</td>
                        <td className="py-3 pr-4 tabular-nums font-medium">{formatLKR(total)}</td>
                        <td className="py-3 pr-4 tabular-nums">{formatLKR(sell)}</td>
                        <td className="py-3 tabular-nums text-emerald-700 font-medium">
                          {margin}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Decant Packaging Materials</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E7E4DC] text-xs uppercase text-[#6E6A63]">
                <tr>
                  <th className="py-2 pr-4">SKU</th>
                  <th className="py-2 pr-4">Item</th>
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4">Qty On Hand</th>
                  <th className="py-2">Avg Unit Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFE9]">
                {packaging.map((pk) => {
                  const inv = Array.isArray(pk.packaging_inventory)
                    ? pk.packaging_inventory[0]
                    : pk.packaging_inventory;
                  const qty = Number(inv?.qty_on_hand ?? 0);
                  const low = qty <= Number(pk.reorder_level ?? 0);
                  return (
                    <tr key={String(pk.id)}>
                      <td className="py-2.5 pr-4 text-xs text-[#6E6A63]">{String(pk.sku)}</td>
                      <td className="py-2.5 pr-4 font-medium">{String(pk.name)}</td>
                      <td className="py-2.5 pr-4 capitalize">{String(pk.packaging_type)}</td>
                      <td className="py-2.5 pr-4 tabular-nums">
                        {qty} {low && <Badge tone="warning">Low</Badge>}
                      </td>
                      <td className="py-2.5 tabular-nums">
                        {formatLKR(Number(inv?.avg_unit_cost ?? pk.unit_cost))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Modal open={restockOpen} onClose={() => setRestockOpen(false)} title="Add Packaging Stock">
        <form onSubmit={handleRestock} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Packaging Item</label>
            <Select value={pkgId} onChange={(e) => setPkgId(e.target.value)}>
              {packaging.map((pk) => (
                <option key={String(pk.id)} value={String(pk.id)}>
                  {String(pk.name)}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Quantity Added</label>
              <Input type="number" min={1} value={qtyAdded} onChange={(e) => setQtyAdded(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Unit Cost (LKR)</label>
              <Input type="number" step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRestockOpen(false)}>Cancel</Button>
            <Button type="submit">Add Stock</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
