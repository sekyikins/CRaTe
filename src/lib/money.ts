export function formatMoney(cents: number, currency = "USD"): string {
  const amount = cents / 100;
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
