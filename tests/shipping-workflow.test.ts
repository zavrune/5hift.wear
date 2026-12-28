import assert from "node:assert/strict";
import { test } from "node:test";
import { DhdProviderError, type DhdShipmentInput } from "../src/lib/shipping/dhd-ecotrack";
import {
  runShipmentAction,
  type ShipmentAction,
  type ShipmentClaim,
  type ShipmentProviderFactory,
  type ShipmentWorkflowRecord,
  type ShipmentWorkflowStore,
} from "../src/lib/shipping/shipment-workflow";

const INPUT: DhdShipmentInput = {
  orderNumber: "5HIFT-TEST-ORDER",
  firstName: "Test",
  lastName: "Customer",
  phone: "0550123456",
  wilayaCode: 25,
  commune: "El Khroub",
  address: "Street 1",
  deliveryMethod: "home",
  totalPrice: 5000,
  items: [{ productNameAr: "قميص", productNameEn: null, colorName: "Black", size: "M", quantity: 1 }],
};

function record(overrides: Partial<ShipmentWorkflowRecord> = {}): ShipmentWorkflowRecord {
  const now = new Date("2026-12-16T10:00:00.000Z");
  return {
    id: 1,
    orderId: 55,
    provider: "dhd-ecotrack",
    trackingNumber: null,
    status: "creating",
    providerStatus: null,
    failurePhase: null,
    retryable: false,
    attemptCount: 1,
    lastError: null,
    lastSyncedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

class MemoryShipmentStore implements ShipmentWorkflowStore {
  shipment: ShipmentWorkflowRecord | null = null;

  async claim(orderId: number, action: ShipmentAction): Promise<ShipmentClaim> {
    if (!this.shipment) {
      if (action !== "send") return { kind: "blocked", shipment: null, message: "No saved shipment." };
      this.shipment = record({ orderId });
      return { kind: "claimed", phase: "create", token: "secret-token", input: INPUT, shipment: this.shipment };
    }

    if (action === "send") return { kind: "existing", shipment: this.shipment };
    if (action === "retry" && this.shipment.status === "failed" && this.shipment.retryable) {
      this.shipment = record({
        ...this.shipment,
        status: "creating",
        retryable: false,
        failurePhase: null,
        lastError: null,
        attemptCount: this.shipment.attemptCount + 1,
      });
      return { kind: "claimed", phase: "create", token: "secret-token", input: INPUT, shipment: this.shipment };
    }
    if (action === "retry-validation" && this.shipment.status === "validation_pending" && this.shipment.trackingNumber) {
      this.shipment = { ...this.shipment, status: "validating" };
      return { kind: "claimed", phase: "validate", token: "secret-token", input: INPUT, shipment: this.shipment };
    }
    return { kind: "blocked", shipment: this.shipment, message: "Unsafe or invalid retry." };
  }

  async recordCreated(shipmentId: number, trackingNumber: string) {
    assert.equal(shipmentId, this.shipment?.id);
    this.shipment = { ...this.shipment!, trackingNumber, status: "validation_pending", failurePhase: "validate" };
    return this.shipment;
  }

  async recordCreateFailure(shipmentId: number, error: unknown) {
    assert.equal(shipmentId, this.shipment?.id);
    const retryable = error instanceof DhdProviderError && error.options.safeToRetry;
    this.shipment = {
      ...this.shipment!,
      status: retryable ? "failed" : "review_required",
      retryable,
      failurePhase: "create",
      lastError: retryable ? "Known rejection." : "Ambiguous create outcome.",
    };
    return this.shipment;
  }

  async recordValidationPending(shipmentId: number, _error: unknown) {
    assert.equal(shipmentId, this.shipment?.id);
    this.shipment = { ...this.shipment!, status: "validation_pending", retryable: false, failurePhase: "validate" };
    return this.shipment;
  }

  async recordSubmitted(shipmentId: number) {
    assert.equal(shipmentId, this.shipment?.id);
    this.shipment = { ...this.shipment!, status: "submitted", retryable: false, failurePhase: null, lastError: null };
    return this.shipment;
  }
}

function providerFactory(input: {
  create?: () => Promise<{ trackingNumber: string }>;
  validate?: () => Promise<void>;
  counts?: { create: number; validate: number };
} = {}): ShipmentProviderFactory {
  return () => ({
    async createShipment() {
      if (input.counts) input.counts.create += 1;
      return input.create ? input.create() : Promise.resolve({ trackingNumber: "DHD-TRACK-1" });
    },
    async validateShipment() {
      if (input.counts) input.counts.validate += 1;
      return input.validate ? input.validate() : Promise.resolve();
    },
  });
}

test("new shipment is created once, tracking is persisted before validation, then marked submitted", async () => {
  const store = new MemoryShipmentStore();
  const counts = { create: 0, validate: 0 };
  const result = await runShipmentAction(store, providerFactory({ counts }), 55, "send");

  assert.equal(result.outcome, "submitted");
  assert.equal(result.shipment?.status, "submitted");
  assert.equal(result.shipment?.trackingNumber, "DHD-TRACK-1");
  assert.deepEqual(counts, { create: 1, validate: 1 });
});

test("known create rejection allows only an explicit safe retry", async () => {
  const store = new MemoryShipmentStore();
  const counts = { create: 0, validate: 0 };
  const factory = providerFactory({
    counts,
    create: async () => {
      if (counts.create === 1) {
        throw new DhdProviderError("DHD rejected create.", { phase: "create", safeToRetry: true, httpStatus: 422 });
      }
      return { trackingNumber: "DHD-TRACK-RETRY" };
    },
  });

  const failed = await runShipmentAction(store, factory, 55, "send");
  assert.equal(failed.outcome, "failed");
  assert.equal(failed.shipment?.retryable, true);
  assert.equal(counts.create, 1);

  const retried = await runShipmentAction(store, factory, 55, "retry");
  assert.equal(retried.outcome, "submitted");
  assert.equal(retried.shipment?.attemptCount, 2);
  assert.deepEqual(counts, { create: 2, validate: 1 });
});

test("ambiguous create outcome is locked for review and can never be auto-retried", async () => {
  const store = new MemoryShipmentStore();
  const counts = { create: 0, validate: 0 };
  const factory = providerFactory({
    counts,
    create: async () => {
      throw new DhdProviderError("Review the carrier dashboard.", { phase: "create", safeToRetry: false });
    },
  });

  const first = await runShipmentAction(store, factory, 55, "send");
  assert.equal(first.outcome, "review-required");
  assert.equal(first.shipment?.status, "review_required");
  assert.equal((await runShipmentAction(store, factory, 55, "send")).outcome, "existing");
  assert.equal((await runShipmentAction(store, factory, 55, "retry")).outcome, "blocked");
  assert.deepEqual(counts, { create: 1, validate: 0 });
});

test("validation retry uses the saved tracking number and never creates a second parcel", async () => {
  const store = new MemoryShipmentStore();
  const counts = { create: 0, validate: 0 };
  const factory = providerFactory({
    counts,
    validate: async () => {
      if (counts.validate === 1) {
        throw new DhdProviderError("Validation is pending.", { phase: "validate", safeToRetry: false });
      }
    },
  });

  const pending = await runShipmentAction(store, factory, 55, "send");
  assert.equal(pending.outcome, "validation-pending");
  assert.equal(pending.shipment?.trackingNumber, "DHD-TRACK-1");
  const retried = await runShipmentAction(store, factory, 55, "retry-validation");
  assert.equal(retried.outcome, "submitted");
  assert.equal(counts.create, 1);
  assert.equal(counts.validate, 2);
});

test("parallel send actions reuse the durable shipment claim instead of creating twice", async () => {
  const store = new MemoryShipmentStore();
  const counts = { create: 0, validate: 0 };
  const factory = providerFactory({ counts });
  const results = await Promise.all([
    runShipmentAction(store, factory, 55, "send"),
    runShipmentAction(store, factory, 55, "send"),
  ]);
  assert.equal(counts.create, 1);
  assert.equal(results.filter((result) => result.outcome === "submitted").length, 1);
  assert.equal(results.filter((result) => result.outcome === "existing").length, 1);
});
