"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Boxes,
  Truck,
  RotateCcw,
  Tag,
  Settings,
  AlertTriangle,
  RefreshCw,
  Plus,
  CheckCircle2,
  Users,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  ChevronRight,
  MessageSquare,
  Globe,
  FileText,
  Layers,
  Building2,
  ClipboardList,
  Ship,
  Receipt,
  PackageCheck,
  BarChart3,
  Wallet,
  History,
} from "lucide-react";
import { formatMoney } from "@/lib/money";
import { ImportationSections } from "@/components/staff/ImportationSections";
import { FinanceAndReportsSections } from "@/components/staff/FinanceAndReportsSections";
import {
  ALL_PERMISSIONS,
  CONFIGURABLE_STAFF_ROLES,
  getAuthorizedAdminNavigation,
  getRoleLabel,
  type AdminSectionKey,
  type Permission,
  type Role,
} from "@/lib/permissions";

interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  permissions: Permission[];
}

const SECTION_ICONS: Record<AdminSectionKey, React.ReactNode> = {
  dashboard: <LayoutDashboard className="h-4 w-4" />,
  reports: <BarChart3 className="h-4 w-4" />,
  orders: <ShoppingCart className="h-4 w-4" />,
  customers: <Users className="h-4 w-4" />,
  products: <Package className="h-4 w-4" />,
  inventory: <Boxes className="h-4 w-4" />,
  discounts: <Tag className="h-4 w-4" />,
  importListings: <Globe className="h-4 w-4" />,
  importRequests: <MessageSquare className="h-4 w-4" />,
  quotations: <FileText className="h-4 w-4" />,
  importBatches: <Layers className="h-4 w-4" />,
  suppliers: <Building2 className="h-4 w-4" />,
  purchaseOrders: <ClipboardList className="h-4 w-4" />,
  shipments: <Ship className="h-4 w-4" />,
  importExpenses: <Receipt className="h-4 w-4" />,
  receiving: <PackageCheck className="h-4 w-4" />,
  fulfilment: <Truck className="h-4 w-4" />,
  collection: <CheckCircle2 className="h-4 w-4" />,
  returns: <RotateCcw className="h-4 w-4" />,
  finance: <Wallet className="h-4 w-4" />,
  settings: <Settings className="h-4 w-4" />,
  staff: <ShieldCheck className="h-4 w-4" />,
  audit: <History className="h-4 w-4" />,
};

export function AdminWorkspaceClient({
  user,
  initialConfig,
  initialSection,
}: {
  user: AdminUser;
  initialConfig: any;
  initialSection: AdminSectionKey;
}) {
  const router = useRouter();
  const [section, setSection] = useState<AdminSectionKey>(initialSection);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [config, setConfig] = useState<any>(initialConfig);
  const [dashboard, setDashboard] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [products, setProducts] = useState<any[]>([]);
  const [inventory, setInventory] = useState<any>(null);
  const [fulfilment, setFulfilment] = useState<any>(null);
  const [returns, setReturns] = useState<any[]>([]);
  const [discounts, setDiscounts] = useState<any[]>([]);
  const [staffUsers, setStaffUsers] = useState<any[]>([]);
  const [rolePermissions, setRolePermissions] = useState<Record<string, Permission[]>>({});
  const [selectedConfigRole, setSelectedConfigRole] = useState<Role>("SUPPORT_AGENT");

  const can = (p: Permission) => user.permissions.includes(p);

  // Quick-create Product form
  const [newProd, setNewProd] = useState({
    name: "",
    slug: "",
    sku: "",
    shortDescription: "",
    basePriceDollars: "99.00",
    initialStock: "10",
    publicationStatus: "PUBLISHED",
  });

  // Inventory adjustment form
  const [adjItemId, setAdjItemId] = useState("");
  const [adjQty, setAdjQty] = useState("5");
  const [adjReason, setAdjReason] = useState("Restock received");
  const [adjType, setAdjType] = useState<"ADJUSTMENT" | "RECEIVE" | "DAMAGE">("RECEIVE");

  // New Discount form
  const [newDisc, setNewDisc] = useState({
    code: "",
    discountType: "PERCENTAGE",
    value: "15",
    minOrderDollars: "0",
  });

  // Support note modal state
  const [assistCustomer, setAssistCustomer] = useState<any | null>(null);
  const [assistTitle, setAssistTitle] = useState("Order Support Update");
  const [assistMessage, setAssistMessage] = useState("");

  const notify = (text: string) => {
    setToast(text);
    setTimeout(() => setToast(null), 4000);
  };

  const fetchJsonIfAllowed = async (allowed: boolean, url: string) => {
    if (!allowed) return null;
    const res = await fetch(url);
    if (res.status === 401) {
      router.push("/login?next=/admin");
      return null;
    }
    if (res.status === 403) return null;
    return res.ok ? res.json() : null;
  };

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        dashData,
        cfgData,
        ordData,
        custData,
        prodData,
        invData,
        fulData,
        retData,
        discData,
        staffData,
      ] = await Promise.all([
        fetchJsonIfAllowed(can("dashboard:view"), "/api/admin/dashboard"),
        fetchJsonIfAllowed(can("settings:read"), "/api/admin/settings"),
        fetchJsonIfAllowed(can("orders:read"), "/api/admin/orders"),
        fetchJsonIfAllowed(
          can("customers:read"),
          customerSearch
            ? `/api/admin/customers?q=${encodeURIComponent(customerSearch)}`
            : "/api/admin/customers"
        ),
        fetchJsonIfAllowed(can("products:read"), "/api/admin/products"),
        fetchJsonIfAllowed(can("inventory:read"), "/api/admin/inventory"),
        fetchJsonIfAllowed(can("fulfilment:read"), "/api/admin/fulfilment"),
        fetchJsonIfAllowed(can("returns:read"), "/api/admin/returns"),
        fetchJsonIfAllowed(can("discounts:read"), "/api/admin/discounts"),
        fetchJsonIfAllowed(can("staff:manage"), "/api/admin/staff"),
      ]);

      if (dashData) setDashboard(dashData);
      if (cfgData?.config) setConfig(cfgData.config);
      if (ordData?.orders) setOrders(ordData.orders);
      if (custData?.customers) setCustomers(custData.customers);
      if (prodData?.products) setProducts(prodData.products);
      if (invData) {
        setInventory(invData);
        if (invData.items?.[0] && !adjItemId) {
          setAdjItemId(invData.items[0].id);
        }
      }
      if (fulData) setFulfilment(fulData);
      if (retData?.returns) setReturns(retData.returns);
      if (discData?.discountCodes) setDiscounts(discData.discountCodes);
      if (staffData?.users) setStaffUsers(staffData.users);
      if (staffData?.rolePermissions) setRolePermissions(staffData.rolePermissions);
    } catch {
      setError("Failed to load workspace data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSelectSection = (next: AdminSectionKey) => {
    setSection(next);
    setMobileMenuOpen(false);
    const url = next === "dashboard" ? "/admin" : `/admin?section=${next}`;
    window.history.replaceState(null, "", url);
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newProd.name,
        slug:
          newProd.slug ||
          newProd.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        sku: newProd.sku,
        shortDescription: newProd.shortDescription || newProd.name,
        fullDescription: newProd.shortDescription || newProd.name,
        basePriceCents: Math.round(parseFloat(newProd.basePriceDollars) * 100),
        initialStock: parseInt(newProd.initialStock, 10) || 0,
        publicationStatus: newProd.publicationStatus,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      notify(`Created product ${data.product.name}`);
      setNewProd({
        name: "",
        slug: "",
        sku: "",
        shortDescription: "",
        basePriceDollars: "99.00",
        initialStock: "10",
        publicationStatus: "PUBLISHED",
      });
      loadAll();
    } else {
      alert(data.error || "Failed to create product");
    }
  };

  const toggleProductStatus = async (product: any) => {
    const next =
      product.publicationStatus === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    const res = await fetch(`/api/admin/products/${product.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ publicationStatus: next }),
    });
    if (res.ok) {
      notify(`Product ${product.name} is now ${next}`);
      loadAll();
    }
  };

  const handleAdjustInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inventoryItemId: adjItemId,
        adjustmentQty: parseInt(adjQty, 10),
        reason: adjReason,
        movementType: adjType,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      notify("Inventory adjusted and recorded in ledger.");
      loadAll();
    } else {
      alert(data.error || "Adjustment failed");
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    const reason = prompt("Cancellation reason:", "Cancelled by operations");
    if (!reason) return;
    const res = await fetch(`/api/admin/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", reason }),
    });
    const data = await res.json();
    if (res.ok) {
      notify("Order cancelled (stock & refund updated).");
      loadAll();
    } else {
      alert(data.error || "Could not cancel order");
    }
  };

  const handleUpdateShipment = async (
    shipmentId: string,
    status: string,
    promptTracking = false
  ) => {
    let trackingNumber: string | undefined;
    let carrierName: string | undefined;
    if (promptTracking) {
      carrierName = prompt("Carrier / Courier name:", "Manual Courier") || undefined;
      trackingNumber =
        prompt("Tracking number:", `TRK-${Date.now().toString().slice(-6)}`) ||
        undefined;
    }
    const res = await fetch("/api/admin/fulfilment", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        shipmentId,
        status,
        carrierName,
        trackingNumber,
      }),
    });
    if (res.ok) {
      notify(`Fulfilment updated to ${status}`);
      loadAll();
    }
  };

  const handleRetryShipment = async (
    shipmentId: string,
    fallbackToManual: boolean
  ) => {
    const res = await fetch("/api/admin/fulfilment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shipmentId, fallbackToManual }),
    });
    if (res.ok) {
      notify(
        fallbackToManual
          ? "Reassigned to manual fulfilment."
          : "Retried fulfilment provider."
      );
      loadAll();
    }
  };

  const handleReturnAction = async (payload: Record<string, unknown>) => {
    const res = await fetch("/api/admin/returns", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok) {
      notify("Return workflow updated.");
      loadAll();
    } else {
      alert(data.error || "Return action failed");
    }
  };

  const handleToggleSetting = async (key: string, value: unknown) => {
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [key]: value }),
    });
    if (res.ok) {
      notify(`Updated ${key}`);
      loadAll();
    }
  };

  const handleCreateDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/discounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: newDisc.code,
        discountType: newDisc.discountType,
        value: parseInt(newDisc.value, 10) || 0,
        minOrderCents: Math.round(parseFloat(newDisc.minOrderDollars) * 100),
      }),
    });
    if (res.ok) {
      notify("Discount code created.");
      setNewDisc({
        code: "",
        discountType: "PERCENTAGE",
        value: "15",
        minOrderDollars: "0",
      });
      loadAll();
    }
  };

  const handleSendSupportAssist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assistCustomer) return;
    const res = await fetch("/api/admin/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerId: assistCustomer.id,
        title: assistTitle,
        message: assistMessage,
        notifyCustomer: true,
      }),
    });
    if (res.ok) {
      notify(`Recorded support action & notified ${assistCustomer.fullName}`);
      setAssistCustomer(null);
      setAssistMessage("");
    }
  };

  const handleUpdateStaffRole = async (
    userId: string,
    role: Role,
    isActive: boolean
  ) => {
    const res = await fetch("/api/admin/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, role, isActive }),
    });
    const data = await res.json();
    if (res.ok) {
      notify(`Updated permissions for ${data.user.email}`);
      loadAll();
    } else {
      alert(data.error || "Could not update user role");
    }
  };

  const handleToggleRolePermission = (perm: Permission) => {
    const current = rolePermissions[selectedConfigRole] || [];
    const next = current.includes(perm)
      ? current.filter((p) => p !== perm)
      : [...current, perm];
    setRolePermissions({ ...rolePermissions, [selectedConfigRole]: next });
  };

  const handleSaveRolePermissions = async () => {
    const res = await fetch("/api/admin/staff", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: selectedConfigRole,
        permissions: rolePermissions[selectedConfigRole] || [],
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setRolePermissions(data.rolePermissions);
      notify(`Saved configurable permissions for ${getRoleLabel(selectedConfigRole)}`);
    } else {
      alert(data.error || "Failed to save role permissions");
    }
  };

  const navGroups = getAuthorizedAdminNavigation(user.role, config, user.permissions);
  const activeNavItem = navGroups
    .flatMap((g) => g.items)
    .find((i) => i.key === section);
  const currency = config?.defaultCurrency || "USD";

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="h-16 flex items-center justify-between px-5 border-b border-border">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-none bg-foreground text-white">
            <Package className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-bold tracking-tight text-foreground leading-none">
              CRaTe Admin
            </p>
            <p className="text-[11px] text-preorder font-semibold mt-0.5">
              {getRoleLabel(user.role)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden rounded-none p-1.5 text-muted-foreground hover:bg-secondary"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {navGroups.map((g) => (
          <div key={g.group}>
            <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {g.group}
            </p>
            <div className="mt-1.5 space-y-1">
              {g.items.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectSection(item.key)}
                  className={`w-full flex items-center gap-2.5 rounded-none px-3 py-2 text-sm font-medium transition ${
                    section === item.key
                      ? "bg-foreground text-white"
                      : "text-foreground hover:bg-secondary"
                  }`}
                >
                  {SECTION_ICONS[item.key]}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-border p-4 text-xs">
        <p className="font-semibold text-foreground truncate">{user.fullName}</p>
        <p className="text-muted-foreground truncate">{user.email}</p>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 w-full inline-flex items-center justify-center gap-1.5 rounded-none border border-border bg-white px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-background"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop Admin Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-border bg-white">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        {/* Dedicated Admin Topbar + Breadcrumbs */}
        <header className="sticky top-0 z-30 h-16 border-b border-border bg-white/95 backdrop-blur px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-none border border-border p-2 text-foreground hover:bg-secondary"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1.5 text-xs sm:text-sm truncate">
              <span className="text-muted-foreground font-medium">Workspace</span>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <span className="font-bold text-foreground truncate">
                {activeNavItem?.label || "Overview"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {toast && (
              <span className="hidden md:inline-block rounded-none bg-emerald-50 border border-stock/30 px-3 py-1 text-xs font-semibold text-stock">
                {toast}
              </span>
            )}
            <span className="hidden sm:inline-flex items-center rounded-none bg-amber-50 border border-preorder/30 px-2.5 py-0.5 text-xs font-semibold text-preorder">
              {getRoleLabel(user.role)}
            </span>
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 rounded-none border border-border bg-white px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-background"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {toast && (
            <div className="md:hidden rounded-none bg-emerald-50 border border-stock/30 px-4 py-2.5 text-xs font-semibold text-stock">
              {toast}
            </div>
          )}

          {error && (
            <div className="rounded-none bg-red-50 p-4 text-sm text-destructive border border-destructive/30">
              {error}
            </div>
          )}

          {loading && !dashboard && orders.length === 0 && customers.length === 0 && (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading workspace data...
            </div>
          )}

          {/* DASHBOARD */}
          {section === "dashboard" && dashboard && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-none border border-border bg-white p-4">
                  <p className="text-xs text-muted-foreground">Paid Revenue</p>
                  <p className="mt-1 text-xl font-bold text-foreground">
                    {formatMoney(dashboard.kpis.totalRevenueCents, currency)}
                  </p>
                </div>
                <div className="rounded-none border border-border bg-white p-4">
                  <p className="text-xs text-muted-foreground">Awaiting Fulfilment</p>
                  <p className="mt-1 text-xl font-bold text-preorder">
                    {dashboard.kpis.awaitingFulfilment}
                  </p>
                </div>
                <div className="rounded-none border border-border bg-white p-4">
                  <p className="text-xs text-muted-foreground">Low / Out of Stock</p>
                  <p className="mt-1 text-xl font-bold text-destructive">
                    {dashboard.inventorySummary.lowStockCount} /{" "}
                    {dashboard.inventorySummary.outOfStockCount}
                  </p>
                </div>
                <div className="rounded-none border border-border bg-white p-4">
                  <p className="text-xs text-muted-foreground">Stock Valuation</p>
                  <p className="mt-1 text-xl font-bold text-foreground">
                    {formatMoney(dashboard.inventorySummary.totalValuationCents, currency)}
                  </p>
                </div>
              </div>

              {dashboard.kpis.failedShipments > 0 && can("fulfilment:read") && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-none border border-destructive/30 bg-red-50 p-4 text-sm text-destructive">
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <AlertTriangle className="h-4 w-4" />
                    {dashboard.kpis.failedShipments} failed fulfilment task(s) require attention
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectSection("fulfilment")}
                    className="underline text-xs font-bold"
                  >
                    Inspect Queue
                  </button>
                </div>
              )}

              <div className="rounded-none border border-border bg-white p-5 overflow-x-auto">
                <h2 className="text-base font-bold text-foreground">
                  Sales by Product
                </h2>
                {dashboard.salesByProduct.length === 0 ? (
                  <p className="mt-3 text-xs text-muted-foreground">No paid orders yet.</p>
                ) : (
                  <table className="mt-3 w-full text-left text-sm">
                    <thead className="border-b border-border text-xs text-muted-foreground">
                      <tr>
                        <th className="py-2">Product</th>
                        <th className="py-2">SKU</th>
                        <th className="py-2">Units Sold</th>
                        <th className="py-2 text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {dashboard.salesByProduct.map((p: any) => (
                        <tr key={p.sku}>
                          <td className="py-2 font-medium">{p.productName}</td>
                          <td className="py-2 text-xs text-muted-foreground">{p.sku}</td>
                          <td className="py-2">{p.unitsSold}</td>
                          <td className="py-2 text-right font-semibold">
                            {formatMoney(p.revenueCents, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}

          {/* CUSTOMERS (Support Agent / Manager / Admin) */}
          {section === "customers" && can("customers:read") && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-foreground">
                    Customer Directory &amp; Support
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Look up customer accounts, inspect recent orders, and log recorded support actions.
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadAll();
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="search"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search name or email..."
                    className="rounded-none border border-border bg-white px-3 py-1.5 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-none bg-foreground px-3.5 py-1.5 text-xs font-semibold text-white"
                  >
                    Search
                  </button>
                </form>
              </div>

              {customers.length === 0 ? (
                <div className="rounded-none border border-border bg-white p-8 text-center text-sm text-muted-foreground">
                  No customer records matched your search.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {customers.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-none border border-border bg-white p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-bold text-foreground">{c.fullName}</p>
                          <p className="text-xs text-muted-foreground">
                            {c.email} {c.phone ? `· ${c.phone}` : ""}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {c._count.orders} orders · {c._count.returnRequests} returns · {c._count.addresses} saved addresses
                          </p>
                        </div>
                        {can("customers:assist") && (
                          <button
                            type="button"
                            onClick={() => setAssistCustomer(c)}
                            className="inline-flex items-center gap-1.5 rounded-none bg-foreground px-3 py-1.5 text-xs font-semibold text-white hover:bg-foreground/90"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            Log Assistance / Notify
                          </button>
                        )}
                      </div>

                      {c.orders?.length > 0 && (
                        <div className="border-t border-border pt-3 space-y-1.5 text-xs">
                          <p className="font-semibold text-foreground">Recent Orders</p>
                          {c.orders.map((o: any) => (
                            <div
                              key={o.id}
                              className="flex flex-wrap justify-between gap-2 text-muted-foreground"
                            >
                              <span className="font-mono font-semibold text-foreground">
                                {o.orderNumber}
                              </span>
                              <span>
                                {o.orderStatus} / {o.paymentStatus} / {o.fulfilmentStatus}
                              </span>
                              <span className="font-semibold text-foreground">
                                {formatMoney(o.totalCents, o.currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {assistCustomer && (
                <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
                  <form
                    onSubmit={handleSendSupportAssist}
                    className="w-full max-w-md rounded-none bg-white p-6 space-y-4 shadow-xl"
                  >
                    <h3 className="text-base font-bold text-foreground">
                      Support Assistance — {assistCustomer.fullName}
                    </h3>
                    <div>
                      <label className="block text-xs font-semibold text-foreground">
                        Subject
                      </label>
                      <input
                        required
                        value={assistTitle}
                        onChange={(e) => setAssistTitle(e.target.value)}
                        className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-foreground">
                        Message (logged to audit trail &amp; sent to customer)
                      </label>
                      <textarea
                        required
                        rows={3}
                        value={assistMessage}
                        onChange={(e) => setAssistMessage(e.target.value)}
                        className="mt-1 w-full rounded-none border border-border px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setAssistCustomer(null)}
                        className="rounded-none border border-border px-4 py-2 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="rounded-none bg-foreground px-4 py-2 text-xs font-semibold text-white"
                      >
                        Record &amp; Send
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* ORDERS */}
          {section === "orders" && can("orders:read") && (
            <div className="rounded-none border border-border bg-white overflow-x-auto">
              {orders.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  No orders placed yet.
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-background text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Order</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">States (Order / Pay / Fulfil)</th>
                      <th className="px-4 py-3">Total</th>
                      {can("orders:cancel") && <th className="px-4 py-3">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {orders.map((o) => (
                      <tr key={o.id}>
                        <td className="px-4 py-3 font-semibold">{o.orderNumber}</td>
                        <td className="px-4 py-3 text-xs">
                          <div>{o.customerName}</div>
                          <div className="text-muted-foreground">
                            {o.user?.email || o.guestEmail}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">{o.fulfilmentMethodName}</td>
                        <td className="px-4 py-3 text-[11px] font-semibold space-x-1">
                          <span className="rounded bg-secondary px-1.5 py-0.5">
                            {o.orderStatus}
                          </span>
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-stock">
                            {o.paymentStatus}
                          </span>
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 text-preorder">
                            {o.fulfilmentStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {formatMoney(o.totalCents, o.currency)}
                        </td>
                        {can("orders:cancel") && (
                          <td className="px-4 py-3">
                            {o.orderStatus !== "CANCELLED" &&
                              !["DISPATCHED", "DELIVERED", "COLLECTED"].includes(
                                o.fulfilmentStatus
                              ) && (
                                <button
                                  type="button"
                                  onClick={() => handleCancelOrder(o.id)}
                                  className="text-xs font-semibold text-destructive hover:underline"
                                >
                                  Cancel
                                </button>
                              )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* PRODUCTS */}
          {section === "products" && can("products:read") && (
            <div className="space-y-6">
              {can("products:manage") && (
                <form
                  onSubmit={handleCreateProduct}
                  className="rounded-none border border-border bg-white p-5 space-y-4"
                >
                  <h2 className="text-base font-bold text-foreground inline-flex items-center gap-1.5">
                    <Plus className="h-4 w-4" /> Create Physical Product
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      required
                      placeholder="Product Name"
                      value={newProd.name}
                      onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
                      className="rounded-none border border-border px-3 py-2 text-sm"
                    />
                    <input
                      required
                      placeholder="SKU (e.g. CRT-NEW-01)"
                      value={newProd.sku}
                      onChange={(e) => setNewProd({ ...newProd, sku: e.target.value })}
                      className="rounded-none border border-border px-3 py-2 text-sm"
                    />
                    <input
                      required
                      type="number"
                      step="0.01"
                      placeholder="Price (USD)"
                      value={newProd.basePriceDollars}
                      onChange={(e) =>
                        setNewProd({ ...newProd, basePriceDollars: e.target.value })
                      }
                      className="rounded-none border border-border px-3 py-2 text-sm"
                    />
                    <input
                      placeholder="Short Description"
                      value={newProd.shortDescription}
                      onChange={(e) =>
                        setNewProd({ ...newProd, shortDescription: e.target.value })
                      }
                      className="sm:col-span-2 rounded-none border border-border px-3 py-2 text-sm"
                    />
                    <input
                      type="number"
                      placeholder="Initial Stock"
                      value={newProd.initialStock}
                      onChange={(e) =>
                        setNewProd({ ...newProd, initialStock: e.target.value })
                      }
                      className="rounded-none border border-border px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-none bg-foreground px-4 py-2 text-xs font-semibold text-white"
                  >
                    Create Product
                  </button>
                </form>
              )}

              <div className="rounded-none border border-border bg-white overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-background text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Status</th>
                      {can("products:manage") && <th className="px-4 py-3">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {products.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-foreground">{p.name}</div>
                          <div className="text-xs text-muted-foreground">{p.sku}</div>
                        </td>
                        <td className="px-4 py-3 text-xs">{p.productType}</td>
                        <td className="px-4 py-3 font-medium">
                          {formatMoney(p.basePriceCents, p.currency)}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">
                          {p.publicationStatus}
                        </td>
                        {can("products:manage") && (
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => toggleProductStatus(p)}
                              className="text-xs font-semibold text-foreground underline"
                            >
                              {p.publicationStatus === "PUBLISHED"
                                ? "Unpublish"
                                : "Publish"}
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* INVENTORY */}
          {section === "inventory" && can("inventory:read") && inventory && (
            <div className="space-y-6">
              {can("inventory:adjust") && (
                <form
                  onSubmit={handleAdjustInventory}
                  className="rounded-none border border-border bg-white p-5 space-y-4"
                >
                  <h2 className="text-base font-bold text-foreground">
                    Record Stock Adjustment (Immutable Ledger)
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <select
                      value={adjItemId}
                      onChange={(e) => setAdjItemId(e.target.value)}
                      className="sm:col-span-2 rounded-none border border-border px-3 py-2 text-sm bg-white"
                    >
                      {inventory.items.map((item: any) => (
                        <option key={item.id} value={item.id}>
                          {item.product.name}
                          {item.variant ? ` — ${item.variant.title}` : ""} (Avail:{" "}
                          {item.availableQty})
                        </option>
                      ))}
                    </select>
                    <select
                      value={adjType}
                      onChange={(e) => setAdjType(e.target.value as any)}
                      className="rounded-none border border-border px-3 py-2 text-sm bg-white"
                    >
                      <option value="RECEIVE">Direct Receive Goods (no procurement)</option>
                      <option value="ADJUSTMENT">Manual Adjustment</option>
                      <option value="DAMAGE">Mark Damaged</option>
                    </select>
                    <input
                      type="number"
                      required
                      value={adjQty}
                      onChange={(e) => setAdjQty(e.target.value)}
                      className="rounded-none border border-border px-3 py-2 text-sm"
                    />
                    <input
                      required
                      placeholder="Reason for movement"
                      value={adjReason}
                      onChange={(e) => setAdjReason(e.target.value)}
                      className="sm:col-span-3 rounded-none border border-border px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="rounded-none bg-foreground px-4 py-2 text-xs font-semibold text-white"
                    >
                      Post Movement
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-none border border-border bg-white overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-background text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Item</th>
                      <th className="px-4 py-3">On Hand</th>
                      <th className="px-4 py-3">Reserved</th>
                      <th className="px-4 py-3">Damaged</th>
                      <th className="px-4 py-3">Available</th>
                      <th className="px-4 py-3">Sold</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {inventory.items.map((i: any) => (
                      <tr key={i.id}>
                        <td className="px-4 py-3">
                          <div className="font-semibold">{i.product.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {i.variant?.title || "Simple"} · {i.variant?.sku || i.product.sku}
                          </div>
                        </td>
                        <td className="px-4 py-3">{i.stockQty}</td>
                        <td className="px-4 py-3 text-preorder font-medium">
                          {i.reservedQty}
                        </td>
                        <td className="px-4 py-3 text-destructive">{i.damagedQty}</td>
                        <td className="px-4 py-3 font-bold">
                          <span
                            className={
                              i.isOutOfStock
                                ? "text-destructive"
                                : i.isLowStock
                                ? "text-amber-600"
                                : "text-stock"
                            }
                          >
                            {i.availableQty}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{i.soldQty}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-none border border-border bg-white p-5">
                <h3 className="text-sm font-bold text-foreground">
                  Recent Inventory Ledger Movements
                </h3>
                <div className="mt-3 space-y-2 text-xs">
                  {inventory.movements.slice(0, 15).map((m: any) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap justify-between border-b border-border pb-2"
                    >
                      <div>
                        <span className="font-bold text-foreground">
                          {m.movementType}
                        </span>{" "}
                        · {m.inventoryItem.product.name}{" "}
                        {m.inventoryItem.variant
                          ? `(${m.inventoryItem.variant.title})`
                          : ""}{" "}
                        — <span className="text-muted-foreground">{m.reason}</span>
                      </div>
                      <div className="text-muted-foreground">
                        {m.previousQty} &rarr; <strong>{m.resultingQty}</strong> (
                        {m.adjustmentQty >= 0
                          ? `+${m.adjustmentQty}`
                          : m.adjustmentQty}
                        )
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* FULFILMENT & COLLECTION */}
          {(section === "fulfilment" || section === "collection") &&
            can("fulfilment:read") &&
            fulfilment && (
              <div className="space-y-4">
                <h2 className="text-lg font-bold text-foreground">
                  {section === "collection"
                    ? "Collection Counter Management"
                    : "Fulfilment Queue & Shipments"}
                </h2>
                {fulfilment.shipments.filter((s: any) =>
                  section === "collection"
                    ? s.order.fulfilmentType === "COLLECTION"
                    : true
                ).length === 0 ? (
                  <div className="rounded-none border border-border bg-white p-8 text-center text-sm text-muted-foreground">
                    No fulfilment tasks in this queue.
                  </div>
                ) : (
                  fulfilment.shipments
                    .filter((s: any) =>
                      section === "collection"
                        ? s.order.fulfilmentType === "COLLECTION"
                        : true
                    )
                    .map((s: any) => (
                      <div
                        key={s.id}
                        className="rounded-none border border-border bg-white p-5 space-y-3"
                      >
                        <div className="flex flex-wrap justify-between items-start gap-2">
                          <div>
                            <p className="font-bold text-foreground">
                              {s.order.orderNumber} · {s.order.customerName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {s.order.fulfilmentType} ({s.order.fulfilmentMethodName}) · Provider:{" "}
                              <code className="font-mono">{s.providerKey}</code>
                            </p>
                            {s.trackingNumber && (
                              <p className="text-xs text-foreground mt-1">
                                Tracking: <strong>{s.trackingNumber}</strong> ({s.carrierName})
                              </p>
                            )}
                            {s.failureReason && (
                              <p className="text-xs text-destructive font-semibold mt-1">
                                Error: {s.failureReason}
                              </p>
                            )}
                          </div>
                          <span className="rounded-none bg-secondary px-3 py-1 text-xs font-bold text-foreground">
                            {s.status}
                          </span>
                        </div>

                        {can("fulfilment:manage") && (
                          <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
                            {s.status === "FAILED" && can("fulfilment:retry") ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleRetryShipment(s.id, false)}
                                  className="rounded-none bg-foreground px-3 py-1.5 text-xs font-semibold text-white"
                                >
                                  Retry Provider
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRetryShipment(s.id, true)}
                                  className="rounded-none border border-foreground px-3 py-1.5 text-xs font-semibold text-foreground"
                                >
                                  Switch to Manual Fulfilment
                                </button>
                              </>
                            ) : s.order.fulfilmentType === "COLLECTION" ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateShipment(s.id, "PREPARING")}
                                  className="rounded-none border border-border px-3 py-1.5 text-xs font-semibold"
                                >
                                  Mark Preparing
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateShipment(s.id, "READY_FOR_COLLECTION")
                                  }
                                  className="rounded-none bg-amber-500 px-3 py-1.5 text-xs font-semibold text-foreground"
                                >
                                  Ready for Collection
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateShipment(s.id, "COLLECTED")}
                                  className="rounded-none bg-stock px-3 py-1.5 text-xs font-semibold text-white"
                                >
                                  Confirm Collected
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateShipment(s.id, "PREPARING")}
                                  className="rounded-none border border-border px-3 py-1.5 text-xs font-semibold"
                                >
                                  Preparing
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateShipment(s.id, "READY_FOR_DISPATCH")
                                  }
                                  className="rounded-none border border-border px-3 py-1.5 text-xs font-semibold"
                                >
                                  Ready for Dispatch
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateShipment(s.id, "DISPATCHED", true)
                                  }
                                  className="rounded-none bg-foreground px-3 py-1.5 text-xs font-semibold text-white"
                                >
                                  Dispatch + Add Tracking
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateShipment(s.id, "DELIVERED")}
                                  className="rounded-none bg-stock px-3 py-1.5 text-xs font-semibold text-white"
                                >
                                  Mark Delivered
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                )}
              </div>
            )}

          {/* RETURNS */}
          {section === "returns" && can("returns:read") && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-foreground">
                Returns, Inspection &amp; Refunds
              </h2>
              {returns.length === 0 ? (
                <div className="rounded-none border border-border bg-white p-8 text-center text-sm text-muted-foreground">
                  No return requests submitted.
                </div>
              ) : (
                returns.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-none border border-border bg-white p-5 space-y-3"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-bold text-foreground">
                          {r.returnNumber} · Order {r.order?.orderNumber}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {r.requestType} · Reason: {r.reason}
                        </p>
                      </div>
                      <span className="rounded-none bg-amber-100 px-3 py-1 text-xs font-bold text-preorder">
                        {r.status}
                      </span>
                    </div>

                    <div className="space-y-2 border-t border-border pt-3">
                      {r.items.map((item: any) => (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs bg-background p-2.5 rounded-none"
                        >
                          <span>
                            {item.orderItem.productName} &times; {item.quantity} · Condition:{" "}
                            <strong>{item.condition}</strong> · Restock:{" "}
                            <strong>{item.restockDecision}</strong>
                          </span>
                          {item.restockDecision === "PENDING" && can("returns:inspect") && (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleReturnAction({
                                    action: "inspect",
                                    returnItemId: item.id,
                                    condition: "LIKE_NEW",
                                    restockDecision: "RESTOCKED",
                                  })
                                }
                                className="rounded bg-stock px-2.5 py-1 text-white font-semibold"
                              >
                                Approve &amp; Restock
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleReturnAction({
                                    action: "inspect",
                                    returnItemId: item.id,
                                    condition: "DAMAGED",
                                    restockDecision: "DAMAGED",
                                  })
                                }
                                className="rounded bg-destructive px-2.5 py-1 text-white font-semibold"
                              >
                                Quarantine Damaged
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2">
                      {r.status === "REQUESTED" && can("returns:review") && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleReturnAction({
                                action: "review",
                                returnRequestId: r.id,
                                decision: "APPROVED",
                              })
                            }
                            className="rounded-none bg-foreground px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Approve Return
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleReturnAction({
                                action: "review",
                                returnRequestId: r.id,
                                decision: "REJECTED",
                              })
                            }
                            className="rounded-none border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {["APPROVED", "RECEIVED", "INSPECTED"].includes(r.status) &&
                        can("returns:refund") && (
                          <button
                            type="button"
                            onClick={() =>
                              handleReturnAction({
                                action: "refund",
                                returnRequestId: r.id,
                              })
                            }
                            className="rounded-none bg-stock px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Process Refund via Payment Adapter
                          </button>
                        )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* DISCOUNTS */}
          {section === "discounts" && can("discounts:read") && (
            <div className="space-y-6">
              {can("discounts:manage") && (
                <form
                  onSubmit={handleCreateDiscount}
                  className="rounded-none border border-border bg-white p-5 grid grid-cols-1 sm:grid-cols-5 gap-3"
                >
                  <input
                    required
                    placeholder="CODE (e.g. SAVE15)"
                    value={newDisc.code}
                    onChange={(e) => setNewDisc({ ...newDisc, code: e.target.value })}
                    className="rounded-none border border-border px-3 py-2 text-sm"
                  />
                  <select
                    value={newDisc.discountType}
                    onChange={(e) =>
                      setNewDisc({ ...newDisc, discountType: e.target.value })
                    }
                    className="rounded-none border border-border px-3 py-2 text-sm bg-white"
                  >
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FIXED_AMOUNT">Fixed (cents)</option>
                    <option value="FREE_DELIVERY">Free Delivery</option>
                  </select>
                  <input
                    type="number"
                    value={newDisc.value}
                    onChange={(e) => setNewDisc({ ...newDisc, value: e.target.value })}
                    className="rounded-none border border-border px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Min Order ($)"
                    value={newDisc.minOrderDollars}
                    onChange={(e) =>
                      setNewDisc({ ...newDisc, minOrderDollars: e.target.value })
                    }
                    className="rounded-none border border-border px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-none bg-foreground px-4 py-2 text-xs font-semibold text-white"
                  >
                    Add Code
                  </button>
                </form>
              )}

              <div className="rounded-none border border-border bg-white overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-background text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Value</th>
                      <th className="px-4 py-3">Uses</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {discounts.map((d) => (
                      <tr key={d.id}>
                        <td className="px-4 py-3 font-mono font-bold">{d.code}</td>
                        <td className="px-4 py-3 text-xs">{d.discountType}</td>
                        <td className="px-4 py-3">{d.value}</td>
                        <td className="px-4 py-3">{d.usedCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SETTINGS */}
          {section === "settings" && can("settings:read") && config && (
            <div className="space-y-6">
              <div className="rounded-none border border-border bg-white p-6 space-y-4">
                <h2 className="text-lg font-bold text-foreground">
                  Operational Feature Toggles
                </h2>
                <p className="text-xs text-muted-foreground">
                  Disabling Collection or Exchanges dynamically updates storefront checkout and Admin navigation.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  {[
                    { key: "deliveryEnabled", label: "Delivery Fulfilment Enabled" },
                    { key: "collectionEnabled", label: "Click & Collect Enabled" },
                    { key: "guestCheckoutEnabled", label: "Guest Checkout Enabled" },
                    { key: "preordersEnabled", label: "Preorders Enabled" },
                    { key: "exchangesEnabled", label: "Exchanges Enabled" },
                  ].map((toggle) => (
                    <label
                      key={toggle.key}
                      className="flex items-center justify-between rounded-none border border-border p-3.5 text-sm"
                    >
                      <span className="font-medium text-foreground">
                        {toggle.label}
                      </span>
                      <input
                        type="checkbox"
                        disabled={!can("settings:manage")}
                        checked={Boolean(config[toggle.key])}
                        onChange={(e) =>
                          handleToggleSetting(toggle.key, e.target.checked)
                        }
                        className="h-4 w-4"
                      />
                    </label>
                  ))}
                </div>
              </div>

              {fulfilment?.providers && (
                <div className="rounded-none border border-border bg-white p-6 space-y-3">
                  <h2 className="text-lg font-bold text-foreground">
                    Fulfilment &amp; Payment Integrations Status
                  </h2>
                  <div className="divide-y divide-border text-sm">
                    {fulfilment.providers.map((p: any) => (
                      <div key={p.id} className="py-3 flex justify-between items-center">
                        <div>
                          <p className="font-semibold text-foreground">{p.name}</p>
                          <p className="text-xs text-muted-foreground">
                            Key: <code className="font-mono">{p.key}</code> · Type: {p.type}
                          </p>
                        </div>
                        <span
                          className={`rounded-none px-2.5 py-1 text-xs font-semibold ${
                            p.requiresCredentials
                              ? "bg-amber-100 text-preorder"
                              : "bg-emerald-100 text-stock"
                          }`}
                        >
                          {p.requiresCredentials
                            ? "Pending Decision / Credentials"
                            : "Active Ready"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STAFF & PERMISSIONS (Super Admin Only) */}
          {section === "staff" && can("staff:manage") && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  Staff &amp; Role Permissions
                </h2>
                <p className="text-xs text-muted-foreground">
                  Role assignments and configurable role permissions take effect immediately on all backend APIs and active sessions.
                </p>
              </div>

              <div className="rounded-none border border-border bg-white overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-background text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {staffUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-foreground">{u.fullName}</div>
                          <div className="text-xs text-muted-foreground">{u.email}</div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={u.role}
                            disabled={u.id === user.id}
                            onChange={(e) =>
                              handleUpdateStaffRole(
                                u.id,
                                e.target.value as Role,
                                u.isActive
                              )
                            }
                            className="rounded-none border border-border bg-white px-2.5 py-1.5 text-xs font-medium disabled:bg-secondary"
                          >
                            <option value="CUSTOMER">Customer</option>
                            <option value="SUPPORT_AGENT">Support Agent</option>
                            <option value="OPERATIONS_STAFF">Operations Staff</option>
                            <option value="MANAGER">Manager</option>
                            <option value="ADMIN">Administrator</option>
                            <option value="SUPER_ADMIN">Super Administrator</option>
                          </select>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            disabled={u.id === user.id}
                            onClick={() =>
                              handleUpdateStaffRole(u.id, u.role, !u.isActive)
                            }
                            className={`rounded-none px-2.5 py-1 text-xs font-semibold disabled:opacity-50 ${
                              u.isActive
                                ? "bg-emerald-50 text-stock"
                                : "bg-red-50 text-destructive"
                            }`}
                          >
                            {u.isActive ? "Active" : "Suspended"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Configurable Role Permission Matrix */}
              <div className="rounded-none border border-border bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-foreground">
                      Configure Role Permissions
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Customize exact backend &amp; navigation permissions per staff role.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={selectedConfigRole}
                      onChange={(e) => setSelectedConfigRole(e.target.value as Role)}
                      className="rounded-none border border-border bg-white px-3 py-1.5 text-xs font-semibold"
                    >
                      {CONFIGURABLE_STAFF_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {getRoleLabel(r)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleSaveRolePermissions}
                      className="rounded-none bg-foreground px-4 py-1.5 text-xs font-semibold text-white hover:bg-foreground/90"
                    >
                      Save Permissions
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2">
                  {ALL_PERMISSIONS.filter((p) => p.key !== "staff:manage").map((perm) => {
                    const checked = (rolePermissions[selectedConfigRole] || []).includes(
                      perm.key
                    );
                    return (
                      <label
                        key={perm.key}
                        className="flex items-center justify-between rounded-none border border-border px-3 py-2 text-xs cursor-pointer hover:bg-background"
                      >
                        <span className="font-medium text-foreground">{perm.label}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleRolePermission(perm.key)}
                          className="h-4 w-4"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* MINI-IMPORTATION & PROCUREMENT MODULES */}
          {[
            "importListings",
            "importRequests",
            "quotations",
            "importBatches",
            "suppliers",
            "purchaseOrders",
            "shipments",
            "importExpenses",
            "receiving",
          ].includes(section) && (
            <ImportationSections section={section} can={can} notify={notify} />
          )}

          {/* FINANCE, REPORTS & AUDIT MODULES */}
          {["finance", "reports", "audit"].includes(section) && (
            <FinanceAndReportsSections section={section} can={can} notify={notify} />
          )}
        </main>
      </div>
    </div>
  );
}
