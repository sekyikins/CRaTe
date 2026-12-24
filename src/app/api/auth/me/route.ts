import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  getDefaultWorkspacePath,
  normalizeRole,
} from "@/lib/permissions";
import { getEffectivePermissionsForRole } from "@/lib/permissions-store";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null });
  }
  const role = normalizeRole(user.role);
  const permissions = await getEffectivePermissionsForRole(role);
  return NextResponse.json({
    user: {
      ...user,
      role,
      permissions,
      defaultWorkspacePath: getDefaultWorkspacePath(role),
    },
  });
}
