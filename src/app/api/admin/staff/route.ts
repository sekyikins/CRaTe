import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-utils";
import {
  ALL_PERMISSIONS,
  type Permission,
  type Role,
} from "@/lib/permissions";
import {
  getConfigurableRolePermissions,
  updateRolePermissionsOverride,
} from "@/lib/permissions-store";

const updateStaffSchema = z.object({
  userId: z.string().min(1),
  role: z.enum([
    "CUSTOMER",
    "SUPPORT_AGENT",
    "OPERATIONS_STAFF",
    "MANAGER",
    "ADMIN",
    "SUPER_ADMIN",
  ]),
  isActive: z.boolean().optional(),
});

const updateRolePermissionsSchema = z.object({
  role: z.enum(["SUPPORT_AGENT", "OPERATIONS_STAFF", "MANAGER", "ADMIN"]),
  permissions: z.array(z.string()),
});

export async function GET() {
  try {
    await requirePermission("staff:manage");
    const [users, rolePermissions] = await Promise.all([
      prisma.user.findMany({
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
        orderBy: [{ role: "asc" }, { createdAt: "desc" }],
      }),
      getConfigurableRolePermissions(),
    ]);
    return NextResponse.json({
      users,
      rolePermissions,
      allPermissions: ALL_PERMISSIONS,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requirePermission("staff:manage");
    const body = updateStaffSchema.parse(await request.json());

    if (body.userId === actor.id && body.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "You cannot demote your own Super Administrator account" },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: body.userId },
      data: {
        role: body.role,
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: actor.id,
        actorEmail: actor.email,
        action: "USER_ROLE_UPDATED",
        entityType: "User",
        entityId: updated.id,
        detailsJson: JSON.stringify({
          role: updated.role,
          isActive: updated.isActive,
        }),
      },
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: Request) {
  try {
    const actor = await requirePermission("staff:manage");
    const body = updateRolePermissionsSchema.parse(await request.json());

    const rolePermissions = await updateRolePermissionsOverride({
      role: body.role as Role,
      permissions: body.permissions as Permission[],
      actorId: actor.id,
      actorEmail: actor.email,
    });

    return NextResponse.json({ rolePermissions });
  } catch (err) {
    return handleApiError(err);
  }
}
