export const GHANA_TIMEZONE = "Africa/Accra";
export const DEFAULT_COUNTRY_CODE = "GH";

export const GHANA_REGIONS = [
  "Greater Accra",
  "Ashanti",
  "Western",
  "Central",
  "Eastern",
  "Northern",
  "Volta",
  "Bono",
  "Bono East",
  "Ahafo",
  "Upper East",
  "Upper West",
  "Western North",
  "Oti",
  "Savannah",
  "North East",
];

/**
 * Validates and normalizes Ghanaian phone numbers:
 * Accepts +233XXXXXXXXX, 233XXXXXXXXX, or 0XXXXXXXXX (9 national digits after 0 / +233).
 */
export function normalizeGhanaPhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-().]/g, "");
  if (/^\+233[235]\d{8}$/.test(cleaned)) return cleaned;
  if (/^233[235]\d{8}$/.test(cleaned)) return `+${cleaned}`;
  if (/^0[235]\d{8}$/.test(cleaned)) return `+233${cleaned.slice(1)}`;
  return null;
}

export function isValidGhanaPhone(raw: string): boolean {
  return normalizeGhanaPhone(raw) !== null;
}

/**
 * Formats UTC timestamps for business display in Africa/Accra timezone.
 */
export function formatBusinessDate(
  input: Date | string | null | undefined,
  includeTime = false
): string {
  if (!input) return "—";
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GH", {
    timeZone: GHANA_TIMEZONE,
    year: "numeric",
    month: "short",
    day: "numeric",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(d);
}

/**
 * Validates externally supplied HTTP/HTTPS URLs.
 * Rejects javascript:, data:, file:, localhost, and private IP ranges to prevent SSRF / XSS.
 */
export function validateSafeExternalUrl(raw: string): string | null {
  try {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const url = new URL(trimmed);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith(".local")
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
