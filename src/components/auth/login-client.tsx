"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Lock, AlertTriangle, Eye, EyeOff, Droplets, ShieldCheck, ShoppingBag } from "lucide-react";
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
  const [showPassword, setShowPassword] = React.useState(false);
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
    <div className="grid min-h-screen bg-[#FAF9F6] lg:grid-cols-12">
      {/* Left Luxury Editorial Brand Panel */}
      <div className="relative hidden overflow-hidden bg-[#111110] p-12 text-white lg:col-span-6 lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full opacity-25 blur-3xl"
          style={{ background: "radial-gradient(circle, #C5A059 0%, transparent 70%)" }}
        />
        <div
          className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 rounded-full opacity-20 blur-3xl"
          style={{ background: "radial-gradient(circle, #B89246 0%, transparent 70%)" }}
        />

        <div className="animate-fade-in-up relative z-10 flex items-center gap-3">
          <span className="h-px w-8 bg-[#C5A059]" />
          <span className="text-[11px] font-medium uppercase tracking-[0.26em] text-[#D7B97A]">
            Sri Lanka · Fragrance Retail ERP
          </span>
        </div>

        <div className="relative z-10 my-auto flex flex-col items-center text-center">
          <div className="animate-float-subtle mb-7 w-72 overflow-hidden rounded-2xl border border-[#C5A059]/30 bg-black shadow-[0_24px_60px_-15px_rgba(197,160,89,0.28)]">
            <img
              src="/logo.jpg"
              alt="Fragrance Asia"
              className="h-auto w-full object-cover"
            />
          </div>
          <h2 className="animate-fade-in-up font-serif text-3xl font-semibold tracking-tight text-[#FAF6EE]">
            Precision Volume &amp; Boutique Operations
          </h2>
          <p className="animate-fade-in-up mt-3 max-w-md text-sm leading-relaxed text-[#A8A296]">
            Unified ML-level inventory tracking, atomic bottle-to-decant transfers,
            multi-payment POS, and real-time profitability in LKR.
          </p>
        </div>

        <div className="animate-fade-in-up relative z-10 grid grid-cols-3 gap-3 border-t border-white/10 pt-6 text-xs text-[#C7C0B3]">
          <div className="flex items-center gap-2">
            <Droplets className="h-4 w-4 text-[#C5A059]" />
            <span>Exact ML Costing</span>
          </div>
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-[#C5A059]" />
            <span>Decant &amp; Custom POS</span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#C5A059]" />
            <span>Audit &amp; Role Control</span>
          </div>
        </div>
      </div>

      {/* Right Sign-In Form */}
      <div className="flex items-center justify-center p-6 sm:p-10 lg:col-span-6">
        <div className="animate-fade-in-up w-full max-w-md space-y-6">
          <div className="text-center lg:text-left">
            <div className="mx-auto mb-4 h-20 w-36 overflow-hidden rounded-xl border border-[#EAD9B5] bg-[#141413] shadow-sm lg:hidden">
              <img
                src="/logo.jpg"
                alt="Fragrance Asia"
                className="h-full w-full object-cover"
              />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9F7C37]">
              Staff Workspace
            </p>
            <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight text-[#141413]">
              Welcome back
            </h1>
            <p className="mt-1 text-sm text-[#6E6A63]">
              Sign in with your Fragrance Asia staff credentials.
            </p>
          </div>

          {!supabaseConfigured && (
            <Card className="animate-scale-in border-amber-300 bg-amber-50/70">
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
            <Card className="animate-scale-in border-red-300 bg-red-50/80">
              <CardContent className="flex gap-3 p-4 text-xs text-red-900">
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-700" />
                <div className="space-y-1">
                  <p className="font-semibold">Staff Profile / Database Permission Issue</p>
                  <p>{authIssue}</p>
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="border-[#E4DFD3] shadow-[0_12px_36px_-18px_rgba(20,20,19,0.16)]">
            <CardContent className="p-6 sm:p-7">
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
                    placeholder="admin@fragranceasia.lk"
                    className="h-10"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#5C5852]">
                    Password
                  </label>
                  <div className="relative">
                    <Input
                      type={showPassword ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="h-10 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-2.5 rounded p-1 text-[#8A847B] hover:text-[#141413] cursor-pointer"
                      tabIndex={-1}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="gold"
                  size="lg"
                  className="mt-2 w-full"
                  disabled={loading || !supabaseConfigured}
                >
                  <Lock className="h-4 w-4" />
                  {loading ? "Authenticating..." : "Sign In to Workspace"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <p className="text-center text-[11px] text-[#8A847B] lg:text-left">
            Protected by Supabase Authentication &amp; Role-Based Access Control.
          </p>
        </div>
      </div>
    </div>
  );
}
