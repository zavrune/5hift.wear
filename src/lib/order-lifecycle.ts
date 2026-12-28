export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "shipped",
  "delivered",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

const STOCK_DEDUCTED_STATUSES = new Set<string>(["confirmed", "preparing", "shipped", "delivered"]);

export interface OrderLifecycleOrder {
  id: number;
  status: string;
  stockDeducted: boolean;
}

export interface OrderLifecycleItem {
  variantId: number | null;
  quantity: number;
}

export interface OrderLifecyclePatch {
  /** Runtime-validated after the order lock is acquired. */
  status?: string;
  internalNotes?: string | null;
}

export interface OrderLifecycleUpdate {
  status: string;
  stockDeducted: boolean;
  updatedAt: Date;
  internalNotes?: string | null;
}

export interface OrderLifecycleTransaction<TOrder extends OrderLifecycleOrder> {
  /** Must lock the order row for update until the enclosing transaction completes. */
  lockOrder(orderId: number): Promise<TOrder | null>;
  getOrderItems(orderId: number): Promise<readonly OrderLifecycleItem[]>;
  /** Atomically subtract only when the variant exists and has enough available stock. */
  decrementStockIfAvailable(variantId: number, quantity: number): Promise<boolean>;
  /** Atomically restore stock; false means the referenced variant no longer exists. */
  restoreStock(variantId: number, quantity: number): Promise<boolean>;
  /** Return false when a courier has a shipment that must be resolved before cancellation. */
  canCancel?(orderId: number): Promise<boolean>;
  updateOrder(orderId: number, update: OrderLifecycleUpdate): Promise<TOrder | null>;
}

export type OrderLifecycleErrorCode =
  | "invalid-status"
  | "invalid-order-items"
  | "insufficient-stock"
  | "missing-variant"
  | "active-shipment"
  | "order-update-failed";

export class OrderLifecycleError extends Error {
  constructor(readonly code: OrderLifecycleErrorCode, message: string) {
    super(message);
    this.name = "OrderLifecycleError";
  }
}

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === "string" && (ORDER_STATUSES as readonly string[]).includes(value);
}

function aggregateVariantQuantities(items: readonly OrderLifecycleItem[]) {
  if (items.length === 0) {
    throw new OrderLifecycleError("invalid-order-items", "The order has no inventory items.");
  }

  const quantities = new Map<number, number>();
  for (const item of items) {
    // A null reference means the original variant is unavailable. Never mark the
    // order's stock as deducted/restored without applying every recorded line.
    if (item.variantId === null) {
      throw new OrderLifecycleError("missing-variant", "An order item no longer references its original variant.");
    }

    if (
      !Number.isSafeInteger(item.variantId) ||
      item.variantId <= 0 ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity <= 0
    ) {
      throw new OrderLifecycleError("invalid-order-items", "The order contains invalid inventory item data.");
    }

    const totalQuantity = (quantities.get(item.variantId) ?? 0) + item.quantity;
    if (!Number.isSafeInteger(totalQuantity)) {
      throw new OrderLifecycleError("invalid-order-items", "The order item quantity is invalid.");
    }
    quantities.set(item.variantId, totalQuantity);
  }

  return [...quantities.entries()].sort(([left], [right]) => left - right);
}

/**
 * Apply an Admin status/notes patch using a transaction-bound store. The caller
 * must run this function inside one database transaction. Pending orders do not
 * reserve stock; stock is atomically deducted only when entering a fulfillment
 * status and restored on cancellation when the stockDeducted flag is set.
 */
export async function applyOrderLifecycleUpdate<TOrder extends OrderLifecycleOrder>(
  transaction: OrderLifecycleTransaction<TOrder>,
  orderId: number,
  patch: OrderLifecyclePatch,
  updatedAt = new Date(),
): Promise<TOrder | null> {
  const order = await transaction.lockOrder(orderId);
  if (!order) return null;

  if (patch.status && !isOrderStatus(patch.status)) {
    throw new OrderLifecycleError("invalid-status", "The requested order status is invalid.");
  }

  const nextStatus = patch.status || order.status;
  const isStatusTransition = Boolean(patch.status) && patch.status !== order.status;
  if (
    isStatusTransition &&
    nextStatus === "cancelled" &&
    transaction.canCancel &&
    !(await transaction.canCancel(order.id))
  ) {
    throw new OrderLifecycleError("active-shipment", "The courier shipment must be resolved before this order can be cancelled.");
  }
  let nextStockDeducted = order.stockDeducted;

  const shouldDeductStock =
    isStatusTransition && STOCK_DEDUCTED_STATUSES.has(nextStatus) && !order.stockDeducted;
  const shouldRestoreStock = isStatusTransition && nextStatus === "cancelled" && order.stockDeducted;

  if (shouldDeductStock || shouldRestoreStock) {
    const variantQuantities = aggregateVariantQuantities(await transaction.getOrderItems(order.id));
    for (const [variantId, quantity] of variantQuantities) {
      if (shouldDeductStock) {
        if (!(await transaction.decrementStockIfAvailable(variantId, quantity))) {
          throw new OrderLifecycleError("insufficient-stock", "Available stock changed before confirmation.");
        }
      } else if (!(await transaction.restoreStock(variantId, quantity))) {
        throw new OrderLifecycleError("missing-variant", "An order variant is no longer available for restoration.");
      }
    }

    nextStockDeducted = shouldDeductStock;
  }

  const update: OrderLifecycleUpdate = {
    status: nextStatus,
    stockDeducted: nextStockDeducted,
    updatedAt,
    ...(patch.internalNotes === undefined ? {} : { internalNotes: patch.internalNotes }),
  };
  const updatedOrder = await transaction.updateOrder(order.id, update);
  if (!updatedOrder) {
    throw new OrderLifecycleError("order-update-failed", "The order status update did not affect a row.");
  }

  return updatedOrder;
}
