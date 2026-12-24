"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Package, ShoppingBag, Store, LogOut, ShieldCheck } from "lucide-react";
import { getDefaultWorkspacePath, isStaffRole } from "@/lib/permissions";

interface CustomerShellUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
}

export function CustomerShell({
  user,
  children,
}: {
  user: CustomerShellUser;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const staff = isStaffRole(user.role);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-zinc-900">
      <header className="sticky top-0 z-40 border-b border-stone-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              href="/account"
              className="flex items-center gap-2 text-lg font-bold tracking-tight text-zinc-900"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-white">
                <Package className="h-4 w-4" />
              </span>
              <span>CRaTe</span>
            </Link>
            <span className="hidden sm:inline-block h-4 w-px bg-stone-300" />
            <span className="hidden sm:inline-block text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Customer Workspace
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/shop"
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100 transition"
            >
              <Store className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Storefront</span>
            </Link>
            <Link
              href="/cart"
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-stone-100 transition"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Cart</span>
            </Link>
            {staff && (
              <Link
                href={getDefaultWorkspacePath(user.role)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Admin Workspace</span>
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-stone-100 hover:text-zinc-900 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
