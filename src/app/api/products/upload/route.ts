import { NextRequest, NextResponse } from "next/server";
import { requireStaffApi } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function POST(req: NextRequest) {
  const auth = await requireStaffApi("products.manage");
  if (!auth.ok) return auth.response;

  const formData = await req.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No image file provided" }, { status: 400 });
  }

  const db = createAdminSupabaseClient() ?? auth.supabase;
  const ext = file.name.split(".").pop() ?? "jpg";
  const path = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadError } = await db.storage
    .from("product-images")
    .upload(path, buffer, { contentType: file.type, upsert: false });

  if (uploadError) {
    return NextResponse.json(
      {
        error: `Storage upload failed: ${uploadError.message}. Ensure a public 'product-images' bucket exists in Supabase Storage.`,
      },
      { status: 400 }
    );
  }

  const { data: urlData } = db.storage.from("product-images").getPublicUrl(path);
  return NextResponse.json({ url: urlData.publicUrl });
}
