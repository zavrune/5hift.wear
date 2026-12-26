export type VariantOrderValidation<T extends { stock: number }> =
  | { ok: true; variant: T }
  | { ok: false; reason: "missing" | "insufficient-stock"; availableStock: number };

export function validateVariantOrder<T extends { stock: number }>(
  variant: T | undefined,
  quantity: number,
): VariantOrderValidation<T> {
  if (!variant) return { ok: false, reason: "missing", availableStock: 0 };
  if (variant.stock < quantity) {
    return { ok: false, reason: "insufficient-stock", availableStock: variant.stock };
  }
  return { ok: true, variant };
}
