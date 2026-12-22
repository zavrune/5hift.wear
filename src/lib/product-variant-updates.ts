export interface ProductVariantSnapshot {
  id: number;
  colorNameAr: string;
  colorNameEn: string;
  colorHex: string;
  size: string;
  stock: number;
  sku: string | null;
}

export interface ProductVariantInput {
  id?: number | string | null;
  colorNameAr: string;
  colorNameEn?: string | null;
  colorHex?: string | null;
  size: string;
  stock: number | string;
  sku?: string | null;
}

export interface ProductVariantValues {
  colorNameAr: string;
  colorNameEn: string;
  colorHex: string;
  size: string;
  stock: number;
  sku: string | null;
}

export interface ProductVariantUpdatePlan {
  updates: Array<ProductVariantValues & { id: number }>;
  inserts: ProductVariantValues[];
  deletes: number[];
}

export type ProductVariantUpdateErrorCode =
  | "invalid-variant"
  | "invalid-variant-id"
  | "duplicate-variant-id"
  | "historical-variant-modified"
  | "historical-variant-removed";

export class ProductVariantUpdateError extends Error {
  constructor(readonly code: ProductVariantUpdateErrorCode, message: string) {
    super(message);
    this.name = "ProductVariantUpdateError";
  }
}

function normalizeVariant(input: unknown): { id?: number; values: ProductVariantValues } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ProductVariantUpdateError("invalid-variant", "بيانات أحد المقاسات أو الألوان غير صالحة.");
  }

  const record = input as Record<string, unknown>;
  if (typeof record.colorNameAr !== "string" || !record.colorNameAr.trim() || typeof record.size !== "string" || !record.size.trim()) {
    throw new ProductVariantUpdateError("invalid-variant", "يجب تحديد لون ومقاس لكل خيار.");
  }

  const stock = typeof record.stock === "number"
    ? record.stock
    : Number.parseInt(String(record.stock), 10);
  if (!Number.isSafeInteger(stock) || stock < 0) {
    throw new ProductVariantUpdateError("invalid-variant", "يجب أن يكون المخزون عدداً صحيحاً غير سالب.");
  }

  let id: number | undefined;
  if (record.id !== undefined && record.id !== null && record.id !== "") {
    id = typeof record.id === "number" ? record.id : Number(record.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new ProductVariantUpdateError("invalid-variant-id", "معرّف أحد الخيارات غير صالح.");
    }
  }

  const skuValue = typeof record.sku === "string" ? record.sku.trim() : "";
  return {
    ...(id === undefined ? {} : { id }),
    values: {
      colorNameAr: record.colorNameAr.trim(),
      colorNameEn: typeof record.colorNameEn === "string" && record.colorNameEn.trim()
        ? record.colorNameEn.trim()
        : record.colorNameAr.trim(),
      colorHex: typeof record.colorHex === "string" && record.colorHex.trim()
        ? record.colorHex.trim()
        : "#111111",
      size: record.size.trim(),
      stock,
      sku: skuValue || null,
    },
  };
}

function identityChanged(existing: ProductVariantSnapshot, incoming: ProductVariantValues): boolean {
  return existing.colorNameAr !== incoming.colorNameAr
    || existing.colorNameEn !== incoming.colorNameEn
    || existing.colorHex !== incoming.colorHex
    || existing.size !== incoming.size
    || existing.sku !== incoming.sku;
}

/**
 * Reconcile Admin edits without replacing referenced variant rows. Order lines
 * snapshot their display fields; a historical variant can only have its stock
 * adjusted, not renamed or removed. A new variant may be added instead.
 */
export function planProductVariantUpdates(
  existingVariants: readonly ProductVariantSnapshot[],
  requestedVariants: readonly ProductVariantInput[],
  referencedVariantIds: ReadonlySet<number>,
): ProductVariantUpdatePlan {
  const existingById = new Map(existingVariants.map((variant) => [variant.id, variant]));
  if (existingById.size !== existingVariants.length) {
    throw new ProductVariantUpdateError("invalid-variant", "Stored product variants are inconsistent.");
  }

  const seenIds = new Set<number>();
  const updates: ProductVariantUpdatePlan["updates"] = [];
  const inserts: ProductVariantValues[] = [];

  for (const rawVariant of requestedVariants) {
    const normalized = normalizeVariant(rawVariant);
    if (normalized.id === undefined) {
      inserts.push(normalized.values);
      continue;
    }

    if (seenIds.has(normalized.id)) {
      throw new ProductVariantUpdateError("duplicate-variant-id", "تم إرسال أحد الخيارات أكثر من مرة.");
    }
    seenIds.add(normalized.id);

    const existing = existingById.get(normalized.id);
    if (!existing) {
      throw new ProductVariantUpdateError("invalid-variant-id", "أحد الخيارات لا يتبع هذا المنتج.");
    }

    if (referencedVariantIds.has(existing.id) && identityChanged(existing, normalized.values)) {
      throw new ProductVariantUpdateError(
        "historical-variant-modified",
        "لا يمكن تغيير تعريف خيار مرتبط بطلب سابق (اللون أو المقاس أو SKU). أضف خياراً جديداً مع الاحتفاظ بالخيار التاريخي.",
      );
    }

    updates.push({ id: existing.id, ...normalized.values });
  }

  const deletes = existingVariants
    .filter((variant) => !seenIds.has(variant.id))
    .map((variant) => variant.id);
  const referencedDeletion = deletes.find((id) => referencedVariantIds.has(id));
  if (referencedDeletion !== undefined) {
    throw new ProductVariantUpdateError(
      "historical-variant-removed",
      "لا يمكن حذف خيار مرتبط بطلب سابق. احتفظ به أو أضف خياراً بديلاً دون حذف سجله.",
    );
  }

  return { updates, inserts, deletes };
}
