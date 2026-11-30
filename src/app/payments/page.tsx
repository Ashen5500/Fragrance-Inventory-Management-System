import { getPageContext, AppShell } from "@/lib/page-guard";
import PaymentsClient from "@/components/payments/payments-client";
import { getAllGatewayStatuses } from "@/lib/payments/gateway";

export default async function PaymentsPage() {
  const ctx = await getPageContext("/payments");
  const gateways = getAllGatewayStatuses();
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <PaymentsClient gateways={gateways} />
    </AppShell>
  );
}
