export default function FaqPage() {
  const faqs = [
    {
      q: "How does stock reservation work during checkout?",
      a: "When you initiate checkout, CRaTe atomically reserves your requested units for a configurable window (default 15 minutes). This prevents overselling while you complete payment. If payment fails or the reservation expires, stock is automatically released back to inventory.",
    },
    {
      q: "What fulfilment methods are supported?",
      a: "CRaTe supports configurable Delivery methods (with zone-based fees and free-shipping thresholds) as well as Click & Collect counter pickup where enabled.",
    },
    {
      q: "How do returns and refunds work?",
      a: "You can submit a return request from your Customer Account within the configured return window (default 30 days). Once received and physically inspected, refunds are issued back to your original payment method.",
    },
    {
      q: "Can I check out as a guest?",
      a: "Yes, when guest checkout is enabled by store configuration, you can complete an order with your email address without creating an account.",
    },
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">
        Frequently Asked Questions
      </h1>
      <div className="mt-8 space-y-4">
        {faqs.map((item) => (
          <div
            key={item.q}
            className="rounded-none border border-border bg-white p-6"
          >
            <h2 className="text-base font-semibold text-foreground">{item.q}</h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{item.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
