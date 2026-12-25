import crypto from "crypto";

const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

/**
 * Simple in-memory sliding-window rate limiter for authentication & sensitive routes.
 * (Use Redis/Upstash in multi-instance production deployments.)
 */
export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = rateLimitStore.get(params.key);

  if (!entry || entry.resetAt <= now) {
    rateLimitStore.set(params.key, { count: 1, resetAt: now + params.windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (entry.count >= params.limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  entry.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Generates a short-lived HMAC token authorizing a guest to view a specific
 * order confirmation or import request without exposing sequential/predictable numbers.
 */
export function signResourceToken(resourceType: string, resourceRef: string): string {
  const secret = process.env.AUTH_SECRET || "crate-dev-secret";
  return crypto
    .createHmac("sha256", secret)
    .update(`${resourceType}:${resourceRef}`)
    .digest("hex")
    .slice(0, 32);
}

export function verifyResourceToken(
  resourceType: string,
  resourceRef: string,
  token: string | null | undefined
): boolean {
  if (!token) return false;
  const expected = signResourceToken(resourceType, resourceRef);
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, "utf8"),
      Buffer.from(token, "utf8")
    );
  } catch {
    return false;
  }
}

/**
 * Verifies an HMAC-SHA256 / SHA-512 webhook signature header using constant-time comparison.
 */
export function verifyWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
  secret: string;
  algorithm?: "sha256" | "sha512";
}): boolean {
  if (!params.signatureHeader || !params.secret) return false;
  const algo = params.algorithm || "sha256";
  const expected = crypto
    .createHmac(algo, params.secret)
    .update(params.rawBody)
    .digest("hex");
  const provided = params.signatureHeader.replace(/^sha(256|512)=/i, "").trim();
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, "hex"),
      Buffer.from(provided, "hex")
    );
  } catch {
    return false;
  }
}

export function isSimulationAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}
