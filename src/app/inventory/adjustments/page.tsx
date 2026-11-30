import { getPageContext, AppShell } from "@/lib/page-guard";
import AdjustmentsClient from "@/components/inventory/adjustments-client";

export default async function StockAdjustmentsPage() {
  const ctx = await getPageContext("/inventory");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <AdjustmentsClient userRole={ctx.user?.role_code ?? "cashier"} />
    </AppShell>
  );
}
