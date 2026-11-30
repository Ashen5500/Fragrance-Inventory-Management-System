"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Plus, Trash2, CheckCircle2 } from "lucide-react";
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

interface LineItem {
  key: string;
  product_id: string;
  entry_mode: "full_bottle" | "liquid_ml" | "unit";
  bottle_size_ml: number;
  received_qty: number;
  received_ml: number;
  unit_cost: number;
}

export default function PurchaseCreateClient() {
  const router = useRouter();
  const [suppliers, setSuppliers] = React.useState<Array<{ id: string; name: string; code: string }>>([]);
  const [products, setProducts] = React.useState<Array<{ id: string; name: string; sku: string; bottle_size_ml: number; purchase_cost: number }>>([]);
  const [methods, setMethods] = React.useState<Array<{ id: string; name: string }>>([]);

  const [mode, setMode] = React.useState<"receive_now" | "purchase_order">("receive_now");
  const [supplierId, setSupplierId] = React.useState("");
  const [invoiceNumber, setInvoiceNumber] = React.useState("");
  const [purchaseDate, setPurchaseDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [allocationMethod, setAllocationMethod] = React.useState<"by_value" | "by_volume">("by_value");
  const [discountAmount, setDiscountAmount] = React.useState("0");
  const [shippingCost, setShippingCost] = React.useState("0");
  const [customsCost, setCustomsCost] = React.useState("0");
  const [importDutyCost, setImportDutyCost] = React.useState("0");
  const [transportCost, setTransportCost] = React.useState("0");
  const [otherCharges, setOtherCharges] = React.useState("0");
  const [paidAmount, setPaidAmount] = React.useState("0");
  const [paymentMethodId, setPaymentMethodId] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  const [items, setItems] = React.useState<LineItem[]>([]);

  React.useEffect(() => {
    fetch("/api/purchases")
      .then((r) => r.json())
      .then((d) => {
        setSuppliers(d.suppliers ?? []);
        setProducts(d.products ?? []);
        setMethods(d.paymentMethods ?? []);
        if (d.suppliers?.[0]?.id) setSupplierId(d.suppliers[0].id);
        if (d.paymentMethods?.[0]?.id) setPaymentMethodId(d.paymentMethods[0].id);
        if (d.products?.[0]) {
          const p = d.products[0];
          setItems([
            {
              key: "p1",
              product_id: p.id,
              entry_mode: "full_bottle",
              bottle_size_ml: Number(p.bottle_size_ml || 100),
              received_qty: 5,
              received_ml: 0,
              unit_cost: Number(p.purchase_cost || 9500),
            },
          ]);
        }
      })
      .catch(() => toast.error("Failed to load purchase metadata"));
  }, []);

  const subtotal = items.reduce((sum, it) => {
    const base =
      it.entry_mode === "liquid_ml"
        ? it.received_ml * it.unit_cost
        : it.received_qty * it.unit_cost;
    return sum + base;
  }, 0);

  const totalMl = items.reduce((sum, it) => {
    if (it.entry_mode === "full_bottle") return sum + it.received_qty * it.bottle_size_ml;
    if (it.entry_mode === "liquid_ml") return sum + it.received_ml;
    return sum;
  }, 0);

  const extraCosts =
    Number(shippingCost || 0) +
    Number(customsCost || 0) +
    Number(importDutyCost || 0) +
    Number(transportCost || 0) +
    Number(otherCharges || 0);

  const netTotal = Math.max(0, subtotal + extraCosts - Number(discountAmount || 0));
  const outstanding = Math.max(0, netTotal - Number(paidAmount || 0));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId || items.length === 0) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          supplier_id: supplierId,
          invoice_number: invoiceNumber || null,
          purchase_date: purchaseDate,
          discount_amount: Number(discountAmount || 0),
          shipping_cost: Number(shippingCost || 0),
          customs_cost: Number(customsCost || 0),
          import_duty_cost: Number(importDutyCost || 0),
          transport_cost: Number(transportCost || 0),
          other_charges: Number(otherCharges || 0),
          cost_allocation_method: allocationMethod,
          paid_amount: Number(paidAmount || 0),
          payment_method_id: paymentMethodId || null,
          notes,
          items: items.map((it) => ({
            product_id: it.product_id,
            entry_mode: it.entry_mode,
            bottle_size_ml: it.bottle_size_ml,
            received_qty: it.received_qty,
            received_ml: it.received_ml,
            unit_cost: it.unit_cost,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to save purchase");
      toast.success(
        mode === "purchase_order"
          ? `Purchase Order ${json.purchaseOrder.po_number} created`
          : `Stock received (${json.purchase.purchase_number})`
      );
      router.push("/purchases");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Purchase failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/purchases">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          </Link>
          <div>
            <h1 className="font-serif text-2xl font-semibold text-[#141413]">
              Receive Stock / New Purchase
            </h1>
            <p className="text-xs text-[#6E6A63]">
              Add full bottles or bulk ML liquid with landed cost allocation & weighted average update.
            </p>
          </div>
        </div>
        <Button type="submit" variant="primary" disabled={submitting}>
          <CheckCircle2 className="h-4 w-4" />
          {submitting
            ? "Processing..."
            : mode === "purchase_order"
              ? "Save Purchase Order"
              : "Receive Stock & Update Valuation"}
        </Button>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Purchase Header & Line Items</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">Action</label>
                <Select value={mode} onChange={(e) => setMode(e.target.value as "receive_now" | "purchase_order")}>
                  <option value="receive_now">Receive Stock Now</option>
                  <option value="purchase_order">Create Purchase Order</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">Supplier *</label>
                <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">Supplier Invoice #</label>
                <Input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} placeholder="INV-8821" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">Date</label>
                <Input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs font-semibold uppercase text-[#6E6A63]">Items</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const p = products[0];
                  if (!p) return;
                  setItems((prev) => [
                    ...prev,
                    {
                      key: `p-${Date.now()}`,
                      product_id: p.id,
                      entry_mode: "full_bottle",
                      bottle_size_ml: Number(p.bottle_size_ml || 100),
                      received_qty: 1,
                      received_ml: 0,
                      unit_cost: Number(p.purchase_cost || 0),
                    },
                  ]);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Add Product Row
              </Button>
            </div>

            <div className="space-y-3">
              {items.map((it, idx) => {
                const lineTotal =
                  it.entry_mode === "liquid_ml"
                    ? it.received_ml * it.unit_cost
                    : it.received_qty * it.unit_cost;
                const mlAdded =
                  it.entry_mode === "full_bottle"
                    ? it.received_qty * it.bottle_size_ml
                    : it.entry_mode === "liquid_ml"
                      ? it.received_ml
                      : 0;
                const costPerMl = mlAdded > 0 ? lineTotal / mlAdded : 0;

                return (
                  <div key={it.key} className="space-y-2 rounded-xl border border-[#E7E4DC] p-3">
                    <div className="grid grid-cols-12 items-end gap-2">
                      <div className="col-span-4">
                        <label className="mb-1 block text-[11px] text-[#6E6A63]">Product</label>
                        <Select
                          value={it.product_id}
                          onChange={(e) => {
                            const prod = products.find((p) => p.id === e.target.value);
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      product_id: e.target.value,
                                      bottle_size_ml: Number(prod?.bottle_size_ml || 100),
                                      unit_cost: Number(prod?.purchase_cost || 0),
                                    }
                                  : row
                              )
                            );
                          }}
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </Select>
                      </div>
                      <div className="col-span-3">
                        <label className="mb-1 block text-[11px] text-[#6E6A63]">Entry Mode</label>
                        <Select
                          value={it.entry_mode}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, entry_mode: e.target.value as LineItem["entry_mode"] }
                                  : row
                              )
                            )
                          }
                        >
                          <option value="full_bottle">Option A: Full Bottles</option>
                          <option value="liquid_ml">Option B: Liquid (ML)</option>
                          <option value="unit">Unit Item</option>
                        </Select>
                      </div>

                      {it.entry_mode === "liquid_ml" ? (
                        <div className="col-span-2">
                          <label className="mb-1 block text-[11px] text-[#6E6A63]">ML Added</label>
                          <Input
                            type="number"
                            step="0.01"
                            value={it.received_ml}
                            onChange={(e) =>
                              setItems((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, received_ml: Number(e.target.value) } : row
                                )
                              )
                            }
                          />
                        </div>
                      ) : (
                        <div className="col-span-2">
                          <label className="mb-1 block text-[11px] text-[#6E6A63]">Qty</label>
                          <Input
                            type="number"
                            value={it.received_qty}
                            onChange={(e) =>
                              setItems((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, received_qty: Number(e.target.value) } : row
                                )
                              )
                            }
                          />
                        </div>
                      )}

                      <div className="col-span-2">
                        <label className="mb-1 block text-[11px] text-[#6E6A63]">
                          {it.entry_mode === "liquid_ml" ? "Cost / ML" : "Cost / Unit"}
                        </label>
                        <Input
                          type="number"
                          step="0.01"
                          value={it.unit_cost}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, unit_cost: Number(e.target.value) } : row
                              )
                            )
                          }
                        />
                      </div>

                      <div className="col-span-1 flex justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={items.length === 1}
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      </div>
                    </div>

                    <div className="flex justify-between text-xs text-[#6E6A63]">
                      <span>Added Volume: {formatML(mlAdded)}</span>
                      <span>
                        Line Cost: <strong>{formatLKR(lineTotal)}</strong>
                        {costPerMl > 0 && ` (${formatLKR(costPerMl)} / ml)`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Notes</label>
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Landed Costs & Payment</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Cost Allocation Method</label>
              <Select
                value={allocationMethod}
                onChange={(e) => setAllocationMethod(e.target.value as "by_value" | "by_volume")}
              >
                <option value="by_value">Proportional by Line Value</option>
                <option value="by_volume">Proportional by ML Volume</option>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="mb-1 block text-[11px] text-[#6E6A63]">Discount</label><Input type="number" value={discountAmount} onChange={(e) => setDiscountAmount(e.target.value)} /></div>
              <div><label className="mb-1 block text-[11px] text-[#6E6A63]">Shipping</label><Input type="number" value={shippingCost} onChange={(e) => setShippingCost(e.target.value)} /></div>
              <div><label className="mb-1 block text-[11px] text-[#6E6A63]">Customs</label><Input type="number" value={customsCost} onChange={(e) => setCustomsCost(e.target.value)} /></div>
              <div><label className="mb-1 block text-[11px] text-[#6E6A63]">Import Duty</label><Input type="number" value={importDutyCost} onChange={(e) => setImportDutyCost(e.target.value)} /></div>
              <div><label className="mb-1 block text-[11px] text-[#6E6A63]">Transport</label><Input type="number" value={transportCost} onChange={(e) => setTransportCost(e.target.value)} /></div>
              <div><label className="mb-1 block text-[11px] text-[#6E6A63]">Other</label><Input type="number" value={otherCharges} onChange={(e) => setOtherCharges(e.target.value)} /></div>
            </div>

            <div className="space-y-1.5 border-y border-[#F1EFE9] py-3 text-xs">
              <div className="flex justify-between"><span>Total ML Added</span><span className="font-medium tabular-nums">{formatML(totalMl)}</span></div>
              <div className="flex justify-between"><span>Items Subtotal</span><span className="tabular-nums">{formatLKR(subtotal)}</span></div>
              <div className="flex justify-between"><span>Extra Landed Charges</span><span className="tabular-nums">{formatLKR(extraCosts)}</span></div>
              <div className="flex justify-between text-sm font-semibold"><span>Net Purchase Total</span><span className="tabular-nums">{formatLKR(netTotal)}</span></div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Payment Method</label>
              <Select value={paymentMethodId} onChange={(e) => setPaymentMethodId(e.target.value)}>
                {methods.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Paid Amount Now (LKR)</label>
              <Input type="number" step="0.01" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} />
            </div>
            <div className="flex justify-between rounded-lg bg-[#FBF6EB] px-3 py-2 text-xs font-medium text-[#8F6D2B]">
              <span>Supplier Balance Due</span>
              <span className="tabular-nums">{formatLKR(outstanding)}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
