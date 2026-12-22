export interface ProductVariantSnapshot {
  id: number;
  colorNameAr: string;
  colorNameEn: string;
  colorHex: string;
  size: string;
  stock: number;
  stockVersion: number;
  sku: string | null;
}

export interface ProductVariantInput {
  id?: number | string | null;
  colorNameAr: string;
  colorNameEn?: string | null;
  colorHex?: string | null;
  size: string;
  stock: number | string;
  /** Stock value captured when the Admin opened the form. */
  expectedStock?: number | string | null;
  /** Monotonic database version captured with expectedStock. */
  expectedStockVersion?: number | string | null;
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

export interface ProductVariantUpdate {
  id: number;
  colorNameAr: string;
  colorNameEn: string;
  colorHex: string;
  size: string;
  sku: string | null;
  /** Present only for an intentional, version-checked stock edit. */
  stock?: number;
  expectedStockVersion?: number;
}

export interface ProductVariantUpdatePlan {
  updates: ProductVariantUpdate[];
  inserts: ProductVariantValues[];
  deletes: number[];
}

export type ProductVariantUpdateErrorCode =
  | "invalid-variant"
  | "invalid-variant-id"
  | "duplicate-variant-id"
  | "historical-variant-modified"
  | "historical-variant-removed"
  | "stale-stock";

export const STALE_PRODUCT_STOCK_MESSAGE =
  "تغير المخزون منذ فتح نموذج المنتج. لم يُحفظ تعديل الكمية؛ أعد تحميل الصفحة وراجع المخزون.";

export class ProductVariantUpdateError extends Error {
  constructor(readonly code: ProductVariantUpdateErrorCode, message: string) {
    super(message);
    this.name = "ProductVariantUpdateError";
  }
}

function parseNonNegativeSafeInteger(value: unknown): number | undefined {
  if (typeof value !== "number" && typeof value !== "string") return undefined;
  if (typeof value === "string" && !/^\d+$/.test(value.trim())) return undefined;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

function normalizeVariant(input: unknown): {
  id?: number;
  values: ProductVariantValues;
  expectedStock?: number;
  expectedStockVersion?: number;
} {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ProductVariantUpdateError("invalid-variant", "بيانات أحد المقاسات أو الألوان غير صالحة.");
  }

  const record = input as Record<string, unknown>;
  if (typeof record.colorNameAr !== "string" || !record.colorNameAr.trim() || typeof record.size !== "string" || !record.size.trim()) {
    throw new ProductVariantUpdateError("invalid-variant", "يجب تحديد لون ومقاس لكل خيار.");
  }

  const stock = parseNonNegativeSafeInteger(record.stock);
  if (stock === undefined) {
    throw new ProductVariantUpdateError("invalid-variant", "يجب أن يكون المخزون عدداً صحيحاً غير سالب.");
  }

  const expectedStock = record.expectedStock === undefined || record.expectedStock === null
    ? undefined
    : parseNonNegativeSafeInteger(record.expectedStock);
  if (record.expectedStock !== undefined && record.expectedStock !== null && expectedStock === undefined) {
    throw new ProductVariantUpdateError("invalid-variant", "قيمة المخزون الأصلية غير صالحة.");
  }

  const expectedStockVersion = record.expectedStockVersion === undefined || record.expectedStockVersion === null
    ? undefined
    : parseNonNegativeSafeInteger(record.expectedStockVersion);
  if (record.expectedStockVersion !== undefined && record.expectedStockVersion !== null && expectedStockVersion === undefined) {
    throw new ProductVariantUpdateError("invalid-variant", "إصدار المخزون الأصلي غير صالح.");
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
    ...(expectedStock === undefined ? {} : { expectedStock }),
    ...(expectedStockVersion === undefined ? {} : { expectedStockVersion }),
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
 * Reconcile Admin edits without replacing referenced variant rows. For existing
 * variants, an unchanged submitted stock is deliberately omitted from the plan:
 * product-detail saves must never write the snapshot back. Intentional stock
 * edits require a matching stock/version snapshot so the route can compare and
 * update under its row lock; stale edits fail with a conflict.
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
  const updates: ProductVariantUpdate[] = [];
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

    const stockWasExplicitlyChanged = normalized.expectedStock === undefined
      ? normalized.values.stock !== existing.stock
      : normalized.values.stock !== normalized.expectedStock;

    let stockUpdate: Pick<ProductVariantUpdate, "stock" | "expectedStockVersion"> = {};
    if (stockWasExplicitlyChanged) {
      if (
        normalized.expectedStock === undefined
        || normalized.expectedStockVersion === undefined
        || existing.stock !== normalized.expectedStock
        || existing.stockVersion !== normalized.expectedStockVersion
      ) {
        throw new ProductVariantUpdateError("stale-stock", STALE_PRODUCT_STOCK_MESSAGE);
      }
      stockUpdate = {
        stock: normalized.values.stock,
        expectedStockVersion: normalized.expectedStockVersion,
      };
    }

    const { stock: _submittedStock, ...identityValues } = normalized.values;
    updates.push({ id: existing.id, ...identityValues, ...stockUpdate });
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
