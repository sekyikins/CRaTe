export const DEFAULT_CURRENCY = process.env.DEFAULT_CURRENCY || "GHS";
export const EXCHANGE_RATE_SCALE = 10000;

export function formatMoney(cents: number, currency = DEFAULT_CURRENCY): string {
  const amount = cents / 100;
  if (currency === "GHS") {
    return `GH₵${amount.toLocaleString("en-GH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/**
 * Converts an integer minor-unit amount using a scaled integer exchange rate
 * (scale = 10000, so rate 15.25 = 152500) without floating-point arithmetic.
 */
export function convertAmountWithScaledRate(
  amountMinor: number,
  exchangeRateScaled: number
): number {
  const numerator = BigInt(amountMinor) * BigInt(exchangeRateScaled);
  const scale = BigInt(EXCHANGE_RATE_SCALE);
  // Half-up integer rounding
  const rounded =
    numerator >= BigInt(0)
      ? (numerator + scale / BigInt(2)) / scale
      : (numerator - scale / BigInt(2)) / scale;
  return Number(rounded);
}

/**
 * Parses a decimal exchange rate string (e.g. "15.25") into a scaled integer (152500).
 */
export function parseExchangeRateToScaled(rate: string | number): number {
  const num = typeof rate === "number" ? rate : Number(rate);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error("Exchange rate must be a positive number");
  }
  return Math.round(num * EXCHANGE_RATE_SCALE);
}

export function calculateEffectivePriceCents(
  basePriceCents: number,
  salePriceCents?: number | null
): number {
  if (
    typeof salePriceCents === "number" &&
    salePriceCents >= 0 &&
    salePriceCents < basePriceCents
  ) {
    return salePriceCents;
  }
  return basePriceCents;
}

export function calculateDiscountPercent(
  basePriceCents: number,
  salePriceCents?: number | null
): number | null {
  if (
    typeof salePriceCents !== "number" ||
    salePriceCents >= basePriceCents ||
    basePriceCents <= 0
  ) {
    return null;
  }
  return Math.round(((basePriceCents - salePriceCents) / basePriceCents) * 100);
}

/**
 * Computes deposit amount in integer minor units.
 */
export function calculateDepositCents(params: {
  totalCents: number;
  depositType: "FULL" | "FIXED" | "PERCENTAGE" | "NONE" | string;
  depositValue: number;
}): number {
  const total = Math.max(0, Math.round(params.totalCents));
  switch (params.depositType) {
    case "FULL":
      return total;
    case "NONE":
      return 0;
    case "FIXED":
      return Math.min(total, Math.max(0, Math.round(params.depositValue)));
    case "PERCENTAGE": {
      const pct = Math.min(100, Math.max(0, Math.round(params.depositValue)));
      return Math.round((total * pct) / 100);
    }
    default:
      return Math.round((total * 50) / 100);
  }
}
