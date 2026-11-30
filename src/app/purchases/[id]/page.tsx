import { getPageContext, AppShell } from "@/lib/page-guard";
import PurchaseDetailClient from "@/components/purchases/purchase-detail-client";

export default async function PurchaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await getPageContext("/purchases");
  const { id } = await params;
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <PurchaseDetailClient purchaseId={id} />
    </AppShell>
  );
}
