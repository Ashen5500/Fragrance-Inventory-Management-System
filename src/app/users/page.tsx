import { getPageContext, AppShell } from "@/lib/page-guard";
import UsersClient from "@/components/users/users-client";

export default async function UsersPage() {
  const ctx = await getPageContext("/users");
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <UsersClient />
    </AppShell>
  );
}
