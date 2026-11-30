import { getPageContext, AppShell } from "@/lib/page-guard";
import ProductDetailClient from "@/components/products/product-detail-client";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await getPageContext("/products");
  const { id } = await params;
  return (
    <AppShell user={ctx.user} businessName={ctx.businessName}>
      <ProductDetailClient productId={id} />
    </AppShell>
  );
}
