import crypto from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "./prisma";
import {
  isStaffRole,
  type Permission,
  type Role,
} from "./permissions";
import { getEffectivePermissionsForRole } from "./permissions-store";

export const SESSION_COOKIE_NAME = "crate_session";
export const GUEST_CART_COOKIE_NAME = "crate_guest_cart";
const SESSION_TTL_DAYS = 14;

export type UserRole = Role;

export function isAdminRole(role: string): boolean {
  return isStaffRole(role);
}

export function hashToken(rawToken: string): string {
  const secret = process.env.AUTH_SECRET || "crate-dev-secret";
  return crypto
    .createHmac("sha256", secret)
    .update(rawToken)
    .digest("hex");
}

export function generateSecureToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSession(userId: string): Promise<{
  token: string;
  expiresAt: Date;
}> {
  const token = generateSecureToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(
    Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000
  );

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    await prisma.session
      .deleteMany({ where: { tokenHash: hashToken(token) } })
      .catch(() => {});
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    const session = await prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            phone: true,
            role: true,
            isActive: true,
            createdAt: true,
          },
        },
      },
    });

    if (!session || session.expiresAt < new Date() || !session.user.isActive) {
      return null;
    }

    return session.user;
  } catch {
    return null;
  }
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError("Authentication required", 401);
  }
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (!isAdminRole(user.role)) {
    throw new AuthError("Administrator access required", 403);
  }
  return user;
}

export async function requirePermission(permission: Permission) {
  const user = await requireUser();
  const effective = await getEffectivePermissionsForRole(user.role);
  if (!effective.includes(permission)) {
    throw new AuthError(`Missing required permission: ${permission}`, 403);
  }
  return user;
}

export async function requireAnyPermission(permissions: Permission[]) {
  const user = await requireUser();
  const effective = await getEffectivePermissionsForRole(user.role);
  if (!permissions.some((p) => effective.includes(p))) {
    throw new AuthError("Insufficient permissions for this action", 403);
  }
  return user;
}

export async function getOrCreateGuestCartToken(): Promise<string> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(GUEST_CART_COOKIE_NAME)?.value;
  if (existing) return existing;

  const token = generateSecureToken();
  cookieStore.set(GUEST_CART_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return token;
}

export async function getGuestCartToken(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    return cookieStore.get(GUEST_CART_COOKIE_NAME)?.value ?? null;
  } catch {
    return null;
  }
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}
