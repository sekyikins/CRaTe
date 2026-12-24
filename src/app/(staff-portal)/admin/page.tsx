import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getStoreConfig } from "@/lib/config";
import {
  canAccessAdminSection,
  getAuthorizedAdminNavigation,
  getDefaultAdminSection,
  isStaffRole,
  normalizeRole,
  type AdminSectionKey,
} from "@/lib/permissions";
import { getEffectivePermissionsForRole } from "@/lib/permissions-store";
import { AdminWorkspaceClient } from "@/components/AdminWorkspaceClient";

export const dynamic = "force-dynamic";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const [user, config, params] = await Promise.all([
    getCurrentUser(),
    getStoreConfig(),
    searchParams,
  ]);

  if (!user) {
    redirect("/login?next=/admin");
  }
  if (!isStaffRole(user.role)) {
    redirect("/access-denied?from=/admin");
  }

  const role = normalizeRole(user.role);
  const permissions = await getEffectivePermissionsForRole(role);
  const requested = params.section as AdminSectionKey | undefined;
  const nav = getAuthorizedAdminNavigation(role, config, permissions);
  const fallbackSection =
    canAccessAdminSection(role, getDefaultAdminSection(role), config, permissions)
      ? getDefaultAdminSection(role)
      : nav[0]?.items[0]?.key || "dashboard";
  const initialSection =
    requested && canAccessAdminSection(role, requested, config, permissions)
      ? requested
      : fallbackSection;

  return (
    <AdminWorkspaceClient
      user={{
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role,
        permissions,
      }}
      initialConfig={config}
      initialSection={initialSection}
    />
  );
}
