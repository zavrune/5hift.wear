import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  createOrderAtomically,
  generateOrderNumber,
  OrderNumberCollisionError,
} from "../src/lib/order-number";

interface MemoryOrder {
  id: number;
  orderNumber: string;
}

interface MemoryTransaction {
  insertOrder(orderNumber: string): Promise<MemoryOrder | null>;
  insertItem(orderId: number, productName: string): Promise<void>;
}

class MemoryOrderDatabase {
  readonly orders = new Map<number, MemoryOrder>();
  readonly orderNumbers = new Set<string>();
  readonly items: Array<{ orderId: number; productName: string }> = [];
  private nextId = 1;

  async transaction<T>(work: (transaction: MemoryTransaction) => Promise<T>): Promise<T> {
    const ordersSnapshot = new Map(this.orders);
    const numbersSnapshot = new Set(this.orderNumbers);
    const itemsSnapshot = this.items.map((item) => ({ ...item }));
    const nextIdSnapshot = this.nextId;

    try {
      return await work({
        insertOrder: async (orderNumber) => {
          if (this.orderNumbers.has(orderNumber)) return null;
          const order = { id: this.nextId++, orderNumber };
          this.orders.set(order.id, order);
          this.orderNumbers.add(orderNumber);
          return order;
        },
        insertItem: async (orderId, productName) => {
          this.items.push({ orderId, productName });
        },
      });
    } catch (error) {
      this.orders.clear();
      for (const [id, order] of ordersSnapshot) this.orders.set(id, order);
      this.orderNumbers.clear();
      for (const orderNumber of numbersSnapshot) this.orderNumbers.add(orderNumber);
      this.items.splice(0, this.items.length, ...itemsSnapshot);
      this.nextId = nextIdSnapshot;
      throw error;
    }
  }
}

test("new order numbers use 128 bits of cryptographic randomness in a non-enumerable format", () => {
  const first = generateOrderNumber();
  const second = generateOrderNumber();

  assert.match(first, /^5HIFT-[A-F0-9]{32}$/);
  assert.match(second, /^5HIFT-[A-F0-9]{32}$/);
  assert.notEqual(first, second);
  assert.doesNotMatch(first, /\d{4}-\d{4}$/);
});

test("order-number collisions retry with a fresh number and only create items for the winner", async () => {
  const database = new MemoryOrderDatabase();
  database.orderNumbers.add("COLLISION");
  const candidates = ["COLLISION", "WINNER"];

  const result = await createOrderAtomically(
    database,
    (tx, orderNumber) => tx.insertOrder(orderNumber),
    async (tx, order) => { await tx.insertItem(order.id, "hoodie"); },
    () => candidates.shift()!,
  );

  assert.equal(result.orderNumber, "WINNER");
  assert.equal(result.order.orderNumber, "WINNER");
  assert.deepEqual([...database.orderNumbers].sort(), ["COLLISION", "WINNER"]);
  assert.deepEqual(database.items, [{ orderId: result.order.id, productName: "hoodie" }]);
});

test("an item-write failure rolls back the inserted order and every earlier item", async () => {
  const database = new MemoryOrderDatabase();
  await database.transaction(async (tx) => {
    const previous = await tx.insertOrder("EXISTING");
    assert.ok(previous);
    await tx.insertItem(previous.id, "existing item");
  });

  await assert.rejects(createOrderAtomically(
    database,
    (tx, orderNumber) => tx.insertOrder(orderNumber),
    async (tx, order) => {
      await tx.insertItem(order.id, "first item");
      throw new Error("simulated order_items insert failure");
    },
    () => "ROLLBACK-ME",
  ), /simulated order_items insert failure/);

  assert.deepEqual([...database.orderNumbers], ["EXISTING"]);
  assert.equal(database.orders.size, 1);
  assert.deepEqual(database.items, [{ orderId: 1, productName: "existing item" }]);
});

test("repeated identifier collisions stop after the configured retry count", async () => {
  const database = new MemoryOrderDatabase();
  const candidates = ["A", "B", "C"];

  await assert.rejects(createOrderAtomically(
    database,
    async () => null,
    async () => {},
    () => candidates.shift()!,
    3,
  ), OrderNumberCollisionError);
  assert.equal(candidates.length, 0);
  assert.equal(database.orders.size, 0);
  assert.equal(database.items.length, 0);
});

test("checkout inserts each order and all its order items inside the retry transaction", () => {
  const route = readFileSync(join(process.cwd(), "src/app/api/orders/route.ts"), "utf8");
  assert.match(route, /createOrderAtomically\(/);
  assert.match(route, /onConflictDoNothing\(\{ target: orders\.orderNumber \}\)/);
  assert.match(route, /async \(tx, context\) => \{\s*await tx\.insert\(orderItems\)/);
  assert.match(route, /Lock the same product\/variant rows as Admin edits/);
});
