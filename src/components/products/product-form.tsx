"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save, Upload } from "lucide-react";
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
import type { Brand, Category, ProductWithStock } from "@/types/database";

export default function ProductForm({
  mode,
  initialProduct,
}: {
  mode: "create" | "edit";
  initialProduct?: ProductWithStock;
}) {
  const router = useRouter();
  const [brands, setBrands] = React.useState<Brand[]>([]);
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [suppliers, setSuppliers] = React.useState<Array<{ id: string; name: string; code: string }>>([]);
  const [saving, setSaving] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);

  const [form, setForm] = React.useState({
    sku: initialProduct?.sku ?? "",
    barcode: initialProduct?.barcode ?? "",
    name: initialProduct?.name ?? "",
    brand_id: initialProduct?.brand_id ?? "",
    fragrance_name: initialProduct?.fragrance_name ?? "",
    fragrance_variant: initialProduct?.fragrance_variant ?? "",
    category_id: initialProduct?.category_id ?? "",
    product_type: initialProduct?.product_type ?? "decantable",
    is_decantable: initialProduct?.is_decantable ?? true,
    description: initialProduct?.description ?? "",
    image_url: initialProduct?.image_url ?? "",
    default_supplier_id: initialProduct?.default_supplier_id ?? "",
    bottle_size_ml: String(initialProduct?.bottle_size_ml ?? 100),
    unit_of_measure: initialProduct?.unit_of_measure ?? "ml",
    purchase_cost: String(initialProduct?.purchase_cost ?? 0),
    selling_price: String(initialProduct?.selling_price ?? 0),
    price_per_ml: String(initialProduct?.price_per_ml ?? 0),
    min_stock_level: String(initialProduct?.min_stock_level ?? 2),
    max_stock_level: String(initialProduct?.max_stock_level ?? 50),
    reorder_level: String(initialProduct?.reorder_level ?? 3),
    status: initialProduct?.status ?? "active",
  });

  React.useEffect(() => {
    fetch("/api/products")
      .then((r) => r.json())
      .then((d) => {
        setBrands(d.brands ?? []);
        setCategories(d.categories ?? []);
        setSuppliers(d.suppliers ?? []);
      })
      .catch(() => {});
  }, []);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/products/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Upload failed");
      setForm((f) => ({ ...f, image_url: json.url }));
      toast.success("Product image uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = mode === "create" ? "/api/products" : `/api/products/${initialProduct?.id}`;
      const method = mode === "create" ? "POST" : "PATCH";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          barcode: form.barcode.trim() || null,
          brand_id: form.brand_id || null,
          category_id: form.category_id || null,
          default_supplier_id: form.default_supplier_id || null,
          fragrance_variant: form.fragrance_variant.trim() || null,
          description: form.description.trim() || null,
          image_url: form.image_url.trim() || null,
          bottle_size_ml: Number(form.bottle_size_ml),
          purchase_cost: Number(form.purchase_cost),
          selling_price: Number(form.selling_price),
          price_per_ml: Number(form.price_per_ml),
          min_stock_level: Number(form.min_stock_level),
          max_stock_level: Number(form.max_stock_level),
          reorder_level: Number(form.reorder_level),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to save product");
      toast.success(mode === "create" ? "Product created" : "Product updated");
      router.push(`/products/${json.product.id}`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/products">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          </Link>
          <div>
            <h1 className="font-serif text-2xl font-semibold text-[#141413]">
              {mode === "create" ? "Create Product" : `Edit ${initialProduct?.name}`}
            </h1>
            <p className="text-xs text-[#6E6A63]">
              Configure fragrance variant, bottle ML volume, costing, and reorder alerts.
            </p>
          </div>
        </div>
        <Button type="submit" variant="primary" disabled={saving}>
          <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save Product"}
        </Button>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Product Identity & Fragrance Details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Product Name *</label>
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Hawas Ice 100ml EDP"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">SKU *</label>
              <Input
                required
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="RAS-HWS-ICE-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Barcode</label>
              <Input
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                placeholder="EAN / UPC barcode"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Brand</label>
              <Select
                value={form.brand_id}
                onChange={(e) => setForm({ ...form, brand_id: e.target.value })}
              >
                <option value="">Select Brand</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Fragrance Line *</label>
              <Input
                required
                value={form.fragrance_name}
                onChange={(e) => setForm({ ...form, fragrance_name: e.target.value })}
                placeholder="e.g. Hawas"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Fragrance Variant</label>
              <Input
                value={form.fragrance_variant}
                onChange={(e) => setForm({ ...form, fragrance_variant: e.target.value })}
                placeholder="e.g. Hawas Ice / Tropical / Malibu"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Category</label>
              <Select
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
              >
                <option value="">Select Category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Product Type</label>
              <Select
                value={form.product_type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    product_type: e.target.value as ProductWithStock["product_type"],
                    is_decantable:
                      e.target.value === "decantable" || e.target.value === "volume_based",
                  })
                }
              >
                <option value="decantable">Decantable Perfume</option>
                <option value="volume_based">Volume-Based Liquid</option>
                <option value="non_decantable">Non-Decantable Bottle</option>
                <option value="unit_based">Unit-Based Item</option>
                <option value="accessory">Accessory</option>
                <option value="packaging">Packaging Material</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Description</label>
              <Textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Notes, concentration, packaging details..."
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Volume, Pricing & Thresholds</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">Bottle Size (ML)</label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.bottle_size_ml}
                  onChange={(e) => setForm({ ...form, bottle_size_ml: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">Unit</label>
                <Select
                  value={form.unit_of_measure}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      unit_of_measure: e.target.value as ProductWithStock["unit_of_measure"],
                    })
                  }
                >
                  <option value="ml">ml</option>
                  <option value="bottle">bottle</option>
                  <option value="piece">piece</option>
                  <option value="set">set</option>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">Purchase Cost (LKR)</label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.purchase_cost}
                  onChange={(e) => setForm({ ...form, purchase_cost: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#5C5852]">Full Bottle Price (LKR)</label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.selling_price}
                  onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">
                Default Decant / Custom Price per ML (LKR)
              </label>
              <Input
                type="number"
                step="0.01"
                value={form.price_per_ml}
                onChange={(e) => setForm({ ...form, price_per_ml: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#5C5852]">Min</label>
                <Input
                  type="number"
                  value={form.min_stock_level}
                  onChange={(e) => setForm({ ...form, min_stock_level: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#5C5852]">Reorder</label>
                <Input
                  type="number"
                  value={form.reorder_level}
                  onChange={(e) => setForm({ ...form, reorder_level: e.target.value })}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#5C5852]">Max</label>
                <Input
                  type="number"
                  value={form.max_stock_level}
                  onChange={(e) => setForm({ ...form, max_stock_level: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Default Supplier</label>
              <Select
                value={form.default_supplier_id}
                onChange={(e) => setForm({ ...form, default_supplier_id: e.target.value })}
              >
                <option value="">None</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                ))}
              </Select>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                id="decantable"
                type="checkbox"
                checked={form.is_decantable}
                onChange={(e) => setForm({ ...form, is_decantable: e.target.checked })}
              />
              <label htmlFor="decantable" className="text-xs font-medium text-[#141413]">
                Allow decanting & custom ML sales
              </label>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5C5852]">Product Image</label>
              <div className="flex items-center gap-2">
                <Input
                  value={form.image_url}
                  onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                  placeholder="https://..."
                />
                <label className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[#E7E4DC] px-3 text-xs font-medium hover:bg-[#FAF9F6]">
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? "..." : "Upload"}
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                </label>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </form>
  );
}
