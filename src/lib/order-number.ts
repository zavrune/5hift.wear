import { randomBytes } from "node:crypto";

export const MAX_ORDER_NUMBER_ATTEMPTS = 5;

export function generateOrderNumber(): string {
  // 128 bits of CSPRNG entropy; keep the existing 5HIFT prefix for readability.
  return `5HIFT-${randomBytes(16).toString("hex").toUpperCase()}`;
}

export class OrderNumberCollisionError extends Error {
  constructor() {
    super("Unable to allocate a unique order number after repeated collisions.");
    this.name = "OrderNumberCollisionError";
  }
}

export interface TransactionHost<TTransaction> {
  transaction<T>(work: (transaction: TTransaction) => Promise<T>): Promise<T>;
}

/**
 * Retry only when createOrder returns null for an order_number conflict. The
 * order insert and all item writes share one transaction; any item failure
 * rejects the transaction and rolls back the order before propagating.
 */
export async function createOrderAtomically<TTransaction, TOrder>(
  database: TransactionHost<TTransaction>,
  createOrder: (transaction: TTransaction, orderNumber: string) => Promise<TOrder | null>,
  createItems: (transaction: TTransaction, order: TOrder) => Promise<void>,
  generateNumber: () => string = generateOrderNumber,
  maxAttempts = MAX_ORDER_NUMBER_ATTEMPTS,
): Promise<{ orderNumber: string; order: TOrder }> {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const orderNumber = generateNumber();
    const order = await database.transaction(async (transaction) => {
      const created = await createOrder(transaction, orderNumber);
      if (created === null) return null;
      await createItems(transaction, created);
      return created;
    });

    if (order !== null) return { orderNumber, order };
  }

  throw new OrderNumberCollisionError();
}
