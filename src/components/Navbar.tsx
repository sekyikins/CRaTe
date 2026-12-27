"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ShoppingBag,
  Search,
  User,
  ShieldCheck,
  Menu,
  X,
} from "lucide-react";
import { getDefaultWorkspacePath, isStaffRole } from "@/lib/permissions";

interface NavUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
}

interface NavCategory {
  id: string;
  name: string;
  slug: string;
}

export function Navbar({
  initialUser,
  categories = [],
}: {
  initialUser: NavUser | null;
  categories?: NavCategory[];
}) {
  const router = useRouter();
  const [user, setUser] = useState<NavUser | null>(initialUser);
  const [cartCount, setCartCount] = useState<number>(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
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
      setSearchOpen(false);
      setMobileOpen(false);
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const openCartDrawer = () => {
    window.dispatchEvent(new Event("crate-open-cart"));
  };

  const isAdmin = user ? isStaffRole(user.role) : false;

  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Left: Mobile menu + Brand + Editorial Links */}
          <div className="flex items-center gap-6 lg:gap-10">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 -ml-1.5 text-ink"
            >
              <Menu className="h-5 w-5" strokeWidth={1.5} />
            </button>

            <Link
              href="/"
              className="font-display text-xl font-bold tracking-tight text-ink"
            >
              CRaTe
            </Link>

            <nav className="hidden lg:flex items-center gap-7 text-xs font-medium uppercase tracking-widest text-[#6B6B66]">
              <Link href="/shop" className="hover:text-ink transition">
                Shop All
              </Link>
              <Link
                href="/shop?availability=in-stock"
                className="hover:text-ink transition"
              >
                In Stock
              </Link>
              <Link href="/import" className="hover:text-ink transition">
                Pre-Order Drop
              </Link>
              <Link
                href="/request-import"
                className="hover:text-ink transition"
              >
                Custom Sourcing
              </Link>
              <Link href="/track" className="hover:text-ink transition">
                Track Order
              </Link>
            </nav>
          </div>

          {/* Right: Search, Account/Workspace, Bag Drawer trigger */}
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search"
              className="p-1.5 text-ink hover:opacity-70 transition"
            >
              <Search className="h-4.5 w-4.5" strokeWidth={1.5} />
            </button>

            {isAdmin && user && (
              <Link
                href={getDefaultWorkspacePath(user.role)}
                className="hidden sm:inline-flex items-center gap-1 border border-preorder/40 bg-amber-50 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-preorder hover:bg-amber-100 transition"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Portal
              </Link>
            )}

            <Link
              href={user ? "/account" : "/login"}
              aria-label={user ? "Customer Account" : "Sign In"}
              className="p-1.5 text-ink hover:opacity-70 transition inline-flex items-center gap-1.5"
            >
              <User className="h-4.5 w-4.5" strokeWidth={1.5} />
              <span className="hidden md:inline text-xs font-medium uppercase tracking-wider">
                {user ? user.fullName.split(" ")[0] : "Sign In"}
              </span>
            </Link>

            <button
              type="button"
              onClick={openCartDrawer}
              aria-label="Open shopping bag"
              className="relative inline-flex items-center gap-1.5 p-1.5 text-ink hover:opacity-70 transition"
            >
              <ShoppingBag className="h-4.5 w-4.5" strokeWidth={1.5} />
              <span className="tabular-nums text-xs font-semibold">
                {cartCount}
              </span>
            </button>
          </div>
        </div>

        {/* Expandable minimal search bar */}
        {searchOpen && (
          <form
            onSubmit={handleSearch}
            className="border-t border-hairline py-3 flex items-center gap-3"
          >
            <Search className="h-4 w-4 text-[#6B6B66]" />
            <input
              autoFocus
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products, categories, or SKUs..."
              className="flex-1 bg-transparent text-sm text-ink placeholder:text-[#6B6B66] focus:outline-none"
            />
            <button
              type="submit"
              className="bg-ink px-4 py-1.5 text-xs font-medium uppercase tracking-widest text-white"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="p-1 text-[#6B6B66] hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </form>
        )}
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Storefront navigation"
        >
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-80 max-w-[85vw] flex-col bg-white p-6">
            <div className="flex items-center justify-between border-b border-hairline pb-4">
              <span className="font-display text-lg font-bold tracking-tight">
                CRaTe
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="p-1 text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="mt-6 flex flex-col gap-4 text-sm font-medium uppercase tracking-widest text-ink">
              <Link href="/shop" onClick={() => setMobileOpen(false)}>
                Shop All
              </Link>
              <Link
                href="/shop?availability=in-stock"
                onClick={() => setMobileOpen(false)}
              >
                In Stock Now
              </Link>
              <Link href="/import" onClick={() => setMobileOpen(false)}>
                Pre-Order Drop
              </Link>
              <Link href="/request-import" onClick={() => setMobileOpen(false)}>
                Custom Sourcing
              </Link>
              <Link href="/track" onClick={() => setMobileOpen(false)}>
                Track Order
              </Link>
            </nav>

            {categories.length > 0 && (
              <div className="mt-8 border-t border-hairline pt-6">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#6B6B66]">
                  Categories
                </p>
                <div className="mt-3 flex flex-col gap-2.5 text-sm text-ink">
                  {categories.map((c) => (
                    <Link
                      key={c.id}
                      href={`/categories/${c.slug}`}
                      onClick={() => setMobileOpen(false)}
                    >
                      {c.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-auto border-t border-hairline pt-4 text-xs uppercase tracking-widest text-[#6B6B66] space-y-2">
              <Link
                href={user ? "/account" : "/login"}
                onClick={() => setMobileOpen(false)}
                className="block text-ink font-medium"
              >
                {user ? "My Account" : "Sign In / Register"}
              </Link>
              <Link href="/faq" onClick={() => setMobileOpen(false)} className="block">
                FAQ &amp; Delivery
              </Link>
            </div>
          </aside>
        </div>
      )}
    </header>
  );
}
