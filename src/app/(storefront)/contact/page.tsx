export default function ContactPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-zinc-900">
        Contact CRaTe
      </h1>
      <p className="mt-2 text-sm text-zinc-600">
        Questions about an order, product specifications, or bulk enquiries? Reach
        our support team below.
      </p>
      <div className="mt-8 rounded-2xl border border-stone-200 bg-white p-6 space-y-4 text-sm text-zinc-700">
        <p><strong>Email:</strong> support@crate.shop</p>
        <p><strong>Operations Counter:</strong> 100 Commerce Way, Bay 2, San Francisco, CA 94107</p>
        <p><strong>Hours:</strong> Monday – Saturday, 09:00 – 18:00</p>
      </div>
    </div>
  );
}
