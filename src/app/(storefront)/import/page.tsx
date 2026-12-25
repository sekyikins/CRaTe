import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { listPublicImportListings } from "@/lib/services/import-requests";
import { ImportListingCard } from "@/components/ImportListingCard";

export const dynamic = "force-dynamic";

export default async function ImportListingsPage() {
  const [listings, user] = await Promise.all([
    listPublicImportListings(),
    getCurrentUser(),
  ]);

  const serialized = listings.map((l) => ({
    ...l,
    requestDeadline: l.requestDeadline ? l.requestDeadline.toISOString() : null,
    estimatedArrivalStart: l.estimatedArrivalStart
      ? l.estimatedArrivalStart.toISOString()
      : null,
    estimatedArrivalEnd: l.estimatedArrivalEnd
      ? l.estimatedArrivalEnd.toISOString()
      : null,
  }));

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-700">
            Mini-Importation Channel
          </span>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-zinc-900">
            Available for Import
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-600">
            These products are open for consolidated importation requests to Ghana.
            Requesting an item does not charge you immediately—we prepare a formal
            GHS quotation with deposit details first.
          </p>
        </div>
        <Link
          href="/request-import"
          className="inline-flex items-center gap-2 rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 whitespace-nowrap"
        >
          Request Custom Product <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {serialized.length === 0 ? (
        <div className="mt-12 rounded-2xl border border-stone-200 bg-white p-12 text-center space-y-3">
          <p className="text-sm text-zinc-600">
            No advertised import listings are currently open. Looking for something specific?
          </p>
          <Link
            href="/request-import"
            className="inline-flex items-center gap-2 rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Submit a Custom Sourcing Request
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {serialized.map((l) => (
            <ImportListingCard
              key={l.id}
              listing={l}
              isSignedIn={Boolean(user)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
