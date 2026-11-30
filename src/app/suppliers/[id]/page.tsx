import { getPageContext, AppShell } from "@/lib/page-guard";
import SupplierDetailClient from "@/components/suppliers/supplier-detail-client";

export default async function SupplierDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await getPageContext("/suppliers");
  const { id } = await params;
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <SupplierDetailClient supplierId={id} />
    </AppShell>
  );
}
