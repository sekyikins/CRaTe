"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBag, Store, LogOut, ShieldCheck } from "lucide-react";
import { getDefaultWorkspacePath, isStaffRole } from "@/lib/permissions";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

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
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Link
              href="/account"
              className="font-display text-xl font-bold tracking-tight text-foreground shrink-0"
            >
              CRaTe
            </Link>
            <span className="hidden sm:inline-block h-4 w-px bg-border" />
            <span className="hidden sm:inline-block text-[11px] font-semibold uppercase tracking-widest text-muted-foreground truncate">
              Account
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/shop"
              className={cn(buttonVariants({ variant: "subtle", size: "sm" }))}
            >
              <Store className="size-3.5" />
              <span className="hidden sm:inline">Storefront</span>
            </Link>
            <Link
              href="/cart"
              className={cn(buttonVariants({ variant: "subtle", size: "sm" }))}
            >
              <ShoppingBag className="size-3.5" />
              <span className="hidden sm:inline">Bag</span>
            </Link>
            {staff && (
              <Link
                href={getDefaultWorkspacePath(user.role)}
                className={cn(
                  buttonVariants({ variant: "subtle", size: "sm" }),
                  "border-preorder/40 text-preorder"
                )}
              >
                <ShieldCheck className="size-3.5" />
                <span className="hidden sm:inline">Portal</span>
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
              aria-label="Sign out"
            >
              <LogOut className="size-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
