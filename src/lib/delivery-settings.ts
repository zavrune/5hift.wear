export function parseDeliveryPrice(value: unknown): number | null {
  if (value === null || value === "") return null;
  const price = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(price) || price < 0) throw new Error("INVALID_PRICE");
  return price;
}

export function resolveDeliveryActive(
  requested: unknown,
  wasActive: boolean,
  homePrice: number | null,
  officePrice: number | null,
): boolean {
  const hasAvailablePrice = homePrice !== null || officePrice !== null;
  if (typeof requested === "boolean") return requested && hasAvailablePrice;
  return wasActive && hasAvailablePrice;
}

export function parseDeliveryCommunes(communes: string | null): string[] {
  if (!communes) return [];

  try {
    const parsed: unknown = JSON.parse(communes);
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === "string")) return parsed;
  } catch {
    return [];
  }

  return [];
}
