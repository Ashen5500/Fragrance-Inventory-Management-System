import { getPageContext, AppShell } from "@/lib/page-guard";
import ExpensesClient from "@/components/expenses/expenses-client";

export default async function ExpensesPage() {
  const ctx = await getPageContext("/expenses");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <ExpensesClient />
    </AppShell>
  );
}
