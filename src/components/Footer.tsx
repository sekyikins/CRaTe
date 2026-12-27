import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-20 border-t border-hairline bg-white">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <p className="font-display text-2xl font-bold tracking-tight text-ink">
              CRaTe
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#6B6B66]">
              Curated ready-stock essentials and consolidated global imports
              brought to Ghana with transparent pricing, real-time inventory, and
              clear order tracking.
            </p>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-widest text-ink">
              Shop
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#6B6B66]">
              <li><Link href="/shop" className="hover:text-ink">Shop All</Link></li>
              <li><Link href="/shop?availability=in-stock" className="hover:text-ink">In Stock</Link></li>
              <li><Link href="/import" className="hover:text-ink">Pre-Order Drop</Link></li>
              <li><Link href="/request-import" className="hover:text-ink">Custom Sourcing</Link></li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-widest text-ink">
              Client Services
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#6B6B66]">
              <li><Link href="/track" className="hover:text-ink">Track Your Order</Link></li>
              <li><Link href="/account" className="hover:text-ink">My Account</Link></li>
              <li><Link href="/faq" className="hover:text-ink">FAQ &amp; Returns</Link></li>
              <li><Link href="/contact" className="hover:text-ink">Contact</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-widest text-ink">
              Legal
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#6B6B66]">
              <li><Link href="/about" className="hover:text-ink">About CRaTe</Link></li>
              <li><Link href="/terms" className="hover:text-ink">Terms</Link></li>
              <li><Link href="/privacy" className="hover:text-ink">Privacy</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-2 border-t border-hairline pt-6 text-xs text-[#6B6B66] sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} CRaTe Commerce. All rights reserved.</p>
          <p className="uppercase tracking-widest text-[11px]">Accra, Ghana · GHS</p>
        </div>
      </div>
    </footer>
  );
}
