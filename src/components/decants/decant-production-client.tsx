"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Droplets, Plus, Trash2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { formatLKR, formatML } from "@/lib/format";

interface DecantBatchLine {
  key: string;
  decant_size_ml: number;
  qty: number;
  selling_price: number;
}

export default function DecantProductionClient() {
  const router = useRouter();
  const [products, setProducts] = React.useState<Array<Record<string, unknown>>>([]);
  const [sizes, setSizes] = React.useState<Array<Record<string, unknown>>>([]);
  const [rules, setRules] = React.useState<Array<Record<string, unknown>>>([]);
  const [packaging, setPackaging] = React.useState<Array<Record<string, unknown>>>([]);
  const [selectedProductId, setSelectedProductId] = React.useState("");
  const [sourceType, setSourceType] = React.useState<"auto" | "open_bottle" | "sealed_bottle">("auto");
  const [additionalPkgCost, setAdditionalPkgCost] = React.useState("0");
  const [notes, setNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const [lines, setLines] = React.useState<DecantBatchLine[]>([
    { key: "l1", decant_size_ml: 10, qty: 5, selling_price: 0 },
  ]);

  React.useEffect(() => {
    fetch("/api/decants")
      .then((r) => r.json())
      .then((d) => {
        setProducts(d.decantableProducts ?? []);
        setSizes(d.sizeConfigs ?? []);
        setRules(d.packagingRules ?? []);
        setPackaging(d.packaging ?? []);
        if (d.decantableProducts?.[0]?.id) {
          setSelectedProductId(String(d.decantableProducts[0].id));
        }
      })
      .catch(() => toast.error("Failed to load decanting data"));
  }, []);

  const selectedProduct = React.useMemo(
    () => products.find((p) => String(p.id) === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  const balance = React.useMemo(() => {
    if (!selectedProduct) return null;
    const raw = Array.isArray(selectedProduct.inventory_balances)
      ? selectedProduct.inventory_balances[0]
      : selectedProduct.inventory_balances;
    const bottleSize = Number(selectedProduct.bottle_size_ml ?? 100);
    const sealed = Number(raw?.sealed_bottles ?? 0);
    const openBottles = Number(raw?.open_bottles ?? 0);
    const openMl = Number(raw?.open_bottle_ml ?? 0);
    const avgCostMl = Number(raw?.avg_cost_per_ml ?? 0);
    const availableMl = sealed * bottleSize + openMl;
    return { bottleSize, sealed, openBottles, openMl, avgCostMl, availableMl };
  }, [selectedProduct]);

  const totalMlRequired = React.useMemo(
    () => lines.reduce((sum, l) => sum + l.decant_size_ml * l.qty, 0),
    [lines]
  );

  const packagingRequirement = React.useMemo(() => {
    const reqMap = new Map<string, { name: string; needed: number; available: number; unitCost: number }>();
    for (const line of lines) {
      const matching = rules.filter(
        (r) => Number(r.decant_size_ml) === Number(line.decant_size_ml)
      );
      for (const r of matching) {
        const pkgId = String(r.packaging_product_id);
        const pkgInfo = packaging.find((pk) => String(pk.id) === pkgId);
        const pkgInv = Array.isArray(pkgInfo?.packaging_inventory)
          ? pkgInfo?.packaging_inventory[0]
          : pkgInfo?.packaging_inventory;
        const unitCost = Number(
          pkgInv?.avg_unit_cost ??
            (r.packaging_products as { unit_cost?: number } | undefined)?.unit_cost ??
            0
        );
        const available = Number(pkgInv?.qty_on_hand ?? 0);
        const name = String(
          pkgInfo?.name ??
            (r.packaging_products as { name?: string } | undefined)?.name ??
            "Packaging"
        );
        const prev = reqMap.get(pkgId) ?? { name, needed: 0, available, unitCost };
        prev.needed += Number(r.qty_per_decant ?? 1) * line.qty;
        reqMap.set(pkgId, prev);
      }
    }
    return Array.from(reqMap.entries()).map(([id, v]) => ({ id, ...v }));
  }, [lines, rules, packaging]);

  const totalBomPkgCost = packagingRequirement.reduce(
    (s, r) => s + r.needed * r.unitCost,
    0
  );
  const liquidCostEstimate = totalMlRequired * (balance?.avgCostMl ?? 0);
  const insufficientLiquid = balance ? totalMlRequired > balance.availableMl : false;
  const insufficientPkg = packagingRequirement.some((r) => r.needed > r.available);

  const handleProduce = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductId || totalMlRequired <= 0) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/decants/production", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_id: selectedProductId,
          source_type: sourceType,
          additional_packaging_cost: Number(additionalPkgCost || 0),
          notes,
          items: lines.map((l) => ({
            decant_size_ml: Number(l.decant_size_ml),
            qty: Number(l.qty),
            selling_price: l.selling_price > 0 ? l.selling_price : undefined,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Production failed");
      toast.success(
        `Produced ${formatML(json.production.total_ml_used)} into decants (${json.production.production_number})`
      );
      router.push("/decants/inventory");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Decant production error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleProduce} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/decants">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          </Link>
          <div>
            <h1 className="font-serif text-2xl font-semibold text-[#141413]">
              Decant Production Workbench
            </h1>
            <p className="text-xs text-[#6E6A63]">
              Convert sealed or open perfume bottles into prepared decants without duplicating liquid value.
            </p>
          </div>
        </div>
        <Button
          type="submit"
          variant="gold"
          disabled={submitting || insufficientLiquid || insufficientPkg || totalMlRequired <= 0}
        >
          <Droplets className="h-4 w-4" />
          {submitting ? "Transferring Liquid..." : "Confirm Decant Production"}
        </Button>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>1. Select Perfume & Decant Batches</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">Source Perfume *</label>
                <Select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                >
                  {products.map((p) => (
                    <option key={String(p.id)} value={String(p.id)}>
                      {String(p.name)} ({String(p.sku)})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">Source Bottle Handling</label>
                <Select
                  value={sourceType}
                  onChange={(e) =>
                    setSourceType(e.target.value as "auto" | "open_bottle" | "sealed_bottle")
                  }
                >
                  <option value="auto">Auto (Use Open Bottle first, then open Sealed)</option>
                  <option value="open_bottle">Prefer Open Bottle Stock</option>
                  <option value="sealed_bottle">Open Sealed Bottle</option>
                </Select>
              </div>
            </div>

            {balance && (
              <div className="grid grid-cols-4 gap-3 rounded-xl border border-[#EAD9B5] bg-[#FBF6EB] p-3 text-xs">
                <div>
                  <div className="text-[#8A847B]">Sealed Bottles</div>
                  <div className="mt-0.5 text-sm font-semibold tabular-nums">{balance.sealed}</div>
                </div>
                <div>
                  <div className="text-[#8A847B]">Open Remaining</div>
                  <div className="mt-0.5 text-sm font-semibold tabular-nums">{formatML(balance.openMl)}</div>
                </div>
                <div>
                  <div className="text-[#8A847B]">Total Available</div>
                  <div className="mt-0.5 text-sm font-semibold tabular-nums">{formatML(balance.availableMl)}</div>
                </div>
                <div>
                  <div className="text-[#8A847B]">Liquid Cost / ML</div>
                  <div className="mt-0.5 text-sm font-semibold tabular-nums">{formatLKR(balance.avgCostMl)}</div>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6E6A63]">
                  Decant Sizes to Prepare
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      {
                        key: `l-${Date.now()}`,
                        decant_size_ml: 15,
                        qty: 2,
                        selling_price: 0,
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" /> Add Size Row
                </Button>
              </div>

              {lines.map((line, idx) => (
                <div
                  key={line.key}
                  className="grid grid-cols-12 items-end gap-2 rounded-lg border border-[#E7E4DC] p-3"
                >
                  <div className="col-span-4">
                    <label className="mb-1 block text-[11px] text-[#6E6A63]">Size (ML)</label>
                    <Select
                      value={String(line.decant_size_ml)}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, decant_size_ml: val } : l))
                        );
                      }}
                    >
                      {sizes.map((s) => (
                        <option key={String(s.id)} value={String(s.size_ml)}>
                          {String(s.size_ml)}ml ({String(s.label)})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="col-span-3">
                    <label className="mb-1 block text-[11px] text-[#6E6A63]">Qty</label>
                    <Input
                      type="number"
                      min={1}
                      value={line.qty}
                      onChange={(e) => {
                        const val = Math.max(1, Number(e.target.value));
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, qty: val } : l))
                        );
                      }}
                    />
                  </div>
                  <div className="col-span-4">
                    <label className="mb-1 block text-[11px] text-[#6E6A63]">
                      Selling Price Override (LKR)
                    </label>
                    <Input
                      type="number"
                      min={0}
                      placeholder="Auto"
                      value={line.selling_price || ""}
                      onChange={(e) => {
                        const val = Number(e.target.value || 0);
                        setLines((prev) =>
                          prev.map((l, i) => (i === idx ? { ...l, selling_price: val } : l))
                        );
                      }}
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={lines.length === 1}
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">
                  Extra Packaging / Labor Cost (LKR)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  value={additionalPkgCost}
                  onChange={(e) => setAdditionalPkgCost(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">Notes</label>
                <Textarea
                  rows={1}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Batch notes..."
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>2. Transfer & Cost Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="space-y-2 border-b border-[#F1EFE9] pb-3">
              <div className="flex justify-between">
                <span className="text-[#6E6A63]">Total ML Required</span>
                <span className="font-semibold tabular-nums">{formatML(totalMlRequired)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E6A63]">Remaining Source ML</span>
                <span className="font-medium tabular-nums">
                  {balance ? formatML(balance.availableMl - totalMlRequired) : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E6A63]">Liquid Cost Transferred</span>
                <span className="font-medium tabular-nums">{formatLKR(liquidCostEstimate)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6E6A63]">Packaging BOM Cost</span>
                <span className="font-medium tabular-nums">
                  {formatLKR(totalBomPkgCost + Number(additionalPkgCost || 0))}
                </span>
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold uppercase text-[#6E6A63]">
                Packaging Materials to Deduct
              </div>
              {packagingRequirement.length === 0 ? (
                <p className="text-xs text-[#8A847B]">No BOM rules matched for selected size.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {packagingRequirement.map((r) => (
                    <div key={r.id} className="flex justify-between">
                      <span className={r.needed > r.available ? "text-red-600 font-medium" : ""}>
                        {r.name}
                      </span>
                      <span className="tabular-nums">
                        {r.needed} / {r.available} avail
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {(insufficientLiquid || insufficientPkg) && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>
                  {insufficientLiquid
                    ? "Insufficient perfume liquid ML available for this production run."
                    : "Insufficient packaging materials in stock."}
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
