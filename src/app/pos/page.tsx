import { getPageContext, AppShell } from "@/lib/page-guard";
import PosClient from "@/components/pos/pos-client";

export default async function PosPage() {
  const ctx = await getPageContext("/pos");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <PosClient
        userRole={ctx.user?.role_code ?? "cashier"}
        businessName={ctx.businessName}
      />
    </AppShell>
  );
}
