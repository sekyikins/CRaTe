export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-zinc-900">
        About CRaTe
      </h1>
      <p className="mt-4 text-base text-zinc-600 leading-relaxed">
        CRaTe is a physical-products e-commerce platform built around durable
        workspace hardware, weatherproof everyday carry, and architectural home
        goods. Every item in our catalogue is tracked through a real-time
        inventory ledger with concurrency-safe stock reservations and transparent
        order lifecycle updates.
      </p>
      <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="font-semibold text-zinc-900">Honest Inventory</h2>
          <p className="mt-2 text-xs text-zinc-600">
            Real-time stock availability, low-stock visibility, and explicit
            preorder states—no overselling.
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="font-semibold text-zinc-900">Configurable Fulfilment</h2>
          <p className="mt-2 text-xs text-zinc-600">
            Provider-independent fulfilment architecture supporting delivery
            zones, collection counters, and future logistics partners.
          </p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="font-semibold text-zinc-900">Accountable Returns</h2>
          <p className="mt-2 text-xs text-zinc-600">
            Structured return review, physical item inspection before restocking,
            and adapter-backed refunds.
          </p>
        </div>
      </div>
    </div>
  );
}
