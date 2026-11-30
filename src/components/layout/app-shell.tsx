"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingBag,
  Receipt,
  Package,
  Boxes,
  Droplets,
  ArrowLeftRight,
  ClipboardList,
  Truck,
  Users,
  CreditCard,
  Wallet,
  BarChart3,
  Settings,
  ShieldCheck,
  Search,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { canAccessRoute } from "@/lib/domain/rbac";
import type { StaffUser, UserRoleCode } from "@/types/database";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Point of Sale", href: "/pos", icon: ShoppingBag },
  { label: "Sales", href: "/sales", icon: Receipt },
  { label: "Products", href: "/products", icon: Package },
  { label: "Inventory", href: "/inventory", icon: Boxes },
  { label: "Decant Management", href: "/decants", icon: Droplets },
  { label: "Stock Movements", href: "/inventory/movements", icon: ArrowLeftRight },
  { label: "Purchases", href: "/purchases", icon: ClipboardList },
  { label: "Suppliers", href: "/suppliers", icon: Truck },
  { label: "Customers", href: "/customers", icon: Users },
  { label: "Payments", href: "/payments", icon: CreditCard },
  { label: "Expenses", href: "/expenses", icon: Wallet },
  { label: "Reports", href: "/reports", icon: BarChart3 },
  { label: "Settings", href: "/settings", icon: Settings },
  { label: "User Management", href: "/users", icon: ShieldCheck },
];

interface SearchHit {
  type: "product" | "sale" | "customer" | "supplier";
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export function AppShell({
  user,
  businessName = "Fragrance Asia",
  children,
}: {
  user: StaffUser | null;
  businessName?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [searchHits, setSearchHits] = React.useState<SearchHit[]>([]);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [searching, setSearching] = React.useState(false);

  const visibleNav = React.useMemo(() => {
    const role: UserRoleCode = user?.role_code ?? "admin";
    return NAV_ITEMS.filter((item) => canAccessRoute(role, item.href));
  }, [user]);

  React.useEffect(() => {
    const timer = setTimeout(async () => {
      const q = searchQuery.trim();
      if (q.length < 2) {
        setSearchHits([]);
        return;
      }
      setSearching(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          setSearchHits(data.results ?? []);
        }
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSignOut = async () => {
    try {
      const supabase = createBrowserSupabaseClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore if unconfigured
    }
    router.push("/login");
    router.refresh();
  };

  const isNavActive = (href: string) => {
    if (href === "/inventory" && pathname.startsWith("/inventory/movements")) return false;
    return pathname === href || pathname.startsWith(href + "/");
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-[#E7E4DC]">
      <div className="border-b border-[#F1EFE9] px-4 py-3.5">
        <Link href="/dashboard" className="flex items-center gap-3">
          <div className="h-11 w-16 shrink-0 overflow-hidden rounded-lg border border-[#EAD9B5] bg-[#141413]">
            <img
              src="/logo.jpg"
              alt={businessName}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <div className="truncate font-serif text-base font-semibold tracking-tight text-[#141413]">
              {businessName}
            </div>
            <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#8F6D2B]">
              Retail & Decant ERP
            </div>
          </div>
        </Link>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                active
                  ? "bg-[#FBF6EB] text-[#141413] border border-[#EAD9B5]"
                  : "text-[#5C5852] hover:bg-[#FAF9F6] hover:text-[#141413]"
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0",
                  active ? "text-[#B89246]" : "text-[#8A847B]"
                )}
              />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-[#F1EFE9] p-3">
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-lg bg-[#FAF9F6] px-3 py-2.5">
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-[#141413]">
                {user.full_name}
              </div>
              <div className="truncate text-[11px] capitalize text-[#8F6D2B]">
                {user.role_name}
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              className="rounded-md p-1.5 text-[#6E6A63] hover:bg-white hover:text-red-600 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            className="block rounded-lg bg-[#141413] px-3 py-2 text-center text-xs font-medium text-white"
          >
            Sign In
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#FAF9F6]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#E7E4DC] bg-white/95 px-4 backdrop-blur lg:px-6">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="rounded-lg p-1.5 text-[#5C5852] hover:bg-[#F4F1EA] lg:hidden"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8A847B]" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Global search: products, SKU, barcode, invoices, customers, suppliers..."
                className="h-9 w-full rounded-lg border border-[#E7E4DC] bg-[#FAF9F6] pl-9 pr-3 text-sm text-[#141413] placeholder:text-[#8A847B] focus:border-[#B89246] focus:bg-white focus:outline-none"
              />

              {searchOpen && searchQuery.trim().length >= 2 && (
                <div className="absolute left-0 right-0 top-10 z-50 max-h-80 overflow-y-auto rounded-xl border border-[#E7E4DC] bg-white shadow-lg">
                  {searching ? (
                    <div className="p-4 text-xs text-[#8A847B]">Searching...</div>
                  ) : searchHits.length === 0 ? (
                    <div className="p-4 text-xs text-[#8A847B]">
                      No matching records found.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F1EFE9]">
                      {searchHits.map((hit) => (
                        <Link
                          key={`${hit.type}-${hit.id}`}
                          href={hit.href}
                          className="flex items-center justify-between px-4 py-2.5 hover:bg-[#FAF9F6]"
                        >
                          <div>
                            <div className="text-sm font-medium text-[#141413]">
                              {hit.title}
                            </div>
                            <div className="text-xs text-[#6E6A63]">{hit.subtitle}</div>
                          </div>
                          <span className="rounded bg-[#F4F1EA] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#6E6A63]">
                            {hit.type}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="hidden items-center gap-3 sm:flex">
            <span className="rounded-full border border-[#EAD9B5] bg-[#FBF6EB] px-3 py-1 text-xs font-medium text-[#8F6D2B]">
              LKR · Asia/Colombo
            </span>
            <Link
              href="/pos"
              className="rounded-lg bg-[#141413] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2A2927]"
            >
              Open POS
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
