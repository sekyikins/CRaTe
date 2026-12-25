"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ShoppingBag,
  Search,
  User,
  ShieldCheck,
  LogOut,
  Package,
} from "lucide-react";
import { getDefaultWorkspacePath, isStaffRole } from "@/lib/permissions";

interface NavUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
}

export function Navbar({ initialUser }: { initialUser: NavUser | null }) {
  const router = useRouter();
  const [user, setUser] = useState<NavUser | null>(initialUser);
  const [cartCount, setCartCount] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    setUser(initialUser);
  }, [initialUser]);

  useEffect(() => {
    const fetchCart = () => {
      fetch("/api/cart")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.cart) setCartCount(data.cart.itemCount ?? 0);
        })
        .catch(() => {});
    };
    fetchCart();
    window.addEventListener("crate-cart-updated", fetchCart);
    return () => window.removeEventListener("crate-cart-updated", fetchCart);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/");
    router.refresh();
  };

  const isAdmin = user ? isStaffRole(user.role) : false;

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link
              href="/"
              className="flex items-center gap-2 text-xl font-bold tracking-tight text-zinc-900"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-white">
                <Package className="h-4 w-4" />
              </span>
              CRaTe
            </Link>
            <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-zinc-600">
              <Link href="/shop" className="hover:text-zinc-900 transition">
                Ready Stock
              </Link>
              <Link href="/import" className="hover:text-zinc-900 transition">
                Import Listings
              </Link>
              <Link href="/request-import" className="hover:text-zinc-900 transition">
                Request a Product
              </Link>
              <Link href="/categories" className="hover:text-zinc-900 transition">
                Categories
              </Link>
              <Link href="/faq" className="hover:text-zinc-900 transition">
                FAQ
              </Link>
            </nav>
          </div>

          <form
            onSubmit={handleSearch}
            className="hidden sm:flex flex-1 max-w-sm items-center relative"
          >
            <Search className="h-4 w-4 text-zinc-400 absolute left-3" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products, SKUs..."
              className="w-full rounded-full border border-stone-300 bg-stone-50 py-1.5 pl-9 pr-4 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:bg-white focus:outline-none"
            />
          </form>

          <div className="flex items-center gap-3">
            {isAdmin && user && (
              <Link
                href={getDefaultWorkspacePath(user.role)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Workspace
              </Link>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  href="/account"
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-zinc-700 hover:bg-stone-100 transition"
                >
                  <User className="h-4 w-4" />
                  <span className="hidden lg:inline">{user.fullName.split(" ")[0]}</span>
                </Link>
                <button
                  onClick={handleLogout}
                  title="Sign out"
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-stone-100 hover:text-zinc-900 transition"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-stone-100 transition"
              >
                <User className="h-4 w-4" />
                Sign in
              </Link>
            )}

            <Link
              href="/cart"
              className="relative inline-flex items-center gap-1.5 rounded-full bg-zinc-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 transition"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Cart</span>
              {cartCount > 0 && (
                <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-400 px-1.5 text-xs font-bold text-zinc-950">
                  {cartCount}
                </span>
              )}
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
