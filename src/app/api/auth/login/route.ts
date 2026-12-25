import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  createSession,
  getGuestCartToken,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { getOrCreateCart } from "@/lib/services/cart";
import { handleApiError } from "@/lib/api-utils";
import {
  getDefaultWorkspacePath,
  normalizeRole,
} from "@/lib/permissions";
import { getEffectivePermissionsForRole } from "@/lib/permissions-store";
import { checkRateLimit } from "@/lib/security";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for") || "local";
    const limit = checkRateLimit({
      key: `login:${ip}`,
      limit: 25,
      windowMs: 15 * 60 * 1000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
      );
    }
    const body = loginSchema.parse(await request.json());
    const email = body.email.trim().toLowerCase();

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(body.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const session = await createSession(user.id);
    await setSessionCookie(session.token, session.expiresAt);

    // Merge guest cart into customer cart if present
    const guestToken = await getGuestCartToken();
    if (guestToken) {
      await getOrCreateCart({ userId: user.id, guestToken }).catch(() => {});
    }

    const normalizedRole = normalizeRole(user.role);
    const permissions = await getEffectivePermissionsForRole(normalizedRole);
    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: normalizedRole,
        permissions,
        defaultWorkspacePath: getDefaultWorkspacePath(normalizedRole),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
