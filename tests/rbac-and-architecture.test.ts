import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  canAccessAdminSection,
  getAuthorizedAdminNavigation,
  getDefaultWorkspacePath,
  hasPermission,
  isStaffRole,
  normalizeRole,
} from "@/lib/permissions";
import {
  getEffectivePermissionsForRole,
  updateRolePermissionsOverride,
} from "@/lib/permissions-store";

const srcApp = path.resolve(__dirname, "../src/app");
const srcComponents = path.resolve(__dirname, "../src/components");

describe("CRaTe Mandatory 4-Route-Group Separation & Layout Invariants", () => {
  it("Uses the exact 4 mandatory route groups with no legacy group directories", () => {
    expect(fs.existsSync(path.join(srcApp, "(storefront)/layout.tsx"))).toBe(true);
    expect(fs.existsSync(path.join(srcApp, "(authentication)/layout.tsx"))).toBe(true);
    expect(fs.existsSync(path.join(srcApp, "(customer-account)/layout.tsx"))).toBe(true);
    expect(fs.existsSync(path.join(srcApp, "(staff-portal)/layout.tsx"))).toBe(true);

    expect(fs.existsSync(path.join(srcApp, "(auth)"))).toBe(false);
    expect(fs.existsSync(path.join(srcApp, "(customer)"))).toBe(false);
    expect(fs.existsSync(path.join(srcApp, "(admin)"))).toBe(false);
  });

  it("Root layout contains only global infrastructure (no Navbar or Footer)", () => {
    const rootLayout = fs.readFileSync(path.join(srcApp, "layout.tsx"), "utf8");
    expect(rootLayout).not.toContain("Navbar");
    expect(rootLayout).not.toContain("Footer");
  });

  it("Storefront layout owns public Navbar and Footer", () => {
    const storefrontLayout = fs.readFileSync(
      path.join(srcApp, "(storefront)/layout.tsx"),
      "utf8"
    );
    expect(storefrontLayout).toContain("Navbar");
    expect(storefrontLayout).toContain("Footer");
  });

  it("Authentication layout is isolated (no Navbar or Footer)", () => {
    const authLayout = fs.readFileSync(
      path.join(srcApp, "(authentication)/layout.tsx"),
      "utf8"
    );
    expect(authLayout).not.toContain("Navbar");
    expect(authLayout).not.toContain("Footer");
  });

  it("Staff portal layout and workspace never import storefront Navbar or Footer and enforce server auth", () => {
    const staffLayout = fs.readFileSync(
      path.join(srcApp, "(staff-portal)/layout.tsx"),
      "utf8"
    );
    const staffClient = fs.readFileSync(
      path.join(srcComponents, "AdminWorkspaceClient.tsx"),
      "utf8"
    );
    expect(staffLayout).not.toContain("Navbar");
    expect(staffLayout).not.toContain("Footer");
    expect(staffLayout).toContain('redirect("/login?next=/admin")');
    expect(staffLayout).toContain('redirect("/access-denied?from=/admin")');
    expect(staffClient).not.toContain("Footer");
    expect(staffClient).not.toContain("Navbar");
  });

  it("Customer account layout enforces auth redirect and does not inherit storefront Footer or Navbar", () => {
    const customerLayout = fs.readFileSync(
      path.join(srcApp, "(customer-account)/layout.tsx"),
      "utf8"
    );
    expect(customerLayout).not.toContain("Footer");
    expect(customerLayout).not.toContain("Navbar");
    expect(customerLayout).toContain('redirect("/login?next=/account")');
  });
});

describe("CRaTe Role-Based & Configurable Permissions Matrix", () => {
  it("Maps legacy STAFF role cleanly to OPERATIONS_STAFF", () => {
    expect(normalizeRole("STAFF")).toBe("OPERATIONS_STAFF");
    expect(isStaffRole("STAFF")).toBe(true);
    expect(isStaffRole("CUSTOMER")).toBe(false);
  });

  it("Routes each role to its authorized default workspace", () => {
    expect(getDefaultWorkspacePath("CUSTOMER")).toBe("/account");
    expect(getDefaultWorkspacePath("SUPPORT_AGENT")).toBe("/admin?section=customers");
    expect(getDefaultWorkspacePath("OPERATIONS_STAFF")).toBe("/admin?section=fulfilment");
    expect(getDefaultWorkspacePath("MANAGER")).toBe("/admin");
    expect(getDefaultWorkspacePath("ADMIN")).toBe("/admin");
    expect(getDefaultWorkspacePath("SUPER_ADMIN")).toBe("/admin");
  });

  it("Restricts CUSTOMER to zero administrative permissions and modules", () => {
    expect(getAuthorizedAdminNavigation("CUSTOMER")).toHaveLength(0);
    expect(hasPermission("CUSTOMER", "orders:read")).toBe(false);
    expect(hasPermission("CUSTOMER", "settings:manage")).toBe(false);
  });

  it("Scopes SUPPORT_AGENT, OPERATIONS_STAFF, MANAGER, ADMIN, and SUPER_ADMIN defaults accurately", () => {
    const supportKeys = getAuthorizedAdminNavigation("SUPPORT_AGENT").flatMap((g) =>
      g.items.map((i) => i.key)
    );
    expect(supportKeys).toContain("orders");
    expect(supportKeys).toContain("customers");
    expect(supportKeys).toContain("importRequests");
    expect(supportKeys).toContain("quotations");
    expect(supportKeys).toContain("returns");
    expect(supportKeys).not.toContain("finance");
    expect(supportKeys).not.toContain("settings");

    const opsWithoutCollection = getAuthorizedAdminNavigation("OPERATIONS_STAFF", {
      collectionEnabled: false,
    }).flatMap((g) => g.items.map((i) => i.key));
    expect(opsWithoutCollection).not.toContain("collection");
    expect(opsWithoutCollection).toContain("receiving");
    expect(opsWithoutCollection).toContain("shipments");

    expect(hasPermission("MANAGER", "returns:refund")).toBe(true);
    expect(hasPermission("MANAGER", "settings:manage")).toBe(false);
    expect(hasPermission("ADMIN", "finance:manage")).toBe(true);
    expect(hasPermission("ADMIN", "settings:manage")).toBe(true);
    expect(hasPermission("ADMIN", "staff:manage")).toBe(false);
    expect(hasPermission("SUPER_ADMIN", "staff:manage")).toBe(true);
  });

  it("Persists configurable staff role permissions in DB and updates effective permissions & navigation immediately", async () => {
    // Grant SUPPORT_AGENT temporary access to inventory:read and revoke returns:review
    await updateRolePermissionsOverride({
      role: "SUPPORT_AGENT",
      permissions: ["customers:read", "customers:assist", "orders:read", "inventory:read"],
    });

    const effective = await getEffectivePermissionsForRole("SUPPORT_AGENT");
    expect(effective).toContain("inventory:read");
    expect(effective).not.toContain("returns:review");

    const dynamicNav = getAuthorizedAdminNavigation(
      "SUPPORT_AGENT",
      { collectionEnabled: true },
      effective
    ).flatMap((g) => g.items.map((i) => i.key));
    expect(dynamicNav).toContain("inventory");
    expect(dynamicNav).not.toContain("returns");
    expect(
      canAccessAdminSection("SUPPORT_AGENT", "inventory", null, effective)
    ).toBe(true);

    // Restore default SUPPORT_AGENT permissions
    await updateRolePermissionsOverride({
      role: "SUPPORT_AGENT",
      permissions: [
        "customers:read",
        "customers:assist",
        "orders:read",
        "returns:read",
        "returns:review",
      ],
    });
  });
});
