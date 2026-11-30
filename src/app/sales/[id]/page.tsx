import { getPageContext, AppShell } from "@/lib/page-guard";
import SaleDetailClient from "@/components/sales/sale-detail-client";

export default async function SaleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await getPageContext("/sales");
  const { id } = await params;
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <SaleDetailClient saleId={id} userRole={ctx.user?.role_code ?? "cashier"} />
    </AppShell>
  );
}
