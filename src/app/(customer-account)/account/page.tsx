"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  User,
  MapPin,
  Package,
  CreditCard,
  RotateCcw,
  Bell,
  Plus,
  Trash2,
  Globe,
} from "lucide-react";
import { formatMoney } from "@/lib/money";
import { CustomerImportRequestsTab } from "@/components/CustomerImportRequestsTab";

type TabKey = "profile" | "addresses" | "orders" | "imports" | "payments" | "returns" | "notifications";

export default function AccountPage() {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("orders");
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<{ id: string; email: string; fullName: string; phone: string | null } | null>(null);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [importRequests, setImportRequests] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);

  // Profile form
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  // New Address form
  const [newAddr, setNewAddr] = useState({
    label: "Home",
    recipientName: "",
    line1: "",
    city: "",
    stateProvince: "",
    postalCode: "",
    countryCode: "GH",
  });

  // Return request modal state
  const [returnOrder, setReturnOrder] = useState<any | null>(null);
  const [returnReason, setReturnReason] = useState("Item not as expected");
  const [returnNotes, setReturnNotes] = useState("");

  const loadAll = async () => {
    setLoading(true);
    try {
      const profRes = await fetch("/api/account/profile");
      if (profRes.status === 401) {
        router.push("/login");
        return;
      }
      const [profData, ordData, impData, retData, notifData] = await Promise.all([
        profRes.json(),
        fetch("/api/account/orders").then((r) => r.json()),
        fetch("/api/account/import-requests").then((r) => r.json()),
        fetch("/api/account/returns").then((r) => r.json()),
        fetch("/api/account/notifications").then((r) => r.json()),
      ]);
      setUser(profData.user);
      setFullName(profData.user?.fullName || "");
      setPhone(profData.user?.phone || "");
      setAddresses(profData.addresses || []);
      setOrders(ordData.orders || []);
      setImportRequests(impData.importRequests || []);
      setReturns(retData.returns || []);
      setNotifications(notifData.notifications || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName, phone }),
    });
    if (res.ok) {
      setMsg("Profile updated.");
      loadAll();
    }
  };

  const addAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/account/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newAddr,
        recipientName: newAddr.recipientName || fullName,
      }),
    });
    if (res.ok) {
      setNewAddr({
        label: "Home",
        recipientName: "",
        line1: "",
        city: "",
        stateProvince: "",
        postalCode: "",
        countryCode: "US",
      });
      loadAll();
    }
  };

  const deleteAddress = async (id: string) => {
    await fetch(`/api/account/addresses?id=${id}`, { method: "DELETE" });
    loadAll();
  };

  const submitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnOrder) return;
    const res = await fetch("/api/account/returns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: returnOrder.id,
        requestType: "RETURN",
        reason: returnReason,
        customerNotes: returnNotes,
        items: returnOrder.items.map((i: any) => ({
          orderItemId: i.id,
          quantity: i.quantity,
        })),
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setReturnOrder(null);
      setReturnNotes("");
      setTab("returns");
      loadAll();
    } else {
      alert(data.error || "Could not submit return");
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-muted-foreground">
        Loading your account...
      </div>
    );
  }

  const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: "orders", label: "My Orders", icon: <Package className="h-4 w-4" /> },
    { key: "imports", label: "My Import Requests", icon: <Globe className="h-4 w-4" /> },
    { key: "returns", label: "Returns & Refunds", icon: <RotateCcw className="h-4 w-4" /> },
    { key: "payments", label: "Payment History", icon: <CreditCard className="h-4 w-4" /> },
    { key: "addresses", label: "Saved Addresses", icon: <MapPin className="h-4 w-4" /> },
    { key: "notifications", label: "Notifications", icon: <Bell className="h-4 w-4" /> },
    { key: "profile", label: "Profile & Settings", icon: <User className="h-4 w-4" /> },
  ];

  const allPayments = orders.flatMap((o) =>
    (o.payments || []).map((p: any) => ({ ...p, orderNumber: o.orderNumber }))
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between border-b border-border pb-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            My Account
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Signed in as {user?.fullName} ({user?.email})
          </p>
        </div>
        {msg && <span className="text-xs font-medium text-stock">{msg}</span>}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <aside className="lg:col-span-3 space-y-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`w-full flex items-center gap-2.5 rounded-none px-4 py-2.5 text-sm font-medium transition ${
                tab === t.key
                  ? "bg-foreground text-white"
                  : "text-foreground hover:bg-secondary"
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </aside>

        <div className="lg:col-span-9">
          {tab === "imports" && (
            <CustomerImportRequestsTab
              importRequests={importRequests}
              onRefresh={loadAll}
            />
          )}

          {tab === "orders" && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-foreground">Order History &amp; Tracking</h2>
              {orders.length === 0 ? (
                <div className="rounded-none border border-border bg-white p-8 text-center text-sm text-muted-foreground">
                  You have not placed any orders yet.{" "}
                  <Link href="/shop" className="underline text-foreground font-medium">
                    Start shopping
                  </Link>
                </div>
              ) : (
                orders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-none border border-border bg-white p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                      <div>
                        <Link
                          href={`/account/orders/${order.orderNumber}`}
                          className="font-bold text-foreground hover:underline"
                        >
                          {order.orderNumber}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {new Date(order.createdAt).toLocaleString()} · {order.fulfilmentMethodName}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 text-xs font-semibold">
                        <span className="rounded-none bg-secondary px-2.5 py-1 text-foreground">
                          Order: {order.orderStatus}
                        </span>
                        <span className="rounded-none bg-emerald-50 px-2.5 py-1 text-stock">
                          Payment: {order.paymentStatus}
                        </span>
                        <span className="rounded-none bg-amber-50 px-2.5 py-1 text-preorder">
                          Fulfilment: {order.fulfilmentStatus}
                        </span>
                      </div>
                    </div>

                    <ul className="space-y-1.5 text-sm">
                      {order.items.map((item: any) => (
                        <li key={item.id} className="flex justify-between">
                          <span>
                            {item.productName}{" "}
                            {item.variantLabel ? `(${item.variantLabel})` : ""} &times;{" "}
                            {item.quantity}
                          </span>
                          <span className="font-medium">
                            {formatMoney(item.lineTotalCents, order.currency)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {order.shipments?.length > 0 && (
                      <div className="rounded-none bg-background p-3.5 text-xs space-y-1 border border-border">
                        <p className="font-semibold text-foreground">
                          Fulfilment &amp; Tracking
                        </p>
                        {order.shipments.map((s: any) => (
                          <div key={s.id} className="space-y-1">
                            <p>
                              Status: <strong>{s.status}</strong>
                              {s.trackingNumber && ` · Tracking #: ${s.trackingNumber}`}
                              {s.carrierName && ` (${s.carrierName})`}
                            </p>
                            {s.trackingEvents?.slice(0, 3).map((ev: any) => (
                              <p key={ev.id} className="text-muted-foreground">
                                {new Date(ev.occurredAt).toLocaleString()} — {ev.description}
                              </p>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2">
                      <span className="font-bold text-foreground">
                        Total: {formatMoney(order.totalCents, order.currency)}
                      </span>
                      {order.paymentStatus === "PAID" && (
                        <button
                          type="button"
                          onClick={() => setReturnOrder(order)}
                          className="rounded-none border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-secondary"
                        >
                          Request Return
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}

              {returnOrder && (
                <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
                  <form
                    onSubmit={submitReturn}
                    className="w-full max-w-md rounded-none bg-white p-6 space-y-4 shadow-xl"
                  >
                    <h3 className="text-lg font-bold text-foreground">
                      Request Return — {returnOrder.orderNumber}
                    </h3>
                    <div>
                      <label className="block text-xs font-semibold text-foreground">
                        Return Reason
                      </label>
                      <select
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value)}
                        className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
                      >
                        <option>Item not as expected</option>
                        <option>Damaged on arrival</option>
                        <option>Wrong variant received</option>
                        <option>No longer needed</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-foreground">
                        Details / Notes
                      </label>
                      <textarea
                        rows={3}
                        value={returnNotes}
                        onChange={(e) => setReturnNotes(e.target.value)}
                        className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReturnOrder(null)}
                        className="rounded-none border border-border px-4 py-2 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="rounded-none bg-foreground px-4 py-2 text-xs font-semibold text-white"
                      >
                        Submit Return Request
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {tab === "returns" && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-foreground">Returns &amp; Refunds</h2>
              {returns.length === 0 ? (
                <p className="text-sm text-muted-foreground">No return requests submitted.</p>
              ) : (
                returns.map((r) => (
                  <div key={r.id} className="rounded-none border border-border bg-white p-5">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-bold text-foreground">{r.returnNumber}</p>
                        <p className="text-xs text-muted-foreground">
                          Order {r.order?.orderNumber} · {r.reason}
                        </p>
                      </div>
                      <span className="rounded-none bg-amber-100 px-2.5 py-1 text-xs font-semibold text-preorder">
                        {r.status}
                      </span>
                    </div>
                    {r.refunds?.length > 0 && (
                      <p className="mt-3 text-xs text-stock font-medium">
                        Refund processed: {formatMoney(r.refunds[0].amountCents, r.refunds[0].currency)} ({r.refunds[0].status})
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "payments" && (
            <div className="space-y-4">
              <h2 className="text-xl font-bold text-foreground">Payment History</h2>
              <div className="overflow-x-auto rounded-none border border-border bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-background text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Order</th>
                      <th className="px-4 py-3">Provider</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {allPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-medium">{p.orderNumber}</td>
                        <td className="px-4 py-3 uppercase text-xs">{p.provider}</td>
                        <td className="px-4 py-3">{formatMoney(p.amountCents, p.currency)}</td>
                        <td className="px-4 py-3 text-xs font-semibold">{p.status}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {new Date(p.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "addresses" && (
            <div className="space-y-6">
              <h2 className="text-xl font-bold text-foreground">Saved Addresses</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {addresses.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-none border border-border bg-white p-4 flex justify-between items-start"
                  >
                    <div className="text-sm">
                      <p className="font-semibold text-foreground">{a.label}</p>
                      <p className="text-muted-foreground">{a.recipientName}</p>
                      <p className="text-muted-foreground">{a.line1}</p>
                      <p className="text-muted-foreground">
                        {a.city}, {a.stateProvince} {a.postalCode} ({a.countryCode})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteAddress(a.id)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              <form
                onSubmit={addAddress}
                className="rounded-none border border-border bg-white p-5 space-y-4"
              >
                <h3 className="text-sm font-bold text-foreground inline-flex items-center gap-1.5">
                  <Plus className="h-4 w-4" /> Add New Address
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    placeholder="Label (Home, Office)"
                    value={newAddr.label}
                    onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}
                    className="rounded-none border border-border px-3 py-2 text-sm"
                  />
                  <input
                    required
                    placeholder="Street Address"
                    value={newAddr.line1}
                    onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })}
                    className="rounded-none border border-border px-3 py-2 text-sm"
                  />
                  <input
                    required
                    placeholder="City"
                    value={newAddr.city}
                    onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                    className="rounded-none border border-border px-3 py-2 text-sm"
                  />
                  <input
                    required
                    placeholder="Postal Code"
                    value={newAddr.postalCode}
                    onChange={(e) => setNewAddr({ ...newAddr, postalCode: e.target.value })}
                    className="rounded-none border border-border px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-none bg-foreground px-4 py-2 text-xs font-semibold text-white"
                >
                  Save Address
                </button>
              </form>
            </div>
          )}

          {tab === "notifications" && (
            <div className="space-y-3">
              <h2 className="text-xl font-bold text-foreground">Notifications</h2>
              {notifications.length === 0 ? (
                <p className="text-sm text-muted-foreground">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-none border border-border bg-white p-4"
                  >
                    <p className="font-semibold text-sm text-foreground">{n.title}</p>
                    <p className="text-xs text-muted-foreground mt-1">{n.message}</p>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "profile" && (
            <form
              onSubmit={saveProfile}
              className="rounded-none border border-border bg-white p-6 max-w-lg space-y-4"
            >
              <h2 className="text-xl font-bold text-foreground">Profile &amp; Settings</h2>
              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Full Name
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-foreground">
                  Phone
                </label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="rounded-none bg-foreground px-5 py-2.5 text-sm font-semibold text-white"
              >
                Save Changes
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
