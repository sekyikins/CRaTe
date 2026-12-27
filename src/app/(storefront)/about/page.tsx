export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">
        About CRaTe
      </h1>
      <p className="mt-4 text-base text-muted-foreground leading-relaxed">
        CRaTe is a physical-products e-commerce platform built around durable
        workspace hardware, weatherproof everyday carry, and architectural home
        goods. Every item in our catalogue is tracked through a real-time
        inventory ledger with concurrency-safe stock reservations and transparent
        order lifecycle updates.
      </p>
      <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3">
        <div className="rounded-none border border-border bg-white p-5">
          <h2 className="font-semibold text-foreground">Honest Inventory</h2>
          <p className="mt-2 text-xs text-muted-foreground">
            Real-time stock availability, low-stock visibility, and explicit
            preorder states—no overselling.
          </p>
        </div>
        <div className="rounded-none border border-border bg-white p-5">
          <h2 className="font-semibold text-foreground">Configurable Fulfilment</h2>
          <p className="mt-2 text-xs text-muted-foreground">
            Provider-independent fulfilment architecture supporting delivery
            zones, collection counters, and future logistics partners.
          </p>
        </div>
        <div className="rounded-none border border-border bg-white p-5">
          <h2 className="font-semibold text-foreground">Accountable Returns</h2>
          <p className="mt-2 text-xs text-muted-foreground">
            Structured return review, physical item inspection before restocking,
            and adapter-backed refunds.
          </p>
        </div>
      </div>
    </div>
  );
}
