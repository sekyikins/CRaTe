export type Role =
  | "CUSTOMER"
  | "SUPPORT_AGENT"
  | "OPERATIONS_STAFF"
  | "MANAGER"
  | "ADMIN"
  | "SUPER_ADMIN";

export type Permission =
  | "dashboard:view"
  | "orders:read"
  | "orders:manage"
  | "orders:cancel"
  | "customers:read"
  | "customers:assist"
  | "products:read"
  | "products:manage"
  | "inventory:read"
  | "inventory:adjust"
  | "fulfilment:read"
  | "fulfilment:manage"
  | "fulfilment:retry"
  | "returns:read"
  | "returns:review"
  | "returns:inspect"
  | "returns:refund"
  | "discounts:read"
  | "discounts:manage"
  | "payments:read"
  | "reports:view"
  | "settings:read"
  | "settings:manage"
  | "staff:manage";

export type AdminSectionKey =
  | "dashboard"
  | "orders"
  | "customers"
  | "products"
  | "inventory"
  | "fulfilment"
  | "collection"
  | "returns"
  | "discounts"
  | "settings"
  | "staff";

export const ALL_PERMISSIONS: Array<{ key: Permission; label: string }> = [
  { key: "dashboard:view", label: "Dashboard View" },
  { key: "orders:read", label: "Orders: Read" },
  { key: "orders:manage", label: "Orders: Manage" },
  { key: "orders:cancel", label: "Orders: Cancel" },
  { key: "customers:read", label: "Customers: Read" },
  { key: "customers:assist", label: "Customers: Assist" },
  { key: "products:read", label: "Products: Read" },
  { key: "products:manage", label: "Products: Manage" },
  { key: "inventory:read", label: "Inventory: Read" },
  { key: "inventory:adjust", label: "Inventory: Adjust" },
  { key: "fulfilment:read", label: "Fulfilment: Read" },
  { key: "fulfilment:manage", label: "Fulfilment: Manage" },
  { key: "fulfilment:retry", label: "Fulfilment: Retry" },
  { key: "returns:read", label: "Returns: Read" },
  { key: "returns:review", label: "Returns: Review" },
  { key: "returns:inspect", label: "Returns: Inspect" },
  { key: "returns:refund", label: "Returns: Refund" },
  { key: "discounts:read", label: "Discounts: Read" },
  { key: "discounts:manage", label: "Discounts: Manage" },
  { key: "payments:read", label: "Payments: Read" },
  { key: "reports:view", label: "Reports: View" },
  { key: "settings:read", label: "Settings: Read" },
  { key: "settings:manage", label: "Settings: Manage" },
  { key: "staff:manage", label: "Staff & Permissions" },
];

export const CONFIGURABLE_STAFF_ROLES: Role[] = [
  "SUPPORT_AGENT",
  "OPERATIONS_STAFF",
  "MANAGER",
  "ADMIN",
];

export function normalizeRole(role: string | null | undefined): Role {
  if (!role) return "CUSTOMER";
  const upper = role.toUpperCase();
  if (upper === "STAFF") return "OPERATIONS_STAFF";
  if (
    upper === "CUSTOMER" ||
    upper === "SUPPORT_AGENT" ||
    upper === "OPERATIONS_STAFF" ||
    upper === "MANAGER" ||
    upper === "ADMIN" ||
    upper === "SUPER_ADMIN"
  ) {
    return upper as Role;
  }
  return "CUSTOMER";
}

export const ROLE_LABELS: Record<Role, string> = {
  CUSTOMER: "Customer",
  SUPPORT_AGENT: "Support Agent",
  OPERATIONS_STAFF: "Operations Staff",
  MANAGER: "Manager",
  ADMIN: "Administrator",
  SUPER_ADMIN: "Super Administrator",
};

export function getRoleLabel(role: string | null | undefined): string {
  return ROLE_LABELS[normalizeRole(role)];
}

const SUPPORT_PERMS: Permission[] = [
  "customers:read",
  "customers:assist",
  "orders:read",
  "returns:read",
  "returns:review",
];

const OPERATIONS_PERMS: Permission[] = [
  "dashboard:view",
  "orders:read",
  "orders:manage",
  "inventory:read",
  "inventory:adjust",
  "fulfilment:read",
  "fulfilment:manage",
  "fulfilment:retry",
  "returns:read",
  "returns:inspect",
];

const MANAGER_PERMS: Permission[] = Array.from(
  new Set<Permission>([
    ...SUPPORT_PERMS,
    ...OPERATIONS_PERMS,
    "orders:cancel",
    "products:read",
    "products:manage",
    "returns:refund",
    "discounts:read",
    "discounts:manage",
    "payments:read",
    "reports:view",
  ])
);

const ADMIN_PERMS: Permission[] = Array.from(
  new Set<Permission>([...MANAGER_PERMS, "settings:read", "settings:manage"])
);

const SUPER_ADMIN_PERMS: Permission[] = Array.from(
  new Set<Permission>([...ADMIN_PERMS, "staff:manage"])
);

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  CUSTOMER: [],
  SUPPORT_AGENT: SUPPORT_PERMS,
  OPERATIONS_STAFF: OPERATIONS_PERMS,
  MANAGER: MANAGER_PERMS,
  ADMIN: ADMIN_PERMS,
  SUPER_ADMIN: SUPER_ADMIN_PERMS,
};

export function isStaffRole(role: string | null | undefined): boolean {
  return normalizeRole(role) !== "CUSTOMER";
}

export function getPermissionsForRole(role: string | null | undefined): Permission[] {
  return ROLE_PERMISSIONS[normalizeRole(role)];
}

export function hasPermission(
  role: string | null | undefined,
  permission: Permission
): boolean {
  return getPermissionsForRole(role).includes(permission);
}

export function hasAnyPermission(
  role: string | null | undefined,
  permissions: Permission[]
): boolean {
  const granted = getPermissionsForRole(role);
  return permissions.some((p) => granted.includes(p));
}

export function getDefaultAdminSection(role: string | null | undefined): AdminSectionKey {
  const normalized = normalizeRole(role);
  if (normalized === "SUPPORT_AGENT") return "customers";
  if (normalized === "OPERATIONS_STAFF") return "fulfilment";
  return "dashboard";
}

export function getDefaultWorkspacePath(role: string | null | undefined): string {
  const normalized = normalizeRole(role);
  if (normalized === "CUSTOMER") return "/account";
  const section = getDefaultAdminSection(normalized);
  return section === "dashboard" ? "/admin" : `/admin?section=${section}`;
}

export interface AdminNavItemDef {
  key: AdminSectionKey;
  label: string;
  requiredPermission: Permission;
  requiresConfigFlag?: "collectionEnabled";
}

export interface AdminNavGroupDef {
  group: string;
  items: AdminNavItemDef[];
}

export function getAuthorizedAdminNavigation(
  role: string | null | undefined,
  config?: { collectionEnabled?: boolean; exchangesEnabled?: boolean } | null,
  effectivePermissions?: Permission[]
): AdminNavGroupDef[] {
  const granted = effectivePermissions ?? getPermissionsForRole(role);
  const allows = (p: Permission) => granted.includes(p);

  const allGroups: AdminNavGroupDef[] = [
    {
      group: "Overview",
      items: [
        {
          key: "dashboard",
          label: allows("reports:view")
            ? "Dashboard & Reports"
            : "Operations Overview",
          requiredPermission: "dashboard:view",
        },
      ],
    },
    {
      group: "Commerce & Support",
      items: [
        { key: "orders", label: "Orders", requiredPermission: "orders:read" },
        { key: "customers", label: "Customers", requiredPermission: "customers:read" },
        { key: "products", label: "Products", requiredPermission: "products:read" },
        { key: "inventory", label: "Inventory & Ledger", requiredPermission: "inventory:read" },
        { key: "discounts", label: "Discounts & Promos", requiredPermission: "discounts:read" },
      ],
    },
    {
      group: "Fulfilment & Returns",
      items: [
        { key: "fulfilment", label: "Fulfilment Queue", requiredPermission: "fulfilment:read" },
        {
          key: "collection",
          label: "Collection Counter",
          requiredPermission: "fulfilment:read",
          requiresConfigFlag: "collectionEnabled",
        },
        {
          key: "returns",
          label: config?.exchangesEnabled ? "Returns & Exchanges" : "Return Requests",
          requiredPermission: "returns:read",
        },
      ],
    },
    {
      group: "System",
      items: [
        { key: "settings", label: "Configuration & Integrations", requiredPermission: "settings:read" },
        { key: "staff", label: "Staff & Permissions", requiredPermission: "staff:manage" },
      ],
    },
  ];

  return allGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (!allows(item.requiredPermission)) return false;
        if (item.requiresConfigFlag === "collectionEnabled" && !config?.collectionEnabled) {
          return false;
        }
        return true;
      }),
    }))
    .filter((g) => g.items.length > 0);
}

export function canAccessAdminSection(
  role: string | null | undefined,
  section: AdminSectionKey,
  config?: { collectionEnabled?: boolean; exchangesEnabled?: boolean } | null,
  effectivePermissions?: Permission[]
): boolean {
  const nav = getAuthorizedAdminNavigation(role, config, effectivePermissions);
  return nav.some((g) => g.items.some((i) => i.key === section));
}
