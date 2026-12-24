import Link from "next/link";
import { Package } from "lucide-react";

export function Footer() {
  return (
    <footer className="border-t border-stone-200 bg-white mt-16">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div>
            <div className="flex items-center gap-2 text-lg font-bold text-zinc-900">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-zinc-900 text-white">
                <Package className="h-4 w-4" />
              </span>
              CRaTe
            </div>
            <p className="mt-3 text-sm text-zinc-500">
              Engineered physical goods backed by real-time inventory reservations,
              transparent order tracking, and configurable fulfilment.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-900">
              Storefront
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-zinc-600">
              <li><Link href="/shop" className="hover:text-zinc-900">All Products</Link></li>
              <li><Link href="/categories" className="hover:text-zinc-900">Categories</Link></li>
              <li><Link href="/search" className="hover:text-zinc-900">Search Catalogue</Link></li>
              <li><Link href="/cart" className="hover:text-zinc-900">Shopping Cart</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-900">
              Support
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-zinc-600">
              <li><Link href="/about" className="hover:text-zinc-900">About CRaTe</Link></li>
              <li><Link href="/faq" className="hover:text-zinc-900">Frequently Asked Questions</Link></li>
              <li><Link href="/contact" className="hover:text-zinc-900">Contact Us</Link></li>
              <li><Link href="/account/orders" className="hover:text-zinc-900">Track Your Order</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-900">
              Legal &amp; Account
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-zinc-600">
              <li><Link href="/terms" className="hover:text-zinc-900">Terms &amp; Conditions</Link></li>
              <li><Link href="/privacy" className="hover:text-zinc-900">Privacy Policy</Link></li>
              <li><Link href="/account" className="hover:text-zinc-900">Customer Account</Link></li>
              <li><Link href="/login" className="hover:text-zinc-900">Sign In</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-stone-200 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-zinc-500 gap-2">
          <p>&copy; {new Date().getFullYear()} CRaTe Commerce. All rights reserved.</p>
          <p>Physical-Products E-Commerce Architecture · Configurable Fulfilment Ready</p>
        </div>
      </div>
    </footer>
  );
}
