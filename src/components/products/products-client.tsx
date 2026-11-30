"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, Tags, Package } from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Modal,
  Select,
  Skeleton,
} from "@/components/ui/primitives";
import { DataTable, type ColumnDef } from "@/components/ui/data-table";
import { formatLKR, formatML } from "@/lib/format";
import { hasPermission } from "@/lib/domain/rbac";
import type { Brand, Category, ProductWithStock, UserRoleCode } from "@/types/database";

export default function ProductsClient({ userRole }: { userRole: UserRoleCode }) {
  const [products, setProducts] = React.useState<ProductWithStock[]>([]);
  const [brands, setBrands] = React.useState<Brand[]>([]);
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [brandFilter, setBrandFilter] = React.useState("all");
  const [catalogModal, setCatalogModal] = React.useState<"brand" | "category" | null>(null);
  const [newCatalogName, setNewCatalogName] = React.useState("");
  const [savingCatalog, setSavingCatalog] = React.useState(false);

  const canManage = hasPermission(userRole, "products.manage");

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/products");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load products");
      setProducts(json.products ?? []);
      setBrands(json.brands ?? []);
      setCategories(json.categories ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Load error");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = React.useMemo(() => {
    return products.filter((p) => {
      if (categoryFilter !== "all" && p.category_id !== categoryFilter) return false;
      if (brandFilter !== "all" && p.brand_id !== brandFilter) return false;
      return true;
    });
  }, [products, categoryFilter, brandFilter]);

  const handleCreateCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catalogModal || !newCatalogName.trim()) return;
    setSavingCatalog(true);
    try {
      const res = await fetch("/api/catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: catalogModal, name: newCatalogName.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to save");
      toast.success(`${catalogModal === "brand" ? "Brand" : "Category"} added`);
      setNewCatalogName("");
      setCatalogModal(null);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error saving");
    } finally {
      setSavingCatalog(false);
    }
  };

  const columns: ColumnDef<ProductWithStock>[] = [
    {
      key: "name",
      header: "Product",
      sortValue: (p) => p.name,
      render: (p) => (
        <Link href={`/products/${p.id}`} className="group block">
          <div className="font-medium text-[#141413] group-hover:text-[#B89246]">
            {p.name}
          </div>
          <div className="text-xs text-[#6E6A63]">
            {p.sku} · {p.brand_name ?? "No Brand"}
            {p.fragrance_variant ? ` · ${p.fragrance_variant}` : ""}
          </div>
        </Link>
      ),
    },
    {
      key: "category",
      header: "Category",
      sortValue: (p) => p.category_name ?? "",
      render: (p) => (
        <div className="space-y-0.5">
          <div className="text-xs font-medium">{p.category_name ?? "—"}</div>
          <div className="text-[11px] capitalize text-[#8A847B]">
            {p.product_type.replace("_", " ")}
          </div>
        </div>
      ),
    },
    {
      key: "stock",
      header: "Bottles & ML",
      sortValue: (p) =>
        (p.balance?.sealed_bottles ?? 0) * p.bottle_size_ml +
        (p.balance?.open_bottle_ml ?? 0),
      render: (p) => {
        if (p.product_type === "accessory" || p.product_type === "unit_based") {
          return (
            <span className="tabular-nums font-medium">
              {p.balance?.unit_qty ?? 0} {p.unit_of_measure}
            </span>
          );
        }
        const sealed = p.balance?.sealed_bottles ?? 0;
        const open = p.balance?.open_bottles ?? 0;
        const totalMl = sealed * p.bottle_size_ml + (p.balance?.open_bottle_ml ?? 0);
        const low = sealed <= p.reorder_level;
        return (
          <div className="tabular-nums">
            <div className="flex items-center gap-1.5">
              <span className="font-medium">{sealed} sealed</span>
              {open > 0 && <span className="text-xs text-[#8F6D2B]">+ {open} open</span>}
              {low && <Badge tone="warning">Low</Badge>}
            </div>
            <div className="text-xs text-[#6E6A63]">{formatML(totalMl)} bottle liquid</div>
          </div>
        );
      },
    },
    {
      key: "decants",
      header: "Prepared Decants",
      render: (p) => {
        const active = (p.decants ?? []).filter((d) => d.available_qty > 0);
        if (active.length === 0) return <span className="text-xs text-[#8A847B]">—</span>;
        return (
          <div className="flex flex-wrap gap-1">
            {active.map((d) => (
              <Badge key={d.id} tone="gold">
                {d.decant_size_ml}ml × {d.available_qty}
              </Badge>
            ))}
          </div>
        );
      },
    },
    {
      key: "price",
      header: "Selling Price",
      sortValue: (p) => p.selling_price,
      render: (p) => (
        <div className="tabular-nums">
          <div className="font-medium">{formatLKR(p.selling_price)}</div>
          {p.price_per_ml > 0 && (
            <div className="text-xs text-[#6E6A63]">{formatLKR(p.price_per_ml)} / ml</div>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (p) => (
        <Badge tone={p.status === "active" ? "success" : "neutral"}>{p.status}</Badge>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-[#141413]">
            Products & Fragrance Catalog
          </h1>
          <p className="text-xs text-[#6E6A63]">
            Manage original perfume bottles, variants, accessories, and ML pricing rules.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setCatalogModal("brand")}>
              <Tags className="h-3.5 w-3.5" /> Add Brand
            </Button>
            <Button variant="outline" size="sm" onClick={() => setCatalogModal("category")}>
              <Package className="h-3.5 w-3.5" /> Add Category
            </Button>
            <Link href="/products/create">
              <Button variant="primary" size="sm">
                <Plus className="h-3.5 w-3.5" /> New Product
              </Button>
            </Link>
          </div>
        )}
      </div>

      <Card>
        <CardContent className="p-5">
          {loading ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-48 w-full" />
            </div>
          ) : (
            <DataTable
              data={filtered}
              columns={columns}
              searchPlaceholder="Search name, SKU, barcode, variant..."
              searchFilter={(p, q) =>
                p.name.toLowerCase().includes(q) ||
                p.sku.toLowerCase().includes(q) ||
                (p.barcode ?? "").toLowerCase().includes(q) ||
                (p.fragrance_variant ?? "").toLowerCase().includes(q)
              }
              toolbarExtras={
                <>
                  <Select
                    className="w-40"
                    value={brandFilter}
                    onChange={(e) => setBrandFilter(e.target.value)}
                  >
                    <option value="all">All Brands</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </Select>
                  <Select
                    className="w-44"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                  >
                    <option value="all">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </>
              }
            />
          )}
        </CardContent>
      </Card>

      <Modal
        open={catalogModal !== null}
        onClose={() => setCatalogModal(null)}
        title={catalogModal === "brand" ? "Add New Brand" : "Add New Category"}
      >
        <form onSubmit={handleCreateCatalog} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#5C5852]">Name</label>
            <Input
              required
              value={newCatalogName}
              onChange={(e) => setNewCatalogName(e.target.value)}
              placeholder={catalogModal === "brand" ? "e.g. Jean Paul Gaultier" : "e.g. Niche Extrait"}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCatalogModal(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingCatalog}>
              {savingCatalog ? "Saving..." : "Save"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
