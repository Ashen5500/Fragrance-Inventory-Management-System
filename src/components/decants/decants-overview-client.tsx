"use client";

import * as React from "react";
import Link from "next/link";
import { Droplets, Boxes, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Modal, Skeleton } from "@/components/ui/primitives";
import { formatColomboDateTime, formatLKR, formatML } from "@/lib/format";

export default function DecantsOverviewClient() {
  const [data, setData] = React.useState<{
    preparedDecants: Array<Record<string, unknown>>;
    sizeConfigs: Array<Record<string, unknown>>;
    productionRuns: Array<Record<string, unknown>>;
  }>({ preparedDecants: [], sizeConfigs: [], productionRuns: [] });
  const [loading, setLoading] = React.useState(true);
  const [sizeModal, setSizeModal] = React.useState(false);
  const [newSize, setNewSize] = React.useState("");
  const [newLabel, setNewLabel] = React.useState("");

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/decants");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to load decants");
      setData(json);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Load error");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleAddSize = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/decants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          size_ml: Number(newSize),
          label: newLabel || `${newSize}ml Custom`,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to add size");
      toast.success("Decant size added");
      setSizeModal(false);
      setNewSize("");
      setNewLabel("");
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
            Decant Management
          </h1>
          <p className="text-xs text-[#6E6A63]">
            Transfer original bottle liquid into measured decants with automatic packaging BOM & cost tracking.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setSizeModal(true)}>
            <Plus className="h-3.5 w-3.5" /> Add Decant Size
          </Button>
          <Link href="/decants/inventory">
            <Button variant="outline" size="sm">
              <Boxes className="h-3.5 w-3.5" /> Decant & Packaging Stock
            </Button>
          </Link>
          <Link href="/decants/production">
            <Button variant="gold" size="sm">
              <Droplets className="h-3.5 w-3.5" /> Prepare Decants
            </Button>
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Configured Decant Sizes</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {loading ? (
            <Skeleton className="h-8 w-full" />
          ) : (
            data.sizeConfigs.map((s) => (
              <Badge key={String(s.id)} tone={s.is_standard ? "gold" : "neutral"}>
                {String(s.size_ml)}ml · {String(s.label)}
              </Badge>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent Decant Production Runs</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-48 w-full" />
          ) : data.productionRuns.length === 0 ? (
            <p className="text-sm text-[#8A847B]">No decant production runs recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E7E4DC] text-xs uppercase text-[#6E6A63]">
                  <tr>
                    <th className="py-2 pr-4">Run #</th>
                    <th className="py-2 pr-4">Perfume</th>
                    <th className="py-2 pr-4">ML Transferred</th>
                    <th className="py-2 pr-4">Liquid Cost</th>
                    <th className="py-2 pr-4">Packaging Cost</th>
                    <th className="py-2">Total Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFE9]">
                  {data.productionRuns.map((run) => {
                    const prod = Array.isArray(run.products) ? run.products[0] : run.products;
                    return (
                      <tr key={String(run.id)}>
                        <td className="py-3 pr-4">
                          <div className="font-medium">{String(run.production_number)}</div>
                          <div className="text-xs text-[#6E6A63]">
                            {formatColomboDateTime(String(run.created_at))}
                          </div>
                        </td>
                        <td className="py-3 pr-4">{String((prod as { name?: string } | null)?.name ?? "—")}</td>
                        <td className="py-3 pr-4 tabular-nums">{formatML(Number(run.total_ml_used))}</td>
                        <td className="py-3 pr-4 tabular-nums">{formatLKR(Number(run.total_liquid_cost))}</td>
                        <td className="py-3 pr-4 tabular-nums">{formatLKR(Number(run.total_packaging_cost))}</td>
                        <td className="py-3 font-medium tabular-nums">{formatLKR(Number(run.total_cost))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={sizeModal} onClose={() => setSizeModal(false)} title="Configure Decant Size">
        <form onSubmit={handleAddSize} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Size (ML)</label>
            <Input
              type="number"
              step="0.5"
              required
              value={newSize}
              onChange={(e) => setNewSize(e.target.value)}
              placeholder="e.g. 12"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#5C5852]">Label</label>
            <Input
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="e.g. 12ml Atomizer"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSizeModal(false)}>Cancel</Button>
            <Button type="submit">Save Size</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
