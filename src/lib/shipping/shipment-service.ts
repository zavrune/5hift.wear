import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders, productVariants, shippingCompanies, shippingShipments } from "@/db/schema";
import {
  applyOrderLifecycleUpdate,
  type OrderLifecycleTransaction,
} from "@/lib/order-lifecycle";
import { decryptShippingCredential, encryptShippingCredential, hasShippingEncryptionKey } from "@/lib/shipping/credentials";
import { DHD_API_CONTRACT_VERIFIED, DHD_API_NOT_READY_MESSAGE } from "@/lib/shipping/dhd-contract-status";
import { DhdEcotrackProvider, DhdProviderError, type DhdParcelStatus } from "@/lib/shipping/dhd-ecotrack";
import {
  runShipmentAction,
  type ShipmentAction,
  type ShipmentClaim,
  type ShipmentStatus,
  type ShipmentWorkflowRecord,
  type ShipmentWorkflowStore,
} from "@/lib/shipping/shipment-workflow";

export const DHD_PROVIDER_ID = "dhd-ecotrack";
export const DHD_PROVIDER_NAME = "DHD EcoTrack";
const CREATE_RECOVERY_MS = 5 * 60 * 1000;
const VALIDATION_RECOVERY_MS = 2 * 60 * 1000;

export type ShippingCompanyAdminState = {
  provider: typeof DHD_PROVIDER_ID;
  name: typeof DHD_PROVIDER_NAME;
  enabled: boolean;
  tokenConfigured: boolean;
  encryptionConfigured: boolean;
  apiContractVerified: boolean;
  lastConnectionTestAt: Date | null;
  lastConnectionTestOk: boolean | null;
};

export type ShipmentSummary = {
  id: number;
  orderId: number;
  provider: string;
  trackingNumber: string | null;
  status: string;
  providerStatus: string | null;
  failurePhase: string | null;
  retryable: boolean;
  attemptCount: number;
  lastError: string | null;
  lastSyncedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

function toSummary(row: typeof shippingShipments.$inferSelect): ShipmentSummary {
  return {
    id: row.id,
    orderId: row.orderId,
    provider: row.provider,
    trackingNumber: row.trackingNumber,
    status: row.status,
    providerStatus: row.providerStatus,
    failurePhase: row.failurePhase,
    retryable: row.retryable,
    attemptCount: row.attemptCount,
    lastError: row.lastError,
    lastSyncedAt: row.lastSyncedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function getShippingCompanyAdminState(): Promise<ShippingCompanyAdminState> {
  const [row] = await db
    .select()
    .from(shippingCompanies)
    .where(eq(shippingCompanies.provider, DHD_PROVIDER_ID))
    .limit(1);
  return {
    provider: DHD_PROVIDER_ID,
    name: DHD_PROVIDER_NAME,
    enabled: DHD_API_CONTRACT_VERIFIED && (row?.enabled ?? false),
    tokenConfigured: Boolean(row?.encryptedToken),
    encryptionConfigured: hasShippingEncryptionKey(),
    apiContractVerified: DHD_API_CONTRACT_VERIFIED,
    lastConnectionTestAt: DHD_API_CONTRACT_VERIFIED ? row?.lastConnectionTestAt ?? null : null,
    lastConnectionTestOk: DHD_API_CONTRACT_VERIFIED ? row?.lastConnectionTestOk ?? null : null,
  };
}

export async function saveDhdShippingCompany(input: {
  enabled: boolean;
  token?: string;
}): Promise<ShippingCompanyAdminState> {
  if (!DHD_API_CONTRACT_VERIFIED && (input.enabled || input.token !== undefined)) {
    throw new Error(DHD_API_NOT_READY_MESSAGE);
  }
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(shippingCompanies)
      .where(eq(shippingCompanies.provider, DHD_PROVIDER_ID))
      .limit(1)
      .for("update");

    let encryptedToken = existing?.encryptedToken ?? null;
    if (input.token !== undefined) encryptedToken = encryptShippingCredential(input.token);
    if (input.enabled && !encryptedToken) {
      throw new Error("A DHD API token must be saved before the integration can be enabled.");
    }
    if (input.enabled && encryptedToken) {
      // Fail closed if an old/different key cannot decrypt the saved value.
      decryptShippingCredential(encryptedToken);
    }

    const now = new Date();
    if (input.enabled) {
      await tx
        .update(shippingCompanies)
        .set({ enabled: false, updatedAt: now })
        .where(sql`${shippingCompanies.provider} <> ${DHD_PROVIDER_ID}`);
    }

    await tx
      .insert(shippingCompanies)
      .values({
        provider: DHD_PROVIDER_ID,
        enabled: input.enabled,
        encryptedToken,
        lastConnectionTestAt: null,
        lastConnectionTestOk: null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: shippingCompanies.provider,
        set: {
          enabled: input.enabled,
          encryptedToken,
          lastConnectionTestAt: null,
          lastConnectionTestOk: null,
          updatedAt: now,
        },
      });
  });
  return getShippingCompanyAdminState();
}

export async function loadDhdProvider(options?: { requireEnabled?: boolean }): Promise<DhdEcotrackProvider> {
  if (!DHD_API_CONTRACT_VERIFIED) throw new Error(DHD_API_NOT_READY_MESSAGE);
  const [row] = await db
    .select({ enabled: shippingCompanies.enabled, encryptedToken: shippingCompanies.encryptedToken })
    .from(shippingCompanies)
    .where(eq(shippingCompanies.provider, DHD_PROVIDER_ID))
    .limit(1);
  if (!row?.encryptedToken) throw new Error("Save the DHD API token in Shipping Companies first.");
  if (options?.requireEnabled && !row.enabled) throw new Error("DHD EcoTrack is disabled.");
  return new DhdEcotrackProvider(decryptShippingCredential(row.encryptedToken));
}

export async function recordDhdConnectionTest(ok: boolean): Promise<void> {
  const now = new Date();
  await db
    .update(shippingCompanies)
    .set({ lastConnectionTestAt: now, lastConnectionTestOk: ok, updatedAt: now })
    .where(eq(shippingCompanies.provider, DHD_PROVIDER_ID));
}

export async function getShipmentForOrder(orderId: number): Promise<ShipmentSummary | null> {
  const [row] = await db
    .select()
    .from(shippingShipments)
    .where(eq(shippingShipments.orderId, orderId))
    .limit(1);
  return row ? toSummary(row) : null;
}

export async function resolveDhdShipmentReview(
  orderId: number,
  resolution: "not-created" | "attach-tracking",
  trackingNumber?: string,
): Promise<{ ok: boolean; shipment: ShipmentSummary | null; message: string }> {
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1).for("update");
    if (!order) return { ok: false, shipment: null, message: "Order not found." };
    if (!["confirmed", "preparing", "shipped"].includes(order.status)) {
      const [row] = await tx.select().from(shippingShipments).where(eq(shippingShipments.orderId, orderId)).limit(1);
      return { ok: false, shipment: row ? toSummary(row) : null, message: "The order must remain in fulfillment before resolving its DHD shipment." };
    }
    const [shipment] = await tx
      .select()
      .from(shippingShipments)
      .where(eq(shippingShipments.orderId, orderId))
      .limit(1)
      .for("update");
    if (!shipment || shipment.provider !== DHD_PROVIDER_ID || shipment.status !== "review_required") {
      return { ok: false, shipment: shipment ? toSummary(shipment) : null, message: "Only a DHD shipment marked for manual review can be resolved here." };
    }

    const now = new Date();
    if (resolution === "not-created") {
      const [updated] = await tx
        .update(shippingShipments)
        .set({
          status: "failed",
          failurePhase: "create",
          retryable: true,
          lastError: "An Admin verified that no matching parcel exists in the DHD account. A manual create retry is now permitted.",
          updatedAt: now,
        })
        .where(eq(shippingShipments.id, shipment.id))
        .returning();
      return {
        ok: Boolean(updated),
        shipment: updated ? toSummary(updated) : toSummary(shipment),
        message: updated
          ? "The DHD dashboard check was recorded. A manual create retry is now available."
          : "Could not record the DHD review result.",
      };
    }

    const cleanTracking = trackingNumber?.trim() ?? "";
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,119}$/.test(cleanTracking)) {
      return { ok: false, shipment: toSummary(shipment), message: "Enter a valid DHD tracking number from the carrier dashboard." };
    }
    const [duplicate] = await tx
      .select({ id: shippingShipments.id })
      .from(shippingShipments)
      .where(and(
        eq(shippingShipments.provider, DHD_PROVIDER_ID),
        eq(shippingShipments.trackingNumber, cleanTracking),
        sql`${shippingShipments.id} <> ${shipment.id}`,
      ))
      .limit(1);
    if (duplicate) {
      return { ok: false, shipment: toSummary(shipment), message: "That tracking number is already attached to another local order." };
    }

    const [updated] = await tx
      .update(shippingShipments)
      .set({
        trackingNumber: cleanTracking,
        status: "validation_pending",
        providerStatus: "manual_tracking_review",
        failurePhase: "validate",
        retryable: false,
        lastError: "Tracking number attached after checking the DHD account. Retry validation only; do not create another parcel.",
        updatedAt: now,
      })
      .where(eq(shippingShipments.id, shipment.id))
      .returning();
    return {
      ok: Boolean(updated),
      shipment: updated ? toSummary(updated) : toSummary(shipment),
      message: updated
        ? "The existing DHD tracking number was attached. Use validation retry; a new parcel will not be created."
        : "Could not attach the tracking number.",
    };
  });
}

function buildShipmentInput(
  order: typeof orders.$inferSelect,
  items: Array<typeof orderItems.$inferSelect>,
) {
  return {
    orderNumber: order.orderNumber,
    firstName: order.firstName,
    lastName: order.lastName,
    phone: order.phone,
    wilayaCode: order.wilayaCode,
    commune: order.commune,
    address: order.address,
    deliveryMethod: order.deliveryMethod,
    totalPrice: order.totalPrice,
    items: items.map((item) => ({
      productNameAr: item.productNameAr,
      productNameEn: item.productNameEn,
      colorName: item.colorName,
      size: item.size,
      quantity: item.quantity,
    })),
  };
}

function publicShipment(row: typeof shippingShipments.$inferSelect): ShipmentWorkflowRecord {
  return { ...toSummary(row), status: row.status as ShipmentStatus };
}

async function updateShipment(
  shipmentId: number,
  values: Partial<typeof shippingShipments.$inferInsert>,
): Promise<ShipmentWorkflowRecord> {
  const [row] = await db
    .update(shippingShipments)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(shippingShipments.id, shipmentId))
    .returning();
  if (!row) throw new Error("Shipment row disappeared during an update.");
  return publicShipment(row);
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof DhdProviderError ? error.message : fallback;
}

export async function submitOrderToDhd(orderId: number, action: ShipmentAction = "send") {
  const store: ShipmentWorkflowStore = {
    async claim(targetOrderId, requestedAction): Promise<ShipmentClaim> {
      return db.transaction(async (tx) => {
        const [order] = await tx
          .select()
          .from(orders)
          .where(eq(orders.id, targetOrderId))
          .limit(1)
          .for("update");
        if (!order) return { kind: "not-found" };

        const [existingRow] = await tx
          .select()
          .from(shippingShipments)
          .where(eq(shippingShipments.orderId, targetOrderId))
          .limit(1)
          .for("update");
        let shipment = existingRow;
        const now = new Date();

        if (!DHD_API_CONTRACT_VERIFIED && requestedAction !== "send") {
          return {
            kind: "blocked",
            shipment: shipment ? publicShipment(shipment) : null,
            message: DHD_API_NOT_READY_MESSAGE,
          };
        }

        if (shipment?.status === "creating" && now.getTime() - shipment.updatedAt.getTime() > CREATE_RECOVERY_MS) {
          const [reviewRow] = await tx
            .update(shippingShipments)
            .set({
              status: "review_required",
              retryable: false,
              lastError: "The DHD create request may have been accepted. Check the DHD dashboard before retrying.",
              updatedAt: now,
            })
            .where(eq(shippingShipments.id, shipment.id))
            .returning();
          shipment = reviewRow ?? shipment;
        }

        if (shipment?.status === "validating" && now.getTime() - shipment.updatedAt.getTime() > VALIDATION_RECOVERY_MS) {
          const [pendingRow] = await tx
            .update(shippingShipments)
            .set({
              status: "validation_pending",
              failurePhase: "validate",
              lastError: "Validation was interrupted. The tracking number is saved; retry validation only.",
              updatedAt: now,
            })
            .where(eq(shippingShipments.id, shipment.id))
            .returning();
          shipment = pendingRow ?? shipment;
        }

        const company = await tx
          .select()
          .from(shippingCompanies)
          .where(eq(shippingCompanies.provider, DHD_PROVIDER_ID))
          .limit(1)
          .then((rows) => rows[0]);

        const orderCanBeSubmitted = order.status === "confirmed" || order.status === "preparing";
        const orderCanBeValidated = orderCanBeSubmitted || order.status === "shipped";

        if (!shipment) {
          if (requestedAction !== "send") {
            return { kind: "blocked", shipment: null, message: "There is no saved DHD shipment to retry." };
          }
          if (!orderCanBeSubmitted) {
            return { kind: "blocked", shipment: null, message: "Confirm the order before sending it to DHD." };
          }
          if (!DHD_API_CONTRACT_VERIFIED) {
            return { kind: "not-configured", message: DHD_API_NOT_READY_MESSAGE };
          }
          if (!company?.enabled) {
            return { kind: "not-configured", message: "Enable DHD EcoTrack in Shipping Companies before submitting orders." };
          }
          if (!company.encryptedToken) {
            return { kind: "not-configured", message: "Save the DHD API token in Shipping Companies first." };
          }

          let token: string;
          try {
            token = decryptShippingCredential(company.encryptedToken);
          } catch {
            return { kind: "not-configured", message: "The DHD token could not be decrypted. Check the Preview encryption key and re-enter the token." };
          }
          const [created] = await tx
            .insert(shippingShipments)
            .values({
              orderId: targetOrderId,
              provider: DHD_PROVIDER_ID,
              status: "creating",
              attemptCount: 1,
              retryable: false,
              createdAt: now,
              updatedAt: now,
            })
            .returning();
          if (!created) return { kind: "blocked", shipment: null, message: "Could not reserve a shipment record." };
          const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, targetOrderId));
          return {
            kind: "claimed",
            phase: "create",
            token,
            input: buildShipmentInput(order, items),
            shipment: publicShipment(created),
          };
        }

        if (shipment.provider !== DHD_PROVIDER_ID) {
          return { kind: "blocked", shipment: publicShipment(shipment), message: "This shipment belongs to a provider that is not available in this build." };
        }
        if (!DHD_API_CONTRACT_VERIFIED) {
          return { kind: "blocked", shipment: publicShipment(shipment), message: DHD_API_NOT_READY_MESSAGE };
        }
        if (requestedAction === "send") return { kind: "existing", shipment: publicShipment(shipment) };

        if (requestedAction === "retry") {
          if (!orderCanBeSubmitted) {
            return { kind: "blocked", shipment: publicShipment(shipment), message: "Only confirmed or preparing orders can be retried." };
          }
          if (shipment.status !== "failed" || !shipment.retryable || shipment.failurePhase !== "create") {
            return { kind: "blocked", shipment: publicShipment(shipment), message: "This create attempt is not confirmed safe to retry. Check DHD before taking further action." };
          }
          if (!company?.enabled || !company.encryptedToken) {
            return { kind: "not-configured", message: "Enable DHD EcoTrack and save its API token before retrying." };
          }
          let token: string;
          try {
            token = decryptShippingCredential(company.encryptedToken);
          } catch {
            return { kind: "not-configured", message: "The DHD token could not be decrypted. Check the Preview encryption key and re-enter the token." };
          }
          const [claimed] = await tx
            .update(shippingShipments)
            .set({
              status: "creating",
              retryable: false,
              failurePhase: null,
              lastError: null,
              attemptCount: shipment.attemptCount + 1,
              updatedAt: now,
            })
            .where(eq(shippingShipments.id, shipment.id))
            .returning();
          if (!claimed) return { kind: "blocked", shipment: publicShipment(shipment), message: "Could not claim the retry." };
          const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, targetOrderId));
          return {
            kind: "claimed",
            phase: "create",
            token,
            input: buildShipmentInput(order, items),
            shipment: publicShipment(claimed),
          };
        }

        if (requestedAction === "retry-validation") {
          if (!orderCanBeValidated) {
            return { kind: "blocked", shipment: publicShipment(shipment), message: "Confirm the order before retrying DHD validation." };
          }
          if (!shipment.trackingNumber || shipment.status !== "validation_pending") {
            const message = shipment.status === "validating"
              ? "DHD validation is still in progress. Wait at least two minutes before retrying validation."
              : "There is no validation-pending tracking number to retry.";
            return { kind: "blocked", shipment: publicShipment(shipment), message };
          }
          if (!company?.encryptedToken) {
            return { kind: "not-configured", message: "Save the DHD API token in Shipping Companies first." };
          }
          let token: string;
          try {
            token = decryptShippingCredential(company.encryptedToken);
          } catch {
            return { kind: "not-configured", message: "The DHD token could not be decrypted. Check the Preview encryption key and re-enter the token." };
          }
          const [claimed] = await tx
            .update(shippingShipments)
            .set({ status: "validating", lastError: null, updatedAt: now })
            .where(eq(shippingShipments.id, shipment.id))
            .returning();
          if (!claimed) return { kind: "blocked", shipment: publicShipment(shipment), message: "Could not claim validation retry." };
          return {
            kind: "claimed",
            phase: "validate",
            token,
            input: { orderNumber: order.orderNumber, firstName: order.firstName, lastName: order.lastName, phone: order.phone,
              wilayaCode: order.wilayaCode, commune: order.commune, address: order.address,
              deliveryMethod: order.deliveryMethod, totalPrice: order.totalPrice, items: [] },
            shipment: publicShipment(claimed),
          };
        }

        return { kind: "blocked", shipment: publicShipment(shipment), message: "Unsupported shipment action." };
      });
    },

    async recordCreated(shipmentId, trackingNumber) {
      return updateShipment(shipmentId, {
        trackingNumber,
        status: "validation_pending",
        providerStatus: "created",
        failurePhase: "validate",
        retryable: false,
        lastError: null,
      });
    },

    async recordCreateFailure(shipmentId, error) {
      const safeToRetry = error instanceof DhdProviderError && error.options.safeToRetry;
      const message = errorMessage(
        error,
        "The DHD create request may have been accepted. Check the DHD dashboard before retrying.",
      );
      return updateShipment(shipmentId, {
        status: safeToRetry ? "failed" : "review_required",
        failurePhase: "create",
        retryable: safeToRetry,
        lastError: message,
      });
    },

    async recordValidationPending(shipmentId, error) {
      return updateShipment(shipmentId, {
        status: "validation_pending",
        failurePhase: "validate",
        retryable: false,
        lastError: errorMessage(error, "DHD created a tracking number, but validation is pending."),
      });
    },

    async recordSubmitted(shipmentId) {
      return updateShipment(shipmentId, {
        status: "submitted",
        providerStatus: "validated",
        failurePhase: null,
        retryable: false,
        lastError: null,
      });
    },
  };

  return runShipmentAction(store, (token) => new DhdEcotrackProvider(token), orderId, action);
}

function createLifecycleTransaction(tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) {
  return {
    lockOrder: async (id: number) => {
      const [order] = await tx.select().from(orders).where(eq(orders.id, id)).limit(1).for("update");
      return order ?? null;
    },
    getOrderItems: (id: number) => tx
      .select({ variantId: orderItems.variantId, quantity: orderItems.quantity })
      .from(orderItems)
      .where(eq(orderItems.orderId, id)),
    decrementStockIfAvailable: async (variantId: number, quantity: number) => {
      const [updated] = await tx
        .update(productVariants)
        .set({ stock: sql`${productVariants.stock} - ${quantity}`, stockVersion: sql`${productVariants.stockVersion} + 1` })
        .where(and(eq(productVariants.id, variantId), gte(productVariants.stock, quantity)))
        .returning({ id: productVariants.id });
      return Boolean(updated);
    },
    restoreStock: async (variantId: number, quantity: number) => {
      const [updated] = await tx
        .update(productVariants)
        .set({ stock: sql`${productVariants.stock} + ${quantity}`, stockVersion: sql`${productVariants.stockVersion} + 1` })
        .where(eq(productVariants.id, variantId))
        .returning({ id: productVariants.id });
      return Boolean(updated);
    },
    updateOrder: async (id: number, update: Parameters<OrderLifecycleTransaction<typeof orders.$inferSelect>["updateOrder"]>[1]) => {
      const [updated] = await tx
        .update(orders)
        .set({ status: update.status, stockDeducted: update.stockDeducted, updatedAt: update.updatedAt,
          ...(update.internalNotes === undefined ? {} : { internalNotes: update.internalNotes }) })
        .where(eq(orders.id, id))
        .returning();
      return updated ?? null;
    },
  } satisfies OrderLifecycleTransaction<typeof orders.$inferSelect>;
}

function shipmentStateFromProvider(status: DhdParcelStatus, current: string): string {
  switch (status) {
    case "in_transit": return "in_transit";
    case "delivered": return "delivered";
    case "returned": return "returned";
    case "cancelled": return "cancelled";
    case "pending":
    case "created":
    case "unknown":
    default: return current;
  }
}

export async function syncDhdShipment(orderId: number): Promise<{
  shipment: ShipmentSummary | null;
  message: string;
  ok: boolean;
  notFound?: boolean;
}> {
  const snapshot = await db.transaction(async (tx) => {
    // Keep order → shipment lock ordering consistent with confirmation/cancellation.
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1).for("update");
    if (!order) return { missingOrder: true as const };
    const [shipment] = await tx
      .select()
      .from(shippingShipments)
      .where(eq(shippingShipments.orderId, orderId))
      .limit(1)
      .for("update");
    if (!shipment) return { missingShipment: true as const };
    if (shipment.provider !== DHD_PROVIDER_ID || !shipment.trackingNumber) {
      return { missingTracking: true as const, shipment };
    }
    if (!DHD_API_CONTRACT_VERIFIED) return { unverified: true as const, shipment };
    const [company] = await tx
      .select({ encryptedToken: shippingCompanies.encryptedToken })
      .from(shippingCompanies)
      .where(eq(shippingCompanies.provider, DHD_PROVIDER_ID))
      .limit(1);
    if (!company?.encryptedToken) return { missingCredentials: true as const, shipment };
    let token: string;
    try {
      token = decryptShippingCredential(company.encryptedToken);
    } catch {
      return { invalidEncryptionKey: true as const, shipment };
    }
    return { order, shipment, token };
  });

  if ("missingOrder" in snapshot) return { shipment: null, message: "Order not found.", ok: false, notFound: true };
  if ("missingShipment" in snapshot) return { shipment: null, message: "No DHD shipment is saved for this order.", ok: false };
  if ("missingTracking" in snapshot) return { shipment: toSummary(snapshot.shipment), message: "This shipment has no tracking number to synchronize.", ok: false };
  if ("unverified" in snapshot) return { shipment: toSummary(snapshot.shipment), message: DHD_API_NOT_READY_MESSAGE, ok: false };
  if ("missingCredentials" in snapshot) return { shipment: toSummary(snapshot.shipment), message: "Save the DHD API token in Shipping Companies first.", ok: false };
  if ("invalidEncryptionKey" in snapshot) return { shipment: toSummary(snapshot.shipment), message: "The DHD token could not be decrypted. Check the Preview encryption key and re-enter the token.", ok: false };

  const provider = new DhdEcotrackProvider(snapshot.token);
  let trackingResult;
  try {
    trackingResult = await provider.trackShipment(snapshot.shipment.trackingNumber!);
  } catch (error) {
    return {
      shipment: toSummary(snapshot.shipment),
      message: errorMessage(error, "DHD tracking could not be refreshed."),
      ok: false,
    };
  }

  const result = await db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1).for("update");
    if (!order) return { shipment: null, orderStatus: null };
    const [shipment] = await tx
      .select()
      .from(shippingShipments)
      .where(eq(shippingShipments.orderId, orderId))
      .limit(1)
      .for("update");
    if (!shipment) return { shipment: null, orderStatus: order.status };

    const nextShipmentState = shipmentStateFromProvider(trackingResult.status, shipment.status);
    const now = new Date();
    const [updatedShipment] = await tx
      .update(shippingShipments)
      .set({
        status: nextShipmentState,
        providerStatus: trackingResult.providerStatus ?? shipment.providerStatus,
        lastSyncedAt: now,
        lastError: null,
        updatedAt: now,
      })
      .where(eq(shippingShipments.id, shipment.id))
      .returning();

    let updatedOrder = order;
    let nextOrderStatus: "shipped" | "delivered" | null = null;
    if (trackingResult.status === "in_transit" && ["confirmed", "preparing"].includes(order.status)) {
      nextOrderStatus = "shipped";
    } else if (trackingResult.status === "delivered" && ["confirmed", "preparing", "shipped"].includes(order.status)) {
      nextOrderStatus = "delivered";
    }
    if (nextOrderStatus) {
      updatedOrder = (await applyOrderLifecycleUpdate(
        createLifecycleTransaction(tx),
        orderId,
        { status: nextOrderStatus },
        now,
      )) ?? order;
    }
    return { shipment: updatedShipment ? toSummary(updatedShipment) : null, orderStatus: updatedOrder.status };
  });

  const message = trackingResult.status === "unknown"
    ? "DHD responded, but its status key is not mapped yet. The order status was left unchanged."
    : "DHD tracking was synchronized.";
  return { ...result, message, ok: true };
}
