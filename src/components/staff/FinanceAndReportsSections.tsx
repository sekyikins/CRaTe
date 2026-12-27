"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { formatBusinessDate } from "@/lib/ghana";
import type { AdminSectionKey, Permission } from "@/lib/permissions";

export function FinanceAndReportsSections({
  section,
  can,
  notify,
}: {
  section: AdminSectionKey;
  can: (p: Permission) => boolean;
  notify: (msg: string) => void;
}) {
  const [summary, setSummary] = useState<any>(null);
  const [operatingExpenses, setOperatingExpenses] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [newOpEx, setNewOpEx] = useState({
    category: "DELIVERY",
    description: "",
    amount: "100.00",
    reference: "",
  });

  const loadFinance = async () => {
    const res = await fetch("/api/admin/finance");
    if (res.ok) {
      const data = await res.json();
      setSummary(data.summary);
      setOperatingExpenses(data.operatingExpenses || []);
      setAuditLogs(data.auditLogs || []);
    }
  };

  useEffect(() => {
    if (can("finance:read")) {
      loadFinance();
    }
  }, [section]);

  const handleAddOperatingExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/finance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: newOpEx.category,
        description: newOpEx.description,
        amountCents: Math.round(Number(newOpEx.amount) * 100),
        currency: "GHS",
        reference: newOpEx.reference || undefined,
      }),
    });
    if (res.ok) {
      notify("Operating expense recorded.");
      setNewOpEx({ category: "DELIVERY", description: "", amount: "100.00", reference: "" });
      loadFinance();
    }
  };

  if (section === "audit") {
    return (
      <div className="rounded-none border border-border bg-white p-5 space-y-3">
        <h2 className="text-base font-bold text-foreground">Audit &amp; Activity History</h2>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-muted-foreground">No audit logs recorded yet.</p>
        ) : (
          <div className="space-y-2 text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="flex flex-wrap justify-between border-b border-border pb-2">
                <div>
                  <span className="font-mono font-bold text-foreground">{log.action}</span> · {log.entityType}{" "}
                  <span className="text-muted-foreground">by {log.actorEmail || "SYSTEM"}</span>
                </div>
                <span className="text-muted-foreground">{formatBusinessDate(log.createdAt, true)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground">
            {section === "reports" ? "Operational Reports & Exports" : "Financial Summary & Reconciliation"}
          </h2>
          <p className="text-xs text-muted-foreground">
            Deposits are reported separately as customer liabilities, never as earned revenue.
          </p>
        </div>
        {can("reports:export") && (
          <a
            href="/api/admin/finance?format=csv"
            className="inline-flex items-center gap-1.5 rounded-none bg-foreground px-3.5 py-2 text-xs font-semibold text-white hover:bg-foreground/90"
          >
            <Download className="h-3.5 w-3.5" /> Export Import Requests CSV
          </a>
        )}
      </div>

      {summary && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-none border border-border bg-white p-4">
              <p className="text-xs text-muted-foreground">Ready-Stock Revenue</p>
              <p className="mt-1 text-xl font-bold text-stock">
                {formatMoney(summary.revenue.readyStockRevenueCents, "GHS")}
              </p>
            </div>
            <div className="rounded-none border border-border bg-white p-4">
              <p className="text-xs text-muted-foreground">Customer Deposits (Liability)</p>
              <p className="mt-1 text-xl font-bold text-preorder">
                {formatMoney(summary.customerBalances.totalDepositsReceivedCents, "GHS")}
              </p>
            </div>
            <div className="rounded-none border border-border bg-white p-4">
              <p className="text-xs text-muted-foreground">Outstanding Receivables</p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {formatMoney(summary.customerBalances.outstandingReceivablesCents, "GHS")}
              </p>
            </div>
            <div className="rounded-none border border-border bg-white p-4">
              <p className="text-xs text-muted-foreground">Supplier Liabilities</p>
              <p className="mt-1 text-xl font-bold text-destructive">
                {formatMoney(summary.procurementAndPayables.supplierLiabilitiesBaseCents, "GHS")}
              </p>
            </div>
          </div>

          <div className="rounded-none border border-preorder/30 bg-amber-50 p-4 text-xs text-preorder">
            <strong>Operational Margin Disclaimer:</strong> {summary.profitability.disclaimer}
          </div>
        </>
      )}

      {can("finance:manage") && (
        <form onSubmit={handleAddOperatingExpense} className="rounded-none border border-border bg-white p-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select value={newOpEx.category} onChange={(e) => setNewOpEx({ ...newOpEx, category: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm bg-white">
            <option value="DELIVERY">Local Delivery</option>
            <option value="MARKETING">Marketing</option>
            <option value="PACKAGING">Packaging</option>
            <option value="RENT">Rent / Utilities</option>
            <option value="OTHER">Other</option>
          </select>
          <input required placeholder="Description" value={newOpEx.description} onChange={(e) => setNewOpEx({ ...newOpEx, description: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm" />
          <input required type="number" step="0.01" placeholder="Amount (GHS)" value={newOpEx.amount} onChange={(e) => setNewOpEx({ ...newOpEx, amount: e.target.value })} className="rounded-none border border-border px-3 py-2 text-sm" />
          <button type="submit" className="rounded-none bg-foreground px-4 py-2 text-xs font-semibold text-white">Log Operating Expense</button>
        </form>
      )}

      <div className="rounded-none border border-border bg-white overflow-x-auto">
        {operatingExpenses.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">No operating expenses logged yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-background text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {operatingExpenses.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3 text-xs font-semibold">{e.category}</td>
                  <td className="px-4 py-3">{e.description}</td>
                  <td className="px-4 py-3 font-semibold">{formatMoney(e.amountCents, e.currency)}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{formatBusinessDate(e.expenseDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
