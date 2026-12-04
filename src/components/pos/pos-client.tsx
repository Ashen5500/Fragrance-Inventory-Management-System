"use client";

import * as React from "react";
import {
  Search,
  ShoppingBag,
  Trash2,
  UserPlus,
  PauseCircle,
  PlayCircle,
  Printer,
  Download,
  MessageCircle,
  Plus,
  Droplets,
  Package,
} from "lucide-react";
import { toast } from "sonner";
import jsPDF from "jspdf";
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
import { formatLKR, formatML, getColomboTodayDateString } from "@/lib/format";
import { hasPermission } from "@/lib/domain/rbac";
import type {
  BusinessSettings,
  Category,
  Customer,
  PaymentMethod,
  SaleItemKind,
  UserRoleCode,
} from "@/types/database";

interface PosProduct {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  image_url: string | null;
  product_type: string;
  is_decantable: boolean;
  bottle_size_ml: number;
  selling_price: number;
  price_per_ml: number;
  category_id: string | null;
  brands?: { name: string } | null;
  inventory_balances?: {
    sealed_bottles: number;
    open_bottles: number;
    open_bottle_ml: number;
    unit_qty: number;
  } | null;
  decant_products?: Array<{
    id: string;
    decant_size_ml: number;
    available_qty: number;
    selling_price: number;
  }>;
}

interface CartItem {
  key: string;
  product: PosProduct;
  item_kind: SaleItemKind;
  decant_size_ml?: number;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  is_custom_price: boolean;
}

interface PaymentLine {
  key: string;
  payment_method_id: string;
  amount: number;
  reference_number: string;
}

export default function PosClient({
  userRole,
  businessName,
}: {
  userRole: UserRoleCode;
  businessName: string;
}) {
  const [products, setProducts] = React.useState<PosProduct[]>([]);
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [customers, setCustomers] = React.useState<Customer[]>([]);
  const [methods, setMethods] = React.useState<PaymentMethod[]>([]);
  const [settings, setSettings] = React.useState<BusinessSettings | null>(null);
  const [heldSales, setHeldSales] = React.useState<Array<Record<string, unknown>>>([]);
  const [decantSizes, setDecantSizes] = React.useState<Array<{ size_ml: number; label: string }>>([]);
  const [loading, setLoading] = React.useState(true);

  const [query, setQuery] = React.useState("");
  const [catFilter, setCatFilter] = React.useState("all");
  const [cart, setCart] = React.useState<CartItem[]>([]);
  const [customerId, setCustomerId] = React.useState("");
  const [saleDate, setSaleDate] = React.useState(() => getColomboTodayDateString());
  const [cartDiscount, setCartDiscount] = React.useState("0");
  const [notes, setNotes] = React.useState("");
  const [payments, setPayments] = React.useState<PaymentLine[]>([]);
  const [submitting, setSubmitting] = React.useState(false);

  // Modals
  const [selectorProduct, setSelectorProduct] = React.useState<PosProduct | null>(null);
  const [selKind, setSelKind] = React.useState<SaleItemKind>("pre_prepared_decant");
  const [selSizeMl, setSelSizeMl] = React.useState("10");
  const [selQty, setSelQty] = React.useState("1");
  const [selPrice, setSelPrice] = React.useState("0");
  const [selCustomPrice, setSelCustomPrice] = React.useState(false);

  const [custModal, setCustModal] = React.useState(false);
  const [newCust, setNewCust] = React.useState({ name: "", phone: "", whatsapp_number: "" });
  const [heldModal, setHeldModal] = React.useState(false);
  const [receiptSale, setReceiptSale] = React.useState<{
    invoice_number: string;
    total_amount: number;
    items: CartItem[];
    customerName: string;
    sale_id: string;
  } | null>(null);

  const canDiscount = hasPermission(userRole, "pos.discount");
  const canCustomPrice = hasPermission(userRole, "pos.custom_price");

  const loadPos = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/pos");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load POS");
      const prods = (json.products ?? []).map((p: Record<string, unknown>) => ({
        ...p,
        brands: Array.isArray(p.brands) ? p.brands[0] : p.brands,
        inventory_balances: Array.isArray(p.inventory_balances)
          ? p.inventory_balances[0]
          : p.inventory_balances,
      }));
      setProducts(prods);
      setCategories(json.categories ?? []);
      setCustomers(json.customers ?? []);
      setMethods(json.paymentMethods ?? []);
      setSettings(json.settings ?? null);
      setHeldSales(json.heldSales ?? []);
      setDecantSizes(json.decantSizes ?? []);

      if (json.paymentMethods?.[0]?.id && payments.length === 0) {
        setPayments([
          {
            key: "pm-1",
            payment_method_id: json.paymentMethods[0].id,
            amount: 0,
            reference_number: "",
          },
        ]);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load POS");
    } finally {
      setLoading(false);
    }
  }, [payments.length]);

  React.useEffect(() => {
    loadPos();
  }, [loadPos]);

  const filteredProducts = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== "all" && p.category_id !== catFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode ?? "").toLowerCase().includes(q) ||
        (p.brands?.name ?? "").toLowerCase().includes(q)
      );
    });
  }, [products, query, catFilter]);

  const openProductSelector = (product: PosProduct) => {
    if (product.product_type === "accessory" || product.product_type === "unit_based") {
      addCartLine(product, "unit_item", undefined, 1, Number(product.selling_price), false);
      return;
    }
    setSelectorProduct(product);
    const defaultKind: SaleItemKind =
      product.decant_products && product.decant_products.some((d) => d.available_qty > 0)
        ? settings?.default_decant_sale_method === "on_demand"
          ? "on_demand_decant"
          : "pre_prepared_decant"
        : "full_bottle";
    setSelKind(defaultKind);
    setSelQty("1");
    setSelCustomPrice(false);
    if (defaultKind === "full_bottle") {
      setSelPrice(String(product.selling_price));
    } else {
      const firstAvail = product.decant_products?.find((d) => d.available_qty > 0);
      const size = firstAvail ? firstAvail.decant_size_ml : 10;
      setSelSizeMl(String(size));
      setSelPrice(
        String(
          firstAvail?.selling_price ??
            Math.round((Number(product.price_per_ml || 150) * size) * 100) / 100
        )
      );
    }
  };

  const addCartLine = (
    product: PosProduct,
    item_kind: SaleItemKind,
    decant_size_ml: number | undefined,
    quantity: number,
    unit_price: number,
    is_custom_price: boolean
  ) => {
    setCart((prev) => [
      ...prev,
      {
        key: `${product.id}-${item_kind}-${decant_size_ml ?? "full"}-${Date.now()}`,
        product,
        item_kind,
        decant_size_ml,
        quantity,
        unit_price,
        discount_amount: 0,
        is_custom_price,
      },
    ]);
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    const q = query.trim().toLowerCase();
    if (!q) return;
    const exact = products.find(
      (p) => (p.barcode ?? "").toLowerCase() === q || p.sku.toLowerCase() === q
    );
    if (exact) {
      openProductSelector(exact);
      setQuery("");
    }
  };

  const subtotal = cart.reduce(
    (s, c) => s + Math.max(0, c.quantity * c.unit_price - c.discount_amount),
    0
  );
  const disc = canDiscount ? Number(cartDiscount || 0) : 0;
  const taxable = Math.max(0, subtotal - disc);
  const taxAmount =
    settings?.tax_enabled && settings.tax_rate > 0
      ? Math.round(taxable * (settings.tax_rate / 100) * 100) / 100
      : 0;
  const grandTotal = Math.max(0, Math.round((taxable + taxAmount) * 100) / 100);

  // Sync single payment amount automatically when there is 1 payment line
  React.useEffect(() => {
    if (payments.length === 1) {
      setPayments((prev) =>
        prev[0] ? [{ ...prev[0], amount: grandTotal }] : prev
      );
    }
  }, [grandTotal, payments.length]);

  const paymentSum = payments.reduce((s, p) => s + Number(p.amount || 0), 0);

  const handleCheckout = async (status: "completed" | "held") => {
    if (cart.length === 0) {
      toast.error("Add items to the cart first");
      return;
    }
    if (status === "completed" && Math.abs(paymentSum - grandTotal) > 0.05) {
      toast.error(`Payment total (${formatLKR(paymentSum)}) must equal ${formatLKR(grandTotal)}`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/pos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: customerId || null,
          status,
          sale_date: saleDate,
          discount_amount: disc,
          notes: notes || null,
          items: cart.map((c) => ({
            product_id: c.product.id,
            item_kind: c.item_kind,
            decant_size_ml: c.decant_size_ml,
            quantity: c.quantity,
            unit_price: c.unit_price,
            discount_amount: c.discount_amount,
            is_custom_price: c.is_custom_price,
          })),
          payments:
            status === "completed"
              ? payments.map((p) => ({
                  payment_method_id: p.payment_method_id,
                  amount: Number(p.amount),
                  reference_number: p.reference_number || null,
                }))
              : [],
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Checkout failed");

      if (status === "held") {
        toast.success(`Sale held (${json.sale.invoice_number})`);
      } else {
        toast.success(`Sale completed: ${json.sale.invoice_number}`);
        const custName =
          customers.find((c) => c.id === customerId)?.name ?? "Walk-in Customer";
        setReceiptSale({
          invoice_number: json.sale.invoice_number,
          total_amount: json.sale.total_amount,
          items: cart,
          customerName: custName,
          sale_id: json.sale.sale_id,
        });
      }

      setCart([]);
      setCartDiscount("0");
      setNotes("");
      setSaleDate(getColomboTodayDateString());
      await loadPos();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "POS error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newCust),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed");
      setCustomers((prev) => [...prev, json.customer]);
      setCustomerId(json.customer.id);
      setCustModal(false);
      setNewCust({ name: "", phone: "", whatsapp_number: "" });
      toast.success("Customer created and selected");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  };

  const downloadReceiptPdf = () => {
    if (!receiptSale) return;
    const doc = new jsPDF({ unit: "mm", format: [80, 180] });
    doc.setFontSize(12);
    doc.text(businessName, 40, 10, { align: "center" });
    doc.setFontSize(8);
    doc.text(`Invoice: ${receiptSale.invoice_number}`, 6, 18);
    doc.text(`Customer: ${receiptSale.customerName}`, 6, 23);
    let y = 32;
    for (const item of receiptSale.items) {
      const label =
        item.item_kind === "full_bottle"
          ? `${item.product.name} (Bottle)`
          : item.item_kind === "unit_item"
            ? item.product.name
            : `${item.product.name} (${item.decant_size_ml}ml)`;
      doc.text(`${item.quantity}x ${label.slice(0, 28)}`, 6, y);
      doc.text(formatLKR(item.quantity * item.unit_price), 74, y, { align: "right" });
      y += 5;
    }
    doc.setFontSize(10);
    doc.text(`TOTAL: ${formatLKR(receiptSale.total_amount)}`, 74, y + 6, { align: "right" });
    doc.save(`${receiptSale.invoice_number}.pdf`);
  };

  const whatsappShareUrl = receiptSale
    ? `https://wa.me/?text=${encodeURIComponent(
        `Thank you for shopping with ${businessName}!\nInvoice: ${receiptSale.invoice_number}\nTotal: ${formatLKR(
          receiptSale.total_amount
        )}\nItems:\n${receiptSale.items
          .map(
            (i) =>
              `- ${i.quantity}x ${i.product.name}${
                i.decant_size_ml ? ` (${i.decant_size_ml}ml)` : ""
              }: ${formatLKR(i.quantity * i.unit_price)}`
          )
          .join("\n")}`
      )}`
    : "#";

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left: Catalog & Quick Select */}
      <div className="space-y-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-serif text-2xl font-semibold text-[#141413]">Point of Sale</h1>
            <p className="text-xs text-[#6E6A63]">
              Scan barcode or tap a fragrance to sell Full Bottles, Decants, or Custom ML.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => setHeldModal(true)}>
            <PauseCircle className="h-4 w-4" /> Held Sales ({heldSales.length})
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8A847B]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleBarcodeEnter}
              placeholder="Scan barcode or search name, brand, SKU..."
              className="pl-9"
            />
          </div>
          <Select
            className="w-44"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </div>

        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {filteredProducts.map((p) => {
              const bal = p.inventory_balances;
              const sealed = Number(bal?.sealed_bottles ?? 0);
              const openMl = Number(bal?.open_bottle_ml ?? 0);
              const decantCount = (p.decant_products ?? []).reduce(
                (s, d) => s + Number(d.available_qty ?? 0),
                0
              );
              const isUnit = p.product_type === "accessory" || p.product_type === "unit_based";
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => openProductSelector(p)}
                  className="luxury-card-hover group flex flex-col justify-between rounded-2xl border border-[#E7E4DC] bg-white p-3.5 text-left active:scale-[0.99] cursor-pointer"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[11px] font-medium uppercase tracking-wider text-[#8F6D2B]">
                        {p.brands?.name ?? p.sku}
                      </span>
                      {p.is_decantable && <Droplets className="h-3.5 w-3.5 text-[#B89246]" />}
                    </div>
                    <div className="mt-1 font-medium text-sm text-[#141413] line-clamp-2">
                      {p.name}
                    </div>
                  </div>

                  <div className="mt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold tabular-nums text-[#141413]">
                        {formatLKR(p.selling_price)}
                      </span>
                      {p.price_per_ml > 0 && (
                        <span className="text-[#6E6A63] tabular-nums">
                          {formatLKR(p.price_per_ml)}/ml
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1 text-[11px] text-[#6E6A63]">
                      {isUnit ? (
                        <Badge>{Number(bal?.unit_qty ?? 0)} in stock</Badge>
                      ) : (
                        <>
                          <Badge>{sealed} btl</Badge>
                          {openMl > 0 && <Badge tone="gold">{formatML(openMl)} open</Badge>}
                          {decantCount > 0 && <Badge tone="success">{decantCount} decants</Badge>}
                        </>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Cart & Split Checkout */}
      <Card className="lg:col-span-5 flex flex-col">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-[#B89246]" />
            Current Order ({cart.length})
          </CardTitle>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="text-xs text-red-600 hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </CardHeader>

        <CardContent className="flex-1 space-y-4">
          {/* Customer Picker */}
          <div className="flex gap-2">
            <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Walk-in Customer (No registration)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.customer_type.toUpperCase()} · {c.phone ?? c.code})
                </option>
              ))}
            </Select>
            <Button variant="outline" size="md" onClick={() => setCustModal(true)} title="New Customer">
              <UserPlus className="h-4 w-4" />
            </Button>
          </div>

          {/* Cart Items */}
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {cart.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E7E4DC] py-10 text-center text-xs text-[#8A847B]">
                Select products from the left grid to start billing.
              </div>
            ) : (
              cart.map((c, idx) => (
                <div
                  key={c.key}
                  className="animate-scale-in flex items-center justify-between gap-2 rounded-xl border border-[#EFECE5] bg-[#FAF9F6] p-2.5 text-xs transition-colors hover:border-[#EAD9B5]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-[#141413]">{c.product.name}</div>
                    <div className="text-[#6E6A63]">
                      {c.item_kind.replaceAll("_", " ")}
                      {c.decant_size_ml ? ` · ${c.decant_size_ml}ml` : ""} @ {formatLKR(c.unit_price)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      min={1}
                      className="h-7 w-14 px-2 text-center text-xs"
                      value={c.quantity}
                      onChange={(e) => {
                        const qty = Math.max(1, Number(e.target.value));
                        setCart((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, quantity: qty } : row))
                        );
                      }}
                    />
                    <span className="w-20 text-right font-semibold tabular-nums">
                      {formatLKR(c.quantity * c.unit_price - c.discount_amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-red-600 hover:bg-white rounded cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Totals */}
          <div className="space-y-2 border-y border-[#F1EFE9] py-3 text-xs">
            <div className="flex justify-between">
              <span className="text-[#6E6A63]">Subtotal</span>
              <span className="tabular-nums font-medium">{formatLKR(subtotal)}</span>
            </div>
            {canDiscount && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#6E6A63]">Order Discount (LKR)</span>
                <Input
                  type="number"
                  min={0}
                  className="h-7 w-28 text-right text-xs"
                  value={cartDiscount}
                  onChange={(e) => setCartDiscount(e.target.value)}
                />
              </div>
            )}
            {taxAmount > 0 && (
              <div className="flex justify-between">
                <span className="text-[#6E6A63]">
                  {settings?.tax_name ?? "Tax"} ({settings?.tax_rate}%)
                </span>
                <span className="tabular-nums">{formatLKR(taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-semibold text-[#141413]">
              <span>Grand Total</span>
              <span className="tabular-nums">{formatLKR(grandTotal)}</span>
            </div>
          </div>

          {/* Split Payments */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-[#6E6A63]">
                Payments (Split Supported)
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  const firstId = methods[0]?.id ?? "";
                  setPayments((prev) => [
                    ...prev,
                    {
                      key: `pm-${Date.now()}`,
                      payment_method_id: firstId,
                      amount: Math.max(0, grandTotal - paymentSum),
                      reference_number: "",
                    },
                  ]);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Split Payment
              </Button>
            </div>

            {payments.map((p, idx) => (
              <div key={p.key} className="grid grid-cols-12 items-center gap-1.5">
                <Select
                  className="col-span-5 h-8 text-xs"
                  value={p.payment_method_id}
                  onChange={(e) =>
                    setPayments((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, payment_method_id: e.target.value } : row
                      )
                    )
                  }
                >
                  {methods.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </Select>
                <Input
                  type="number"
                  step="0.01"
                  className="col-span-4 h-8 text-right text-xs"
                  value={p.amount}
                  onChange={(e) =>
                    setPayments((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, amount: Number(e.target.value) } : row
                      )
                    )
                  }
                />
                <Input
                  placeholder="Ref #"
                  className="col-span-2 h-8 text-xs"
                  value={p.reference_number}
                  onChange={(e) =>
                    setPayments((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, reference_number: e.target.value } : row
                      )
                    )
                  }
                />
                <button
                  type="button"
                  disabled={payments.length === 1}
                  onClick={() => setPayments((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 text-red-600 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-medium text-[#5C5852]">
                Sale Date
                {saleDate !== getColomboTodayDateString() && (
                  <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    Historical
                  </span>
                )}
              </label>
              {saleDate !== getColomboTodayDateString() && (
                <button
                  type="button"
                  onClick={() => setSaleDate(getColomboTodayDateString())}
                  className="text-[11px] font-medium text-[#9F7C37] hover:underline cursor-pointer"
                >
                  Reset to Today
                </button>
              )}
            </div>
            <Input
              type="date"
              className="h-8 text-xs"
              value={saleDate}
              onChange={(e) => setSaleDate(e.target.value || getColomboTodayDateString())}
            />
          </div>

          <Input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Sale note / gift message..."
          />

          <div className="grid grid-cols-2 gap-2 pt-1">
            <Button
              variant="outline"
              disabled={submitting || cart.length === 0}
              onClick={() => handleCheckout("held")}
            >
              <PauseCircle className="h-4 w-4" /> Hold Sale
            </Button>
            <Button
              variant="gold"
              disabled={submitting || cart.length === 0}
              onClick={() => handleCheckout("completed")}
            >
              {submitting ? "Processing..." : `Complete Sale · ${formatLKR(grandTotal)}`}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Product Option Modal (Full Bottle / Prepared Decant / On-Demand / Custom ML) */}
      <Modal
        open={selectorProduct !== null}
        onClose={() => setSelectorProduct(null)}
        title={selectorProduct?.name ?? "Select Option"}
        subtitle="Choose whether to sell a full sealed bottle, pre-prepared decant, on-demand decant, or custom ML."
      >
        {selectorProduct && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={selKind === "pre_prepared_decant" ? "gold" : "outline"}
                onClick={() => {
                  setSelKind("pre_prepared_decant");
                  const first = selectorProduct.decant_products?.find((d) => d.available_qty > 0);
                  const sz = first?.decant_size_ml ?? 10;
                  setSelSizeMl(String(sz));
                  setSelPrice(
                    String(first?.selling_price ?? Number(selectorProduct.price_per_ml || 150) * sz)
                  );
                }}
              >
                <Droplets className="h-3.5 w-3.5" /> Prepared Decant
              </Button>
              <Button
                type="button"
                variant={selKind === "on_demand_decant" ? "gold" : "outline"}
                onClick={() => {
                  setSelKind("on_demand_decant");
                  const sz = Number(selSizeMl || 10);
                  setSelPrice(String(Number(selectorProduct.price_per_ml || 150) * sz));
                }}
              >
                On-Demand Decant
              </Button>
              <Button
                type="button"
                variant={selKind === "custom_ml" ? "gold" : "outline"}
                onClick={() => {
                  setSelKind("custom_ml");
                  setSelSizeMl("17");
                  setSelPrice(String(Number(selectorProduct.price_per_ml || 150) * 17));
                }}
              >
                Custom ML
              </Button>
              <Button
                type="button"
                variant={selKind === "full_bottle" ? "gold" : "outline"}
                onClick={() => {
                  setSelKind("full_bottle");
                  setSelPrice(String(selectorProduct.selling_price));
                }}
              >
                <Package className="h-3.5 w-3.5" /> Full Bottle ({selectorProduct.bottle_size_ml}ml)
              </Button>
            </div>

            {selKind === "pre_prepared_decant" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">
                  Available Prepared Sizes
                </label>
                <Select
                  value={selSizeMl}
                  onChange={(e) => {
                    setSelSizeMl(e.target.value);
                    const found = selectorProduct.decant_products?.find(
                      (d) => d.decant_size_ml === Number(e.target.value)
                    );
                    if (found) setSelPrice(String(found.selling_price));
                  }}
                >
                  {(selectorProduct.decant_products ?? []).map((d) => (
                    <option key={d.id} value={d.decant_size_ml}>
                      {d.decant_size_ml}ml — {d.available_qty} ready ({formatLKR(d.selling_price)})
                    </option>
                  ))}
                </Select>
              </div>
            )}

            {selKind === "on_demand_decant" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">Decant Size</label>
                <Select
                  value={selSizeMl}
                  onChange={(e) => {
                    setSelSizeMl(e.target.value);
                    setSelPrice(
                      String(Number(selectorProduct.price_per_ml || 150) * Number(e.target.value))
                    );
                  }}
                >
                  {decantSizes.map((s) => (
                    <option key={s.size_ml} value={s.size_ml}>{s.label}</option>
                  ))}
                </Select>
              </div>
            )}

            {selKind === "custom_ml" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">
                  Custom Volume (ML) — Min {settings?.min_decant_size_ml ?? 2}ml
                </label>
                <Input
                  type="number"
                  step="0.5"
                  min={settings?.min_decant_size_ml ?? 2}
                  value={selSizeMl}
                  onChange={(e) => {
                    setSelSizeMl(e.target.value);
                    if (!selCustomPrice) {
                      setSelPrice(
                        String(Number(selectorProduct.price_per_ml || 150) * Number(e.target.value))
                      );
                    }
                  }}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">Quantity</label>
                <Input
                  type="number"
                  min={1}
                  value={selQty}
                  onChange={(e) => setSelQty(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">
                  Unit Price (LKR)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  disabled={!canCustomPrice}
                  value={selPrice}
                  onChange={(e) => {
                    setSelPrice(e.target.value);
                    setSelCustomPrice(true);
                  }}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSelectorProduct(null)}>Cancel</Button>
              <Button
                variant="primary"
                onClick={() => {
                  addCartLine(
                    selectorProduct,
                    selKind,
                    selKind === "full_bottle" ? undefined : Number(selSizeMl),
                    Math.max(1, Number(selQty)),
                    Number(selPrice),
                    selCustomPrice
                  );
                  setSelectorProduct(null);
                }}
              >
                Add to Cart
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Quick Customer Modal */}
      <Modal open={custModal} onClose={() => setCustModal(false)} title="Quick Add Customer">
        <form onSubmit={handleQuickCustomer} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Customer Name *</label>
            <Input
              required
              value={newCust.name}
              onChange={(e) => setNewCust({ ...newCust, name: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Phone</label>
            <Input
              value={newCust.phone}
              onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">WhatsApp</label>
            <Input
              value={newCust.whatsapp_number}
              onChange={(e) => setNewCust({ ...newCust, whatsapp_number: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCustModal(false)}>Cancel</Button>
            <Button type="submit">Save Customer</Button>
          </div>
        </form>
      </Modal>

      {/* Held Sales Modal */}
      <Modal open={heldModal} onClose={() => setHeldModal(false)} title="Held Sales">
        {heldSales.length === 0 ? (
          <p className="text-xs text-[#8A847B]">No held sales right now.</p>
        ) : (
          <div className="space-y-2">
            {heldSales.map((hs) => (
              <div key={String(hs.id)} className="flex items-center justify-between rounded-lg border border-[#E7E4DC] p-3 text-xs">
                <div>
                  <div className="font-medium">{String(hs.invoice_number)}</div>
                  <div className="text-[#6E6A63]">{formatLKR(Number(hs.total_amount))}</div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const loadedItems: CartItem[] = [];
                    for (const si of (hs.sale_items as Array<Record<string, unknown>> | undefined) ?? []) {
                      const prod = products.find((p) => p.id === String(si.product_id));
                      if (prod) {
                        loadedItems.push({
                          key: `resume-${si.id}`,
                          product: prod,
                          item_kind: si.item_kind as SaleItemKind,
                          decant_size_ml: si.decant_size_ml ? Number(si.decant_size_ml) : undefined,
                          quantity: Number(si.quantity),
                          unit_price: Number(si.unit_price),
                          discount_amount: Number(si.discount_amount ?? 0),
                          is_custom_price: Boolean(si.is_custom_price),
                        });
                      }
                    }
                    setCart(loadedItems);
                    setHeldModal(false);
                    toast.success("Held order loaded into POS");
                  }}
                >
                  <PlayCircle className="h-3.5 w-3.5" /> Resume
                </Button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Receipt Modal */}
      <Modal
        open={receiptSale !== null}
        onClose={() => setReceiptSale(null)}
        title="Sale Completed"
        subtitle={receiptSale?.invoice_number}
      >
        {receiptSale && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#E7E4DC] bg-[#FAF9F6] p-4 text-xs space-y-2">
              <div className="mx-auto h-14 w-24 overflow-hidden rounded-lg bg-[#141413]">
                <img src="/logo.jpg" alt={businessName} className="h-full w-full object-cover" />
              </div>
              <div className="text-center font-serif text-lg font-semibold">{businessName}</div>
              <div className="text-center text-[#6E6A63]">
                {receiptSale.invoice_number} · {receiptSale.customerName}
              </div>
              <div className="border-t border-[#E7E4DC] pt-2 space-y-1">
                {receiptSale.items.map((it) => (
                  <div key={it.key} className="flex justify-between">
                    <span>
                      {it.quantity}× {it.product.name}
                      {it.decant_size_ml ? ` (${it.decant_size_ml}ml)` : ""}
                    </span>
                    <span className="tabular-nums font-medium">
                      {formatLKR(it.quantity * it.unit_price)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between border-t border-[#E7E4DC] pt-2 text-sm font-semibold">
                <span>Total Paid</span>
                <span className="tabular-nums">{formatLKR(receiptSale.total_amount)}</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print
              </Button>
              <Button variant="outline" onClick={downloadReceiptPdf}>
                <Download className="h-3.5 w-3.5" /> PDF
              </Button>
              <a href={whatsappShareUrl} target="_blank" rel="noreferrer">
                <Button variant="gold" className="w-full">
                  <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                </Button>
              </a>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
