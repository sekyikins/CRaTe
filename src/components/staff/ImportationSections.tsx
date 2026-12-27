"use client";

import { useEffect, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { formatBusinessDate } from "@/lib/ghana";
import type { AdminSectionKey, Permission } from "@/lib/permissions";

export function ImportationSections({
  section,
  can,
  notify,
}: {
  section: AdminSectionKey;
  can: (p: Permission) => boolean;
  notify: (msg: string) => void;
}) {
  const [listings, setListings] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<any[]>([]);
  const [shipments, setShipments] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Forms
  const [newListing, setNewListing] = useState({
    title: "",
    description: "",
    indicativePrice: "250.00",
    minimumQuantity: "1",
    depositValue: "50",
    originCountry: "CN",
    imageUrl: "",
  });

  const [newBatch, setNewBatch] = useState({
    name: "",
    originCountry: "CN",
    destinationCountry: "GH",
    notes: "",
  });

  const [newSupplier, setNewSupplier] = useState({
    name: "",
    country: "CN",
    contactName: "",
    phone: "",
    defaultCurrency: "USD",
  });

  const [newPo, setNewPo] = useState({
    supplierId: "",
    importBatchId: "",
    description: "",
    quantityOrdered: "10",
    unitCost: "15.00",
    procurementType: "CUSTOMER_COMMITTED" as "CUSTOMER_COMMITTED" | "GENERAL_STOCK",
    currency: "USD",
  });

  const [newExpense, setNewExpense] = useState({
    importBatchId: "",
    category: "FREIGHT",
    description: "",
    amount: "500.00",
    originalCurrency: "GHS",
    allocationMethod: "BY_QUANTITY",
  });

  // Inline quotation modal
  const [quoteReq, setQuoteReq] = useState<any | null>(null);
  const [quoteForm, setQuoteForm] = useState({
    subtotal: "200.00",
    shipping: "50.00",
    clearing: "30.00",
    serviceFee: "20.00",
    depositValue: "50",
    validDays: "7",
  });

  // Inline payment reconciliation modal
  const [payReq, setPayReq] = useState<any | null>(null);
  const [payForm, setPayForm] = useState({
    allocationType: "DEPOSIT" as "DEPOSIT" | "BALANCE" | "FULL" | "REFUND",
    amount: "150.00",
    method: "MOBILE_MONEY" as "MOBILE_MONEY" | "BANK_TRANSFER" | "CASH" | "PAYSTACK",
    reference: "",
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const fetchJson = async (allowed: boolean, url: string) => {
        if (!allowed) return null;
        const r = await fetch(url);
        return r.ok ? r.json() : null;
      };
      const [lst, req, bch, sup, pos, shp, exp, rec] = await Promise.all([
        fetchJson(can("importListings:read"), "/api/admin/import-listings"),
        fetchJson(can("importRequests:read"), "/api/admin/import-requests"),
        fetchJson(can("importBatches:read"), "/api/admin/import-batches"),
        fetchJson(can("suppliers:read"), "/api/admin/suppliers"),
        fetchJson(can("purchaseOrders:read"), "/api/admin/purchase-orders"),
        fetchJson(can("shipments:read"), "/api/admin/shipments"),
        fetchJson(can("importExpenses:read"), "/api/admin/import-expenses"),
        fetchJson(can("receiving:read"), "/api/admin/goods-receipts"),
      ]);
      if (lst?.listings) setListings(lst.listings);
      if (req?.importRequests) setRequests(req.importRequests);
      if (bch?.batches) {
        setBatches(bch.batches);
        if (bch.batches[0] && !newExpense.importBatchId) {
          setNewExpense((p) => ({ ...p, importBatchId: bch.batches[0].id }));
          setNewPo((p) => ({ ...p, importBatchId: bch.batches[0].id }));
        }
      }
      if (sup?.suppliers) {
        setSuppliers(sup.suppliers);
        if (sup.suppliers[0] && !newPo.supplierId) {
          setNewPo((p) => ({ ...p, supplierId: sup.suppliers[0].id }));
        }
      }
      if (pos?.purchaseOrders) setPurchaseOrders(pos.purchaseOrders);
      if (shp?.shipments) setShipments(shp.shipments);
      if (exp?.expenses) setExpenses(exp.expenses);
      if (rec?.receipts) setReceipts(rec.receipts);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [section]);

  const handleCreateListing = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/import-listings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newListing.title,
        slug: newListing.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString().slice(-4),
        description: newListing.description || newListing.title,
        status: "PUBLISHED",
        indicativePriceCents: Math.round(Number(newListing.indicativePrice) * 100),
        currency: "GHS",
        minimumQuantity: parseInt(newListing.minimumQuantity, 10) || 1,
        depositType: "PERCENTAGE",
        depositValue: parseInt(newListing.depositValue, 10) || 50,
        originCountry: newListing.originCountry,
        images: newListing.imageUrl ? [newListing.imageUrl] : [],
      }),
    });
    const data = await res.json();
    if (res.ok) {
      notify(`Published import listing "${data.listing.title}"`);
      setNewListing({ title: "", description: "", indicativePrice: "250.00", minimumQuantity: "1", depositValue: "50", originCountry: "CN", imageUrl: "" });
      loadData();
    } else {
      notify(data.error || "Failed to create listing");
    }
  };

  const handleSendQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteReq) return;
    const validUntil = new Date(
      Date.now() + Math.max(1, parseInt(quoteForm.validDays, 10) || 7) * 86400000
    ).toISOString();

    const res = await fetch("/api/admin/import-requests", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "quotation",
        importRequestId: quoteReq.id,
        currency: "GHS",
        subtotalCents: Math.round(Number(quoteForm.subtotal) * 100),
        shippingEstimateCents: Math.round(Number(quoteForm.shipping) * 100),
        clearingEstimateCents: Math.round(Number(quoteForm.clearing) * 100),
        serviceFeeCents: Math.round(Number(quoteForm.serviceFee) * 100),
        depositType: "PERCENTAGE",
        depositValue: parseInt(quoteForm.depositValue, 10) || 50,
        validUntil,
        sendImmediately: true,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      notify(`Quotation ${data.quotation.quotationNumber} sent!`);
      setQuoteReq(null);
      loadData();
    } else {
      notify(data.error || "Could not create quotation");
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payReq) return;
    const res = await fetch("/api/admin/import-requests", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "payment",
        importRequestId: payReq.id,
        allocationType: payForm.allocationType,
        amountCents: Math.round(Number(payForm.amount) * 100),
        currency: "GHS",
        method: payForm.method,
        reference: payForm.reference || undefined,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      notify("Payment reconciled successfully.");
      setPayReq(null);
      setPayForm({ allocationType: "DEPOSIT", amount: "150.00", method: "MOBILE_MONEY", reference: "" });
      loadData();
    } else {
      notify(data.error || "Payment reconciliation failed");
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/import-batches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newBatch),
    });
    const data = await res.json();
    if (res.ok) {
      notify(`Created import batch ${data.batch.batchNumber}`);
      setNewBatch({ name: "", originCountry: "CN", destinationCountry: "GH", notes: "" });
      loadData();
    } else {
      notify(data.error || "Could not create batch");
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newSupplier),
    });
    const data = await res.json();
    if (res.ok) {
      notify(`Added supplier ${data.supplier.name}`);
      setNewSupplier({ name: "", country: "CN", contactName: "", phone: "", defaultCurrency: "USD" });
      loadData();
    } else {
      notify(data.error || "Could not create supplier");
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/purchase-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplierId: newPo.supplierId,
        importBatchId: newPo.importBatchId || null,
        currency: newPo.currency,
        exchangeRateScaled: newPo.currency === "GHS" ? 10000 : 150000,
        lines: [
          {
            description: newPo.description,
            procurementType: newPo.procurementType,
            quantityOrdered: parseInt(newPo.quantityOrdered, 10) || 1,
            unitCostCents: Math.round(Number(newPo.unitCost) * 100),
          },
        ],
      }),
    });
    const data = await res.json();
    if (res.ok) {
      notify(`Created PO ${data.purchaseOrder.purchaseOrderNumber}`);
      setNewPo({ ...newPo, description: "" });
      loadData();
    } else {
      notify(data.error || "Could not create PO");
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/import-expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        importBatchId: newExpense.importBatchId,
        category: newExpense.category,
        description: newExpense.description,
        originalAmountCents: Math.round(Number(newExpense.amount) * 100),
        originalCurrency: newExpense.originalCurrency,
        exchangeRateScaled: newExpense.originalCurrency === "GHS" ? 10000 : 150000,
        allocationMethod: newExpense.allocationMethod,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      notify(`Recorded expense ${data.expense.expenseNumber}`);
      setNewExpense({ ...newExpense, description: "" });
      loadData();
    } else {
      notify(data.error || "Could not record expense");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">
          {loading ? "Refreshing importation data..." : "Ghana mini-importation operations (base currency: GHS / GH₵)"}
        </p>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1 rounded-none border border-border bg-white px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-background"
        >
          <RefreshCw className="h-3 w-3" /> Reload
        </button>
      </div>

      {section === "importListings" && (
        <div className="space-y-6">
          {can("importListings:manage") && (
            <form onSubmit={handleCreateListing} className="rounded-none border border-border bg-white p-5 space-y-3">
              <h2 className="text-base font-bold text-foreground inline-flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> Publish Import Listing
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input required placeholder="Listing Title" value={newListing.title} onChange={(e) => setNewListing({ ...newListing, title: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm" />
                <input required type="number" step="0.01" placeholder="Est. Price (GHS)" value={newListing.indicativePrice} onChange={(e) => setNewListing({ ...newListing, indicativePrice: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm" />
                <input placeholder="Image URL (https://...)" value={newListing.imageUrl} onChange={(e) => setNewListing({ ...newListing, imageUrl: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm" />
                <input required placeholder="Short Description" value={newListing.description} onChange={(e) => setNewListing({ ...newListing, description: e.target.value })} className="sm:col-span-2 rounded-none border border-border px-3 py-2 text-sm" />
                <button type="submit" className="rounded-none bg-foreground px-4 py-2 text-xs font-semibold text-white">Publish Listing</button>
              </div>
            </form>
          )}
          <div className="rounded-none border border-border bg-white overflow-x-auto">
            {listings.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">No import listings published yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-background text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Est. Price</th>
                    <th className="px-4 py-3">Deposit</th>
                    <th className="px-4 py-3">Requests</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {listings.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3 font-semibold">{l.title}</td>
                      <td className="px-4 py-3">{formatMoney(l.indicativePriceCents, l.currency)}</td>
                      <td className="px-4 py-3 text-xs">{l.depositType} ({l.depositValue})</td>
                      <td className="px-4 py-3">{l._count?.requests ?? 0}</td>
                      <td className="px-4 py-3 text-xs font-semibold">{l.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {(section === "importRequests" || section === "quotations") && (
        <div className="space-y-4">
          {requests.length === 0 ? (
            <div className="rounded-none border border-border bg-white p-8 text-center text-sm text-muted-foreground">
              No customer import requests yet.
            </div>
          ) : (
            requests.map((r) => (
              <div key={r.id} className="rounded-none border border-border bg-white p-5 space-y-3">
                <div className="flex flex-wrap justify-between items-start gap-2">
                  <div>
                    <p className="font-bold text-foreground font-mono">{r.requestNumber}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.customer?.fullName || r.guestName || "Guest"} · {r.customer?.email || r.guestEmail} · {r.sourceType}
                    </p>
                  </div>
                  <span className="rounded-none bg-amber-100 px-3 py-1 text-xs font-bold text-preorder">
                    {r.status.replace(/_/g, " ")}
                  </span>
                </div>
                <ul className="text-sm space-y-1">
                  {r.lines?.map((l: any) => (
                    <li key={l.id}>
                      {l.description} &times; {l.requestedQuantity}
                      {l.productUrl && (
                        <a href={l.productUrl} target="_blank" rel="noreferrer" className="ml-2 text-xs underline text-preorder">
                          Source Link
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
                {r.balance && r.balance.totalQuotedCents > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Quoted: <strong>{formatMoney(r.balance.totalQuotedCents, r.balance.currency)}</strong> · Paid:{" "}
                    <strong className="text-stock">{formatMoney(r.balance.netPaidCents, r.balance.currency)}</strong> · Outstanding:{" "}
                    <strong className="text-preorder">{formatMoney(r.balance.outstandingCents, r.balance.currency)}</strong>
                  </p>
                )}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                  {can("quotations:manage") && !["COMPLETED", "CANCELLED", "REJECTED"].includes(r.status) && (
                    <button type="button" onClick={() => setQuoteReq(r)} className="rounded-none bg-foreground px-3 py-1.5 text-xs font-semibold text-white">
                      Prepare / Send Quotation
                    </button>
                  )}
                  {can("customerPayments:reconcile") && r.balance?.totalQuotedCents > 0 && (
                    <button type="button" onClick={() => setPayReq(r)} className="rounded-none bg-stock px-3 py-1.5 text-xs font-semibold text-white">
                      Reconcile Payment (MoMo / Bank / Cash)
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {section === "importBatches" && (
        <div className="space-y-6">
          {can("importBatches:manage") && (
            <form onSubmit={handleCreateBatch} className="rounded-none border border-border bg-white p-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input required placeholder="Batch Name (e.g. Accra Air Cargo Dec)" value={newBatch.name} onChange={(e) => setNewBatch({ ...newBatch, name: e.target.value })} className="sm:col-span-2 rounded-none border border-border px-3 py-2 text-sm" />
              <input placeholder="Origin (CN)" value={newBatch.originCountry} onChange={(e) => setNewBatch({ ...newBatch, originCountry: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm" />
              <button type="submit" className="rounded-none bg-foreground px-4 py-2 text-xs font-semibold text-white">Create Batch</button>
            </form>
          )}
          <div className="rounded-none border border-border bg-white overflow-x-auto">
            {batches.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">No import batches created yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-background text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Batch</th>
                    <th className="px-4 py-3">Route</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">POs / Shipments / Expenses</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {batches.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold">{b.batchNumber}</div>
                        <div className="text-xs text-muted-foreground">{b.name}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">{b.originCountry} &rarr; {b.destinationCountry}</td>
                      <td className="px-4 py-3 text-xs font-semibold">{b.status}</td>
                      <td className="px-4 py-3 text-xs">{b.purchaseOrders?.length ?? 0} POs · {b.shipments?.length ?? 0} Shp · {b.expenses?.length ?? 0} Exp</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {section === "suppliers" && (
        <div className="space-y-6">
          {can("suppliers:manage") && (
            <form onSubmit={handleCreateSupplier} className="rounded-none border border-border bg-white p-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input required placeholder="Supplier Name" value={newSupplier.name} onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm" />
              <input placeholder="Country (CN)" value={newSupplier.country} onChange={(e) => setNewSupplier({ ...newSupplier, country: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm" />
              <input placeholder="Contact / Phone" value={newSupplier.phone} onChange={(e) => setNewSupplier({ ...newSupplier, phone: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm" />
              <button type="submit" className="rounded-none bg-foreground px-4 py-2 text-xs font-semibold text-white">Add Supplier</button>
            </form>
          )}
          <div className="rounded-none border border-border bg-white overflow-x-auto">
            {suppliers.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">No suppliers added yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-background text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Country</th>
                    <th className="px-4 py-3">Currency</th>
                    <th className="px-4 py-3">POs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {suppliers.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-3 font-semibold">{s.name}</td>
                      <td className="px-4 py-3 font-mono text-xs">{s.supplierCode}</td>
                      <td className="px-4 py-3 text-xs">{s.country}</td>
                      <td className="px-4 py-3 text-xs">{s.defaultCurrency}</td>
                      <td className="px-4 py-3">{s._count?.purchaseOrders ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {section === "purchaseOrders" && (
        <div className="space-y-6">
          {can("purchaseOrders:manage") && suppliers.length > 0 && (
            <form onSubmit={handleCreatePo} className="rounded-none border border-border bg-white p-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select value={newPo.supplierId} onChange={(e) => setNewPo({ ...newPo, supplierId: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm bg-white">
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <input required placeholder="Item Description" value={newPo.description} onChange={(e) => setNewPo({ ...newPo, description: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm" />
              <input required type="number" step="0.01" placeholder="Unit Cost" value={newPo.unitCost} onChange={(e) => setNewPo({ ...newPo, unitCost: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm" />
              <button type="submit" className="rounded-none bg-foreground px-4 py-2 text-xs font-semibold text-white">Create PO</button>
            </form>
          )}
          <div className="rounded-none border border-border bg-white overflow-x-auto">
            {purchaseOrders.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">No purchase orders recorded yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-background text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">PO Number</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3">Status / Pay</th>
                    <th className="px-4 py-3">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {purchaseOrders.map((po) => (
                    <tr key={po.id}>
                      <td className="px-4 py-3 font-mono font-bold">{po.purchaseOrderNumber}</td>
                      <td className="px-4 py-3 text-xs">{po.supplier?.name}</td>
                      <td className="px-4 py-3 text-xs">{po.status} / {po.paymentStatus}</td>
                      <td className="px-4 py-3 font-semibold">{formatMoney(po.totalCents, po.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {section === "importExpenses" && (
        <div className="space-y-6">
          {can("importExpenses:manage") && batches.length > 0 && (
            <form onSubmit={handleCreateExpense} className="rounded-none border border-border bg-white p-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select value={newExpense.importBatchId} onChange={(e) => setNewExpense({ ...newExpense, importBatchId: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm bg-white">
                {batches.map((b) => <option key={b.id} value={b.id}>{b.batchNumber}</option>)}
              </select>
              <select value={newExpense.category} onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm bg-white">
                <option value="FREIGHT">Freight</option>
                <option value="CUSTOMS">Customs &amp; Clearing</option>
                <option value="LOCAL_TRANSPORT">Local Transport</option>
                <option value="PACKAGING">Packaging / Handling</option>
              </select>
              <input required placeholder="Description" value={newExpense.description} onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm" />
              <div className="flex gap-2">
                <input required type="number" step="0.01" placeholder="GHS" value={newExpense.amount} onChange={(e) => setNewExpense({ ...newExpense, amount: e.target.value })} className="w-24 rounded-none border border-border px-2 py-2 text-sm" />
                <button type="submit" className="flex-1 rounded-none bg-foreground px-3 py-2 text-xs font-semibold text-white">Record</button>
              </div>
            </form>
          )}
          <div className="rounded-none border border-border bg-white overflow-x-auto">
            {expenses.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted-foreground">No import expenses logged yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-background text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Ref</th>
                    <th className="px-4 py-3">Batch</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Base Amount (GHS)</th>
                    <th className="px-4 py-3">Method</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {expenses.map((ex) => (
                    <tr key={ex.id}>
                      <td className="px-4 py-3 font-mono text-xs font-bold">{ex.expenseNumber}</td>
                      <td className="px-4 py-3 text-xs">{ex.importBatch?.batchNumber}</td>
                      <td className="px-4 py-3 text-xs">{ex.category}</td>
                      <td className="px-4 py-3 font-semibold">{formatMoney(ex.baseCurrencyAmountCents, "GHS")}</td>
                      <td className="px-4 py-3 text-xs">{ex.allocationMethod}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {section === "shipments" && (
        <div className="rounded-none border border-border bg-white overflow-x-auto">
          {shipments.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">No import shipments recorded yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-background text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Shipment</th>
                  <th className="px-4 py-3">Batch</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Tracking</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shipments.map((sh) => (
                  <tr key={sh.id}>
                    <td className="px-4 py-3 font-mono font-bold">{sh.shipmentNumber}</td>
                    <td className="px-4 py-3 text-xs">{sh.importBatch?.batchNumber}</td>
                    <td className="px-4 py-3 text-xs">{sh.shippingMethod}</td>
                    <td className="px-4 py-3 text-xs">{sh.trackingNumber || "—"}</td>
                    <td className="px-4 py-3 text-xs font-semibold">{sh.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {section === "receiving" && (
        <div className="rounded-none border border-border bg-white overflow-x-auto">
          {receipts.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">No goods receipts logged yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-background text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">GRN</th>
                  <th className="px-4 py-3">Shipment</th>
                  <th className="px-4 py-3">Received At</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {receipts.map((grn) => (
                  <tr key={grn.id}>
                    <td className="px-4 py-3 font-mono font-bold">{grn.receiptNumber}</td>
                    <td className="px-4 py-3 text-xs">{grn.shipment?.shipmentNumber}</td>
                    <td className="px-4 py-3 text-xs">{formatBusinessDate(grn.receivedAt, true)}</td>
                    <td className="px-4 py-3 text-xs font-semibold">{grn.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Quotation Modal */}
      {quoteReq && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleSendQuote} className="w-full max-w-md rounded-none bg-white p-6 space-y-3 shadow-xl">
            <h3 className="text-base font-bold text-foreground">Send Quotation — {quoteReq.requestNumber}</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label>Items (GHS)<input required type="number" step="0.01" value={quoteForm.subtotal} onChange={(e) => setQuoteForm({ ...quoteForm, subtotal: e.target.value })} className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm" /></label>
              <label>Shipping (GHS)<input type="number" step="0.01" value={quoteForm.shipping} onChange={(e) => setQuoteForm({ ...quoteForm, shipping: e.target.value })} className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm" /></label>
              <label>Clearing (GHS)<input type="number" step="0.01" value={quoteForm.clearing} onChange={(e) => setQuoteForm({ ...quoteForm, clearing: e.target.value })} className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm" /></label>
              <label>Service Fee (GHS)<input type="number" step="0.01" value={quoteForm.serviceFee} onChange={(e) => setQuoteForm({ ...quoteForm, serviceFee: e.target.value })} className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm" /></label>
              <label>Deposit (%)<input type="number" value={quoteForm.depositValue} onChange={(e) => setQuoteForm({ ...quoteForm, depositValue: e.target.value })} className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm" /></label>
              <label>Valid Days<input type="number" value={quoteForm.validDays} onChange={(e) => setQuoteForm({ ...quoteForm, validDays: e.target.value })} className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm" /></label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setQuoteReq(null)} className="rounded-none border border-border px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" className="rounded-none bg-foreground px-4 py-2 text-xs font-semibold text-white">Send Quotation</button>
            </div>
          </form>
        </div>
      )}

      {/* Payment Reconciliation Modal */}
      {payReq && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={handleRecordPayment} className="w-full max-w-md rounded-none bg-white p-6 space-y-3 shadow-xl">
            <h3 className="text-base font-bold text-foreground">Reconcile Payment — {payReq.requestNumber}</h3>
            <select value={payForm.allocationType} onChange={(e) => setPayForm({ ...payForm, allocationType: e.target.value as any })} className="w-full rounded-none border border-border px-3 py-2 text-sm bg-white">
              <option value="DEPOSIT">Deposit</option>
              <option value="BALANCE">Balance Payment</option>
              <option value="FULL">Full Payment</option>
              <option value="REFUND">Refund</option>
            </select>
            <select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value as any })} className="w-full rounded-none border border-border px-3 py-2 text-sm bg-white">
              <option value="MOBILE_MONEY">Mobile Money (MoMo)</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="CASH">Cash</option>
              <option value="PAYSTACK">Paystack</option>
            </select>
            <input required type="number" step="0.01" placeholder="Amount (GHS)" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="w-full rounded-none border border-border px-3 py-2 text-sm" />
            <input placeholder="Transaction / Receipt Reference" value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} className="w-full rounded-none border border-border px-3 py-2 text-sm" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPayReq(null)} className="rounded-none border border-border px-4 py-2 text-xs font-semibold">Cancel</button>
              <button type="submit" className="rounded-none bg-stock px-4 py-2 text-xs font-semibold text-white">Confirm Reconciliation</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
