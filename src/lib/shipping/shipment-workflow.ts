import { DhdProviderError, type DhdShipmentInput } from "@/lib/shipping/dhd-ecotrack";

export type ShipmentStatus =
  | "creating"
  | "validation_pending"
  | "validating"
  | "submitted"
  | "failed"
  | "review_required"
  | "in_transit"
  | "delivered"
  | "returned"
  | "cancelled";

export type ShipmentAction = "send" | "retry" | "retry-validation";
export type ShipmentPhase = "create" | "validate";

export interface ShipmentWorkflowRecord {
  id: number;
  orderId: number;
  provider: string;
  trackingNumber: string | null;
  status: ShipmentStatus;
  providerStatus: string | null;
  failurePhase: string | null;
  retryable: boolean;
  attemptCount: number;
  lastError: string | null;
  lastSyncedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type ShipmentClaim =
  | {
      kind: "claimed";
      phase: ShipmentPhase;
      token: string;
      input: DhdShipmentInput;
      shipment: ShipmentWorkflowRecord;
    }
  | { kind: "existing"; shipment: ShipmentWorkflowRecord }
  | { kind: "blocked"; message: string; shipment: ShipmentWorkflowRecord | null }
  | { kind: "not-found" }
  | { kind: "not-configured"; message: string };

export interface ShipmentWorkflowStore {
  claim(orderId: number, action: ShipmentAction): Promise<ShipmentClaim>;
  recordCreated(shipmentId: number, trackingNumber: string): Promise<ShipmentWorkflowRecord>;
  recordCreateFailure(shipmentId: number, error: unknown): Promise<ShipmentWorkflowRecord>;
  recordValidationPending(shipmentId: number, error: unknown): Promise<ShipmentWorkflowRecord>;
  recordSubmitted(shipmentId: number): Promise<ShipmentWorkflowRecord>;
}

export interface DhdShipmentProvider {
  createShipment(input: DhdShipmentInput): Promise<{ trackingNumber: string }>;
  validateShipment(trackingNumber: string): Promise<void>;
}

export type ShipmentProviderFactory = (token: string) => DhdShipmentProvider;

export interface ShipmentWorkflowResult {
  outcome: "submitted" | "existing" | "blocked" | "not-found" | "not-configured" | "failed" | "review-required" | "validation-pending";
  shipment: ShipmentWorkflowRecord | null;
  message?: string;
}

const SAFE_RETRY_MESSAGE = "DHD rejected the create request. The order was not submitted; correct the issue and retry.";
const REVIEW_MESSAGE = "The create request may have reached DHD. Check the DHD dashboard before any retry to avoid a duplicate parcel.";
const VALIDATION_MESSAGE = "DHD created a tracking number, but validation is still pending. Retry validation; do not create another parcel.";

function validationFailureMessage(error: unknown): string {
  return error instanceof DhdProviderError
    ? error.message
    : VALIDATION_MESSAGE;
}

export async function runShipmentAction(
  store: ShipmentWorkflowStore,
  providerFactory: ShipmentProviderFactory,
  orderId: number,
  action: ShipmentAction,
): Promise<ShipmentWorkflowResult> {
  const claim = await store.claim(orderId, action);
  if (claim.kind === "not-found") return { outcome: "not-found", shipment: null, message: "Order not found." };
  if (claim.kind === "not-configured") return { outcome: "not-configured", shipment: null, message: claim.message };
  if (claim.kind === "blocked") return { outcome: "blocked", shipment: claim.shipment, message: claim.message };
  if (claim.kind === "existing") return { outcome: "existing", shipment: claim.shipment };

  const provider = providerFactory(claim.token);
  let shipment = claim.shipment;
  let trackingNumber = shipment.trackingNumber;

  if (claim.phase === "create") {
    try {
      const created = await provider.createShipment(claim.input);
      trackingNumber = created.trackingNumber;
      shipment = await store.recordCreated(shipment.id, trackingNumber);
    } catch (error) {
      try {
        shipment = await store.recordCreateFailure(shipment.id, error);
      } catch {
        // The initial "creating" claim remains durable. It must not be submitted again automatically.
      }
      const safelyRetryable = error instanceof DhdProviderError && error.options.safeToRetry;
      return {
        outcome: safelyRetryable ? "failed" : "review-required",
        shipment,
        message: safelyRetryable ? SAFE_RETRY_MESSAGE : REVIEW_MESSAGE,
      };
    }
  }

  if (!trackingNumber) {
    return {
      outcome: "review-required",
      shipment,
      message: REVIEW_MESSAGE,
    };
  }

  try {
    await provider.validateShipment(trackingNumber);
  } catch (error) {
    if (!(error instanceof DhdProviderError) || !error.options.alreadyValidated) {
      try {
        shipment = await store.recordValidationPending(shipment.id, error);
      } catch {
        // Keep the tracking number and the "validating" state for safe manual follow-up.
      }
      return {
        outcome: "validation-pending",
        shipment,
        message: validationFailureMessage(error),
      };
    }
  }

  try {
    shipment = await store.recordSubmitted(shipment.id);
  } catch {
    return {
      outcome: "validation-pending",
      shipment,
      message: "DHD validation returned, but the local shipment record could not be updated. Refresh before retrying.",
    };
  }
  return { outcome: "submitted", shipment, message: "Shipment created and validated with DHD." };
}
