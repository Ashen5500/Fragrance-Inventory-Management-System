"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Plus, Trash2, CheckCircle2, PackagePlus, Truck } from "lucide-react";
import { toast } from "sonner";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Modal,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { formatLKR, formatML, getColomboTodayDateString } from "@/lib/format";

interface LineItem {
  key: string;
  product_id: string;
  entry_mode: "full_bottle" | "liquid_ml" | "unit";
  bottle_size_ml: number;
  received_qty: number;
  received_ml: number;
  unit_cost: number;
}

interface PurchaseProductOption {
  id: string;
  name: string;
  sku: string;
  bottle_size_ml: number;
  product_type?: string;
  purchase_cost: number;
}

export default function PurchaseCreateClient() {
  const router = useRouter();
  const [suppliers, setSuppliers] = React.useState<Array<{ id: string; name: string; code: string }>>([]);
  const [products, setProducts] = React.useState<PurchaseProductOption[]>([]);
  const [brands, setBrands] = React.useState<Array<{ id: string; name: string }>>([]);
  const [categories, setCategories] = React.useState<Array<{ id: string; name: string }>>([]);
  const [methods, setMethods] = React.useState<Array<{ id: string; name: string }>>([]);

  const [mode, setMode] = React.useState<"receive_now" | "purchase_order">("receive_now");
  const [supplierId, setSupplierId] = React.useState("");
  const [invoiceNumber, setInvoiceNumber] = React.useState("");
  const [purchaseDate, setPurchaseDate] = React.useState(() => getColomboTodayDateString());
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

  // Quick Add New Product modal state
  const [productModalOpen, setProductModalOpen] = React.useState(false);
  const [targetRowIndex, setTargetRowIndex] = React.useState<number | null>(null);
  const [savingProduct, setSavingProduct] = React.useState(false);
  const [newProd, setNewProd] = React.useState({
    name: "",
    sku: "",
    fragrance_name: "",
    fragrance_variant: "",
    brand_id: "",
    category_id: "",
    product_type: "decantable",
    bottle_size_ml: "100",
    purchase_cost: "0",
    selling_price: "0",
    price_per_ml: "0",
  });

  // Quick Add Supplier modal state
  const [supplierModalOpen, setSupplierModalOpen] = React.useState(false);
  const [savingSupplier, setSavingSupplier] = React.useState(false);
  const [newSup, setNewSup] = React.useState({
    code: "",
    name: "",
    company: "",
    phone: "",
  });

  React.useEffect(() => {
    fetch("/api/purchases")
      .then((r) => r.json())
      .then((d) => {
        setSuppliers(d.suppliers ?? []);
        setProducts(d.products ?? []);
        setBrands(d.brands ?? []);
        setCategories(d.categories ?? []);
        setMethods(d.paymentMethods ?? []);
        if (d.suppliers?.[0]?.id) setSupplierId(d.suppliers[0].id);
        if (d.paymentMethods?.[0]?.id) setPaymentMethodId(d.paymentMethods[0].id);
        if (d.products?.[0]) {
          const p = d.products[0];
          setItems([
            {
              key: "p1",
              product_id: p.id,
              entry_mode: p.product_type === "accessory" || p.product_type === "unit_based" ? "unit" : "full_bottle",
              bottle_size_ml: Number(p.bottle_size_ml || 100),
              received_qty: 1,
              received_ml: 0,
              unit_cost: Number(p.purchase_cost || 0),
            },
          ]);
        }
      })
      .catch(() => toast.error("Failed to load purchase metadata"));
  }, []);

  const openQuickProductModal = (rowIdx: number | null) => {
    setTargetRowIndex(rowIdx);
    setNewProd({
      name: "",
      sku: "",
      fragrance_name: "",
      fragrance_variant: "",
      brand_id: "",
      category_id: "",
      product_type: "decantable",
      bottle_size_ml: "100",
      purchase_cost: "0",
      selling_price: "0",
      price_per_ml: "0",
    });
    setProductModalOpen(true);
  };

  const handleQuickCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    try {
      const isUnit = newProd.product_type === "accessory" || newProd.product_type === "unit_based";
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newProd.name.trim(),
          sku: newProd.sku.trim(),
          fragrance_name: (newProd.fragrance_name || newProd.name).trim(),
          fragrance_variant: newProd.fragrance_variant.trim() || null,
          brand_id: newProd.brand_id || null,
          category_id: newProd.category_id || null,
          product_type: newProd.product_type,
          is_decantable: newProd.product_type === "decantable" || newProd.product_type === "volume_based",
          default_supplier_id: supplierId || null,
          bottle_size_ml: isUnit ? 0 : Number(newProd.bottle_size_ml || 100),
          unit_of_measure: isUnit ? "piece" : "ml",
          purchase_cost: Number(newProd.purchase_cost || 0),
          selling_price: Number(newProd.selling_price || 0),
          price_per_ml: Number(newProd.price_per_ml || 0),
          status: "active",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to create product");

      const created: PurchaseProductOption = {
        id: json.product.id,
        name: json.product.name,
        sku: json.product.sku,
        bottle_size_ml: Number(json.product.bottle_size_ml || 100),
        product_type: json.product.product_type,
        purchase_cost: Number(json.product.purchase_cost || 0),
      };

      setProducts((prev) => [...prev, created]);

      const entryMode: LineItem["entry_mode"] = isUnit ? "unit" : "full_bottle";
      if (targetRowIndex !== null) {
        setItems((prev) =>
          prev.map((row, idx) =>
            idx === targetRowIndex
              ? {
                  ...row,
                  product_id: created.id,
                  entry_mode: entryMode,
                  bottle_size_ml: created.bottle_size_ml,
                  unit_cost: created.purchase_cost,
                }
              : row
          )
        );
      } else {
        setItems((prev) => [
          ...prev,
          {
            key: `p-${Date.now()}`,
            product_id: created.id,
            entry_mode: entryMode,
            bottle_size_ml: created.bottle_size_ml,
            received_qty: 1,
            received_ml: 0,
            unit_cost: created.purchase_cost,
          },
        ]);
      }

      toast.success(`Added "${created.name}" and selected it in this purchase`);
      setProductModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add product");
    } finally {
      setSavingProduct(false);
    }
  };

  const handleQuickCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSupplier(true);
    try {
      const code =
        newSup.code.trim() || `SUP-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const res = await fetch("/api/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          name: newSup.name.trim(),
          company: newSup.company.trim() || null,
          phone: newSup.phone.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to create supplier");
      setSuppliers((prev) => [...prev, json.supplier]);
      setSupplierId(json.supplier.id);
      toast.success(`Supplier "${json.supplier.name}" added`);
      setSupplierModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add supplier");
    } finally {
      setSavingSupplier(false);
    }
  };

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
    if (!supplierId) {
      toast.error("Please select or add a supplier first.");
      return;
    }
    if (items.length === 0) {
      toast.error("Please add at least one product row.");
      return;
    }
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
    <>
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
                Add full bottles or bulk ML liquid with landed cost allocation &amp; weighted average update.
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
            <CardHeader><CardTitle>Purchase Header &amp; Line Items</CardTitle></CardHeader>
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
                  <div className="mb-1 flex items-center justify-between">
                    <label className="block text-xs font-medium text-[#5C5852]">Supplier *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setNewSup({ code: "", name: "", company: "", phone: "" });
                        setSupplierModalOpen(true);
                      }}
                      className="text-[11px] font-medium text-[#9F7C37] hover:underline cursor-pointer"
                    >
                      + New
                    </button>
                  </div>
                  <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                    {suppliers.length === 0 ? (
                      <option value="">No suppliers — click + New</option>
                    ) : (
                      suppliers.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))
                    )}
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#5C5852]">Supplier Invoice #</label>
                  <Input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} placeholder="INV-8821" />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="block text-xs font-medium text-[#5C5852]">
                      Stock / Purchase Date
                      {purchaseDate !== getColomboTodayDateString() && (
                        <span className="ml-1 rounded bg-amber-100 px-1 py-0.5 text-[10px] font-semibold text-amber-800">
                          Historical
                        </span>
                      )}
                    </label>
                    {purchaseDate !== getColomboTodayDateString() && (
                      <button
                        type="button"
                        onClick={() => setPurchaseDate(getColomboTodayDateString())}
                        className="text-[10px] font-medium text-[#9F7C37] hover:underline cursor-pointer"
                      >
                        Today
                      </button>
                    )}
                  </div>
                  <Input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value || getColomboTodayDateString())}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <span className="text-xs font-semibold uppercase text-[#6E6A63]">Items</span>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="gold"
                    onClick={() => openQuickProductModal(null)}
                  >
                    <PackagePlus className="h-3.5 w-3.5" /> Create New Product
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const p = products[0];
                      if (!p) {
                        openQuickProductModal(null);
                        return;
                      }
                      const isUnit = p.product_type === "accessory" || p.product_type === "unit_based";
                      setItems((prev) => [
                        ...prev,
                        {
                          key: `p-${Date.now()}`,
                          product_id: p.id,
                          entry_mode: isUnit ? "unit" : "full_bottle",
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
              </div>

              <div className="space-y-3">
                {items.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#E7E4DC] bg-[#FAF9F6] p-8 text-center">
                    <p className="text-sm font-medium text-[#141413]">
                      {products.length === 0
                        ? "No products in your catalog yet"
                        : "No purchase items added yet"}
                    </p>
                    <p className="mt-1 text-xs text-[#6E6A63]">
                      Create a new product directly from here or add an existing product row.
                    </p>
                    <div className="mt-4 flex justify-center gap-2">
                      <Button type="button" size="sm" variant="gold" onClick={() => openQuickProductModal(null)}>
                        <PackagePlus className="h-3.5 w-3.5" /> Create New Product
                      </Button>
                      {products.length > 0 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const p = products[0]!;
                            setItems([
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
                          <Plus className="h-3.5 w-3.5" /> Add Existing Product
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  items.map((it, idx) => {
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
                            <div className="mb-1 flex items-center justify-between">
                              <label className="block text-[11px] text-[#6E6A63]">Product</label>
                              <button
                                type="button"
                                onClick={() => openQuickProductModal(idx)}
                                className="text-[11px] font-medium text-[#9F7C37] hover:underline cursor-pointer"
                              >
                                + New
                              </button>
                            </div>
                            <Select
                              value={it.product_id}
                              onChange={(e) => {
                                if (e.target.value === "__create_new__") {
                                  openQuickProductModal(idx);
                                  return;
                                }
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
                                <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>
                              ))}
                              <option value="__create_new__">+ Create New Product...</option>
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
                  })
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">Notes</label>
                <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Landed Costs &amp; Payment</CardTitle></CardHeader>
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

      {/* Quick Create Product Modal */}
      <Modal
        open={productModalOpen}
        onClose={() => !savingProduct && setProductModalOpen(false)}
        title="Create New Product for Purchase"
        subtitle="Adds the product to your catalog and selects it immediately in this purchase."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleQuickCreateProduct} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Product Name *</label>
            <Input
              required
              value={newProd.name}
              onChange={(e) =>
                setNewProd((p) => ({
                  ...p,
                  name: e.target.value,
                  fragrance_name: p.fragrance_name || e.target.value,
                }))
              }
              placeholder="e.g. Hawas Ice 100ml EDP"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">SKU *</label>
            <Input
              required
              value={newProd.sku}
              onChange={(e) => setNewProd({ ...newProd, sku: e.target.value })}
              placeholder="e.g. RAS-HWS-ICE-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Fragrance Line *</label>
            <Input
              required
              value={newProd.fragrance_name}
              onChange={(e) => setNewProd({ ...newProd, fragrance_name: e.target.value })}
              placeholder="e.g. Hawas"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Variant</label>
            <Input
              value={newProd.fragrance_variant}
              onChange={(e) => setNewProd({ ...newProd, fragrance_variant: e.target.value })}
              placeholder="e.g. Ice / Tropical"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Brand</label>
            <Select
              value={newProd.brand_id}
              onChange={(e) => setNewProd({ ...newProd, brand_id: e.target.value })}
            >
              <option value="">None / Optional</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Category</label>
            <Select
              value={newProd.category_id}
              onChange={(e) => setNewProd({ ...newProd, category_id: e.target.value })}
            >
              <option value="">None / Optional</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Product Type</label>
            <Select
              value={newProd.product_type}
              onChange={(e) => setNewProd({ ...newProd, product_type: e.target.value })}
            >
              <option value="decantable">Decantable Perfume</option>
              <option value="volume_based">Volume-Based Liquid</option>
              <option value="non_decantable">Non-Decantable Bottle</option>
              <option value="unit_based">Unit-Based Item</option>
              <option value="accessory">Accessory</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Bottle Size (ML)</label>
            <Input
              type="number"
              step="0.01"
              value={newProd.bottle_size_ml}
              onChange={(e) => setNewProd({ ...newProd, bottle_size_ml: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Purchase Cost (LKR)</label>
            <Input
              type="number"
              step="0.01"
              value={newProd.purchase_cost}
              onChange={(e) => setNewProd({ ...newProd, purchase_cost: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Selling Price (LKR)</label>
            <Input
              type="number"
              step="0.01"
              value={newProd.selling_price}
              onChange={(e) => setNewProd({ ...newProd, selling_price: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Decant Price / ML (LKR)</label>
            <Input
              type="number"
              step="0.01"
              value={newProd.price_per_ml}
              onChange={(e) => setNewProd({ ...newProd, price_per_ml: e.target.value })}
            />
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button variant="outline" disabled={savingProduct} onClick={() => setProductModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gold" disabled={savingProduct}>
              <PackagePlus className="h-4 w-4" />
              {savingProduct ? "Adding..." : "Create & Select Product"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Quick Create Supplier Modal */}
      <Modal
        open={supplierModalOpen}
        onClose={() => !savingSupplier && setSupplierModalOpen(false)}
        title="Add New Supplier"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleQuickCreateSupplier} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Supplier Name *</label>
            <Input
              required
              value={newSup.name}
              onChange={(e) => setNewSup({ ...newSup, name: e.target.value })}
              placeholder="e.g. Al Haramain Gulf Trading"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Supplier Code (Optional)</label>
            <Input
              value={newSup.code}
              onChange={(e) => setNewSup({ ...newSup, code: e.target.value })}
              placeholder="Auto-generated if blank"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Company</label>
            <Input
              value={newSup.company}
              onChange={(e) => setNewSup({ ...newSup, company: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Phone</label>
            <Input
              value={newSup.phone}
              onChange={(e) => setNewSup({ ...newSup, phone: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" disabled={savingSupplier} onClick={() => setSupplierModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingSupplier}>
              <Truck className="h-4 w-4" />
              {savingSupplier ? "Saving..." : "Create Supplier"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
