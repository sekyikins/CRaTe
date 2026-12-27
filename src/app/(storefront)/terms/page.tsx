export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6 space-y-4 text-sm text-foreground leading-relaxed">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">
        Terms &amp; Conditions
      </h1>
      <p>
        All orders placed on CRaTe are subject to server-side verification of
        pricing, stock availability, and fulfilment eligibility. Order totals
        calculated by the server at checkout are authoritative.
      </p>
      <p>
        Stock is reserved upon checkout initiation for a limited reservation
        window. Unpaid orders expire automatically and release reserved units.
      </p>
      <p>
        Returns are subject to inspection prior to restocking or refund approval
        under our published return policy.
      </p>
    </div>
  );
}
