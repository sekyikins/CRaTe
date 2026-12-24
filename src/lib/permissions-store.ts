import { prisma } from "./prisma";
import {
  ALL_PERMISSIONS,
  CONFIGURABLE_STAFF_ROLES,
  normalizeRole,
  ROLE_PERMISSIONS,
  type Permission,
  type Role,
} from "./permissions";

const ROLE_PERMISSIONS_SETTING_KEY = "rolePermissions";
const VALID_PERMISSION_SET = new Set<string>(ALL_PERMISSIONS.map((p) => p.key));

export async function getConfigurableRolePermissions(): Promise<
  Record<Role, Permission[]>
> {
  const row = await prisma.storeSetting.findUnique({
    where: { key: ROLE_PERMISSIONS_SETTING_KEY },
  });

  const merged: Record<Role, Permission[]> = {
    CUSTOMER: [],
    SUPPORT_AGENT: [...ROLE_PERMISSIONS.SUPPORT_AGENT],
    OPERATIONS_STAFF: [...ROLE_PERMISSIONS.OPERATIONS_STAFF],
    MANAGER: [...ROLE_PERMISSIONS.MANAGER],
    ADMIN: [...ROLE_PERMISSIONS.ADMIN],
    SUPER_ADMIN: [...ROLE_PERMISSIONS.SUPER_ADMIN],
  };

  if (row) {
    try {
      const overrides = JSON.parse(row.valueJson) as Partial<
        Record<Role, string[]>
      >;
      for (const role of CONFIGURABLE_STAFF_ROLES) {
        const list = overrides[role];
        if (Array.isArray(list)) {
          merged[role] = list.filter((p): p is Permission =>
            VALID_PERMISSION_SET.has(p)
          );
        }
      }
    } catch {
      // Fallback safely to default permissions
    }
  }

  return merged;
}

export async function getEffectivePermissionsForRole(
  role: string | null | undefined
): Promise<Permission[]> {
  const normalized = normalizeRole(role);
  if (normalized === "CUSTOMER") return [];
  if (normalized === "SUPER_ADMIN") return [...ROLE_PERMISSIONS.SUPER_ADMIN];
  const all = await getConfigurableRolePermissions();
  return all[normalized] ?? [];
}

export async function updateRolePermissionsOverride(params: {
  role: Role;
  permissions: Permission[];
  actorId?: string | null;
  actorEmail?: string | null;
}): Promise<Record<Role, Permission[]>> {
  if (!CONFIGURABLE_STAFF_ROLES.includes(params.role)) {
    throw new Error(
      `Role ${params.role} permissions cannot be modified (only SUPPORT_AGENT, OPERATIONS_STAFF, MANAGER, ADMIN are configurable)`
    );
  }

  const sanitized = Array.from(
    new Set(
      params.permissions.filter((p): p is Permission =>
        VALID_PERMISSION_SET.has(p)
      )
    )
  );

  const current = await getConfigurableRolePermissions();
  const nextOverrides: Partial<Record<Role, Permission[]>> = {};
  for (const r of CONFIGURABLE_STAFF_ROLES) {
    nextOverrides[r] = r === params.role ? sanitized : current[r];
  }

  await prisma.$transaction(async (tx) => {
    await tx.storeSetting.upsert({
      where: { key: ROLE_PERMISSIONS_SETTING_KEY },
      create: {
        key: ROLE_PERMISSIONS_SETTING_KEY,
        valueJson: JSON.stringify(nextOverrides),
      },
      update: {
        valueJson: JSON.stringify(nextOverrides),
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: params.actorId ?? null,
        actorEmail: params.actorEmail ?? null,
        action: "ROLE_PERMISSIONS_UPDATED",
        entityType: "StoreSetting",
        entityId: params.role,
        detailsJson: JSON.stringify({
          role: params.role,
          permissions: sanitized,
        }),
      },
    });
  });

  return getConfigurableRolePermissions();
}
