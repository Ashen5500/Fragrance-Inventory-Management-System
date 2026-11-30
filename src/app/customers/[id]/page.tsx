import { getPageContext, AppShell } from "@/lib/page-guard";
import CustomerDetailClient from "@/components/customers/customer-detail-client";

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await getPageContext("/customers");
  const { id } = await params;
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <CustomerDetailClient customerId={id} />
    </AppShell>
  );
}
