"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Lock, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { Button, Card, CardContent, Input } from "@/components/ui/primitives";

export default function LoginClient({
  supabaseConfigured,
  authIssue,
}: {
  supabaseConfigured: boolean;
  authIssue?: string | null;
}) {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabaseConfigured) {
      toast.error("Configure Supabase environment variables first.");
      return;
    }
    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Signed in successfully");
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="mx-auto mb-3 h-24 w-40 overflow-hidden rounded-xl border border-[#EAD9B5] bg-[#141413] shadow-sm">
            <img
              src="/logo.jpg"
              alt="Fragrance Asia"
              className="h-full w-full object-cover"
            />
          </div>
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#141413]">
            Fragrance Asia
          </h1>
          <p className="mt-1 text-xs uppercase tracking-[0.18em] text-[#8A847B]">
            Perfume Inventory, Decanting & POS
          </p>
        </div>

        {!supabaseConfigured && (
          <Card className="border-amber-300 bg-amber-50/70">
            <CardContent className="flex gap-3 p-4 text-xs text-amber-900">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />
              <div className="space-y-1">
                <p className="font-semibold">Supabase Setup Required</p>
                <p>
                  Copy <code className="rounded bg-white px-1 py-0.5">.env.example</code> to{" "}
                  <code className="rounded bg-white px-1 py-0.5">.env.local</code>, add your
                  Supabase project keys, and run the SQL migrations in{" "}
                  <code className="rounded bg-white px-1 py-0.5">supabase/migrations/</code>.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {authIssue && (
          <Card className="border-red-300 bg-red-50/80">
            <CardContent className="flex gap-3 p-4 text-xs text-red-900">
              <AlertTriangle className="h-5 w-5 shrink-0 text-red-700" />
              <div className="space-y-1">
                <p className="font-semibold">Staff Profile / Database Permission Issue</p>
                <p>{authIssue}</p>
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent className="p-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5C5852]">
                  Staff Email
                </label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@fragranceasia.lk"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#5C5852]">
                  Password
                </label>
                <Input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full"
                disabled={loading || !supabaseConfigured}
              >
                <Lock className="h-4 w-4" />
                {loading ? "Signing in..." : "Sign In to Workspace"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
