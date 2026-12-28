import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  applyOrderLifecycleUpdate,
  OrderLifecycleError,
  type OrderLifecycleItem,
  type OrderLifecycleOrder,
  type OrderLifecycleTransaction,
} from "../src/lib/order-lifecycle";

interface TestOrder extends OrderLifecycleOrder {
  internalNotes: string | null;
  updatedAt: Date;
}

interface InventoryState {
  order: TestOrder;
  items: OrderLifecycleItem[];
  stock: Map<number, number>;
}

interface FailurePlan {
  failStockUpdateOnVariant?: number;
  failOrderUpdate?: boolean;
  denyCancellation?: boolean;
}

class InMemoryInventoryDatabase {
  private lockTail: Promise<void> = Promise.resolve();

  constructor(public state: InventoryState, private readonly failures: FailurePlan = {}) {}

  async transaction<T>(work: (tx: OrderLifecycleTransaction<TestOrder>) => Promise<T>): Promise<T> {
    // Serialize fake transactions so concurrent tests model transactions contending
    // on the same order row lock in PostgreSQL.
    const previous = this.lockTail;
    let release!: () => void;
    this.lockTail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;

    const snapshot: InventoryState = {
      order: { ...this.state.order },
      items: this.state.items.map((item) => ({ ...item })),
      stock: new Map(this.state.stock),
    };

    try {
      return await work({
        lockOrder: async (orderId) =>
          this.state.order.id === orderId ? { ...this.state.order } : null,
        getOrderItems: async (orderId) =>
          this.state.order.id === orderId ? this.state.items.map((item) => ({ ...item })) : [],
        decrementStockIfAvailable: async (variantId, quantity) => {
          if (this.failures.failStockUpdateOnVariant === variantId) {
            throw new Error("simulated stock update failure");
          }
          const available = this.state.stock.get(variantId);
          if (available === undefined || available < quantity) return false;
          this.state.stock.set(variantId, available - quantity);
          return true;
        },
        restoreStock: async (variantId, quantity) => {
          if (this.failures.failStockUpdateOnVariant === variantId) {
            throw new Error("simulated stock update failure");
          }
          const available = this.state.stock.get(variantId);
          if (available === undefined) return false;
          this.state.stock.set(variantId, available + quantity);
          return true;
        },
        canCancel: async () => !this.failures.denyCancellation,
        updateOrder: async (orderId, update) => {
          if (this.failures.failOrderUpdate || this.state.order.id !== orderId) return null;
          this.state.order = {
            ...this.state.order,
            ...update,
          };
          return { ...this.state.order };
        },
      });
    } catch (error) {
      this.state = snapshot;
      throw error;
    } finally {
      release();
    }
  }
}

function makeDatabase(options: {
  status?: string;
  stockDeducted?: boolean;
  items?: OrderLifecycleItem[];
  stock?: Record<number, number>;
  failures?: FailurePlan;
} = {}) {
  return new InMemoryInventoryDatabase(
    {
      order: {
        id: 42,
        status: options.status ?? "pending",
        stockDeducted: options.stockDeducted ?? false,
        internalNotes: null,
        updatedAt: new Date("2026-01-01T00:00:00Z"),
      },
      items: options.items ?? [{ variantId: 7, quantity: 3 }],
      stock: new Map(Object.entries(options.stock ?? { 7: 10 }).map(([id, quantity]) => [Number(id), quantity])),
    },
    options.failures,
  );
}

function updateStatus(database: InMemoryInventoryDatabase, status: string) {
  return database.transaction((tx) =>
    applyOrderLifecycleUpdate(tx, 42, { status }, new Date("2026-02-03T04:05:06Z")),
  );
}

async function assertLifecycleError(promise: Promise<unknown>, code: OrderLifecycleError["code"]) {
  await assert.rejects(promise, (error: unknown) =>
    error instanceof OrderLifecycleError && error.code === code,
  );
}

test("confirmation atomically deducts stock and is safe to repeat", async () => {
  const database = makeDatabase();

  const confirmed = await updateStatus(database, "confirmed");
  assert.equal(confirmed?.status, "confirmed");
  assert.equal(confirmed?.stockDeducted, true);
  assert.equal(database.state.stock.get(7), 7);

  await updateStatus(database, "confirmed");
  await updateStatus(database, "preparing");
  assert.equal(database.state.order.status, "preparing");
  assert.equal(database.state.order.stockDeducted, true);
  assert.equal(database.state.stock.get(7), 7, "repeated or later fulfillment statuses must not deduct again");
});

test("insufficient stock rejects confirmation without changing stock or order", async () => {
  const database = makeDatabase({ stock: { 7: 2 } });

  await assertLifecycleError(updateStatus(database, "confirmed"), "insufficient-stock");
  assert.equal(database.state.stock.get(7), 2);
  assert.equal(database.state.order.status, "pending");
  assert.equal(database.state.order.stockDeducted, false);
});

test("concurrent confirmations deduct an order exactly once", async () => {
  const database = makeDatabase();

  const results = await Promise.all([
    updateStatus(database, "confirmed"),
    updateStatus(database, "confirmed"),
  ]);

  assert.ok(results.every((order) => order?.stockDeducted));
  assert.equal(database.state.stock.get(7), 7);
  assert.equal(database.state.order.status, "confirmed");
});

test("moving a deducted order back to pending does not restore stock", async () => {
  const database = makeDatabase({ status: "confirmed", stockDeducted: true, stock: { 7: 7 } });

  await updateStatus(database, "pending");
  assert.equal(database.state.stock.get(7), 7);
  assert.equal(database.state.order.stockDeducted, true);
});

test("cancellation restores previously deducted stock exactly once", async () => {
  const database = makeDatabase({ status: "shipped", stockDeducted: true, stock: { 7: 7 } });

  const cancelled = await updateStatus(database, "cancelled");
  assert.equal(cancelled?.status, "cancelled");
  assert.equal(cancelled?.stockDeducted, false);
  assert.equal(database.state.stock.get(7), 10);

  await updateStatus(database, "cancelled");
  assert.equal(database.state.stock.get(7), 10);
  assert.equal(database.state.order.stockDeducted, false);
});

test("pending-order cancellation does not restore unreserved stock", async () => {
  const database = makeDatabase();

  await updateStatus(database, "cancelled");
  assert.equal(database.state.stock.get(7), 10);
  assert.equal(database.state.order.stockDeducted, false);
});

test("orders with an unresolved courier shipment cannot be cancelled and return stock", async () => {
  const database = makeDatabase({
    status: "shipped",
    stockDeducted: true,
    stock: { 7: 7 },
    failures: { denyCancellation: true },
  });

  await assertLifecycleError(updateStatus(database, "cancelled"), "active-shipment");
  assert.equal(database.state.order.status, "shipped");
  assert.equal(database.state.order.stockDeducted, true);
  assert.equal(database.state.stock.get(7), 7);
});

test("confirmation refuses legacy items whose original variant reference is missing", async () => {
  const database = makeDatabase({ items: [{ variantId: null, quantity: 2 }] });

  await assertLifecycleError(updateStatus(database, "confirmed"), "missing-variant");
  assert.equal(database.state.order.status, "pending");
  assert.equal(database.state.order.stockDeducted, false);
  assert.equal(database.state.stock.get(7), 10);
});

test("cancellation preserves stockDeducted when a legacy variant cannot be restored", async () => {
  const database = makeDatabase({
    status: "shipped",
    stockDeducted: true,
    items: [{ variantId: null, quantity: 2 }],
  });

  await assertLifecycleError(updateStatus(database, "cancelled"), "missing-variant");
  assert.equal(database.state.order.status, "shipped");
  assert.equal(database.state.order.stockDeducted, true);
  assert.equal(database.state.stock.get(7), 10);
});

test("concurrent cancellations restore stock exactly once", async () => {
  const database = makeDatabase({ status: "confirmed", stockDeducted: true, stock: { 7: 7 } });

  await Promise.all([updateStatus(database, "cancelled"), updateStatus(database, "cancelled")]);

  assert.equal(database.state.stock.get(7), 10);
  assert.equal(database.state.order.status, "cancelled");
  assert.equal(database.state.order.stockDeducted, false);
});

test("orders with multiple variants deduct each aggregated variant quantity", async () => {
  const database = makeDatabase({
    items: [
      { variantId: 12, quantity: 2 },
      { variantId: 5, quantity: 1 },
      { variantId: 12, quantity: 1 },
    ],
    stock: { 5: 4, 12: 8 },
  });

  await updateStatus(database, "confirmed");

  assert.equal(database.state.stock.get(5), 3);
  assert.equal(database.state.stock.get(12), 5);
  assert.equal(database.state.order.stockDeducted, true);
});

test("a stock update failure rolls back earlier variant deductions", async () => {
  const database = makeDatabase({
    items: [
      { variantId: 5, quantity: 1 },
      { variantId: 12, quantity: 2 },
    ],
    stock: { 5: 4, 12: 8 },
    failures: { failStockUpdateOnVariant: 12 },
  });

  await assert.rejects(updateStatus(database, "confirmed"), /simulated stock update failure/);
  assert.equal(database.state.stock.get(5), 4);
  assert.equal(database.state.stock.get(12), 8);
  assert.equal(database.state.order.status, "pending");
  assert.equal(database.state.order.stockDeducted, false);
});

test("a stock restoration failure rolls back earlier variant restorations", async () => {
  const database = makeDatabase({
    status: "shipped",
    stockDeducted: true,
    items: [
      { variantId: 5, quantity: 1 },
      { variantId: 12, quantity: 2 },
    ],
    stock: { 5: 3, 12: 6 },
    failures: { failStockUpdateOnVariant: 12 },
  });

  await assert.rejects(updateStatus(database, "cancelled"), /simulated stock update failure/);
  assert.equal(database.state.stock.get(5), 3);
  assert.equal(database.state.stock.get(12), 6);
  assert.equal(database.state.order.status, "shipped");
  assert.equal(database.state.order.stockDeducted, true);
});

test("an order update failure rolls back successful stock changes", async () => {
  const database = makeDatabase({ failures: { failOrderUpdate: true } });

  await assertLifecycleError(updateStatus(database, "confirmed"), "order-update-failed");
  assert.equal(database.state.stock.get(7), 10);
  assert.equal(database.state.order.status, "pending");
  assert.equal(database.state.order.stockDeducted, false);
});

test("PATCH keeps the order lock, conditional stock update, and lifecycle writes in one transaction", () => {
  const route = readFileSync(join(process.cwd(), "src/app/api/orders/[id]/route.ts"), "utf8");

  assert.match(route, /db\.transaction\(async \(tx\)/);
  assert.match(route, /\.for\("update"\)/);
  assert.match(route, /gte\(productVariants\.stock, quantity\)/);
  assert.match(route, /applyOrderLifecycleUpdate\(/);
  assert.doesNotMatch(route, /GREATEST\s*\(/i);
});
