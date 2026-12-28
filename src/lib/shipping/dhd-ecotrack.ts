// Provisional tenant mapping based on third-party EcoTrack notes; verify against DHD test-account docs before dispatch.
const DHD_API_BASE = "https://platform.dhd-dz.com/api/v1";
const REQUEST_TIMEOUT_MS = 15_000;

export type DhdParcelStatus = "pending" | "created" | "in_transit" | "delivered" | "returned" | "cancelled" | "unknown";
export type DhdRequestPhase = "connection" | "preflight" | "create" | "validate" | "track";

export class DhdProviderError extends Error {
  constructor(
    message: string,
    readonly options: {
      phase: DhdRequestPhase;
      safeToRetry: boolean;
      code?: string;
      httpStatus?: number;
      alreadyValidated?: boolean;
    },
  ) {
    super(message);
    this.name = "DhdProviderError";
  }
}

export interface DhdOrderItem {
  productNameAr: string;
  productNameEn: string | null;
  colorName: string | null;
  size: string | null;
  quantity: number;
}

export interface DhdShipmentInput {
  orderNumber: string;
  firstName: string;
  lastName: string;
  phone: string;
  wilayaCode: number;
  commune: string;
  address: string | null;
  deliveryMethod: string;
  totalPrice: number;
  items: readonly DhdOrderItem[];
}

export interface DhdTrackingResult {
  status: DhdParcelStatus;
  providerStatus: string | null;
}

interface DhdResponse {
  status: number;
  body: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function entries(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  return isRecord(value) ? Object.values(value) : [];
}

function nonEmpty(value: unknown): value is string | number {
  return value !== null && value !== undefined && String(value).trim() !== "";
}

function normalizePlace(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .toLocaleLowerCase("ar-DZ")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function localAlgerianPhone(value: string): string {
  const compact = value.trim().replace(/[\s().-]/g, "");
  const local = compact.startsWith("+213")
    ? `0${compact.slice(4)}`
    : compact.startsWith("00213")
      ? `0${compact.slice(5)}`
      : compact.startsWith("213") && compact.length === 12
        ? `0${compact.slice(3)}`
        : compact;
  if (!/^0[2567]\d{8}$/.test(local)) {
    throw new DhdProviderError("The order has an invalid Algerian phone number.", {
      phase: "preflight",
      safeToRetry: true,
    });
  }
  return local;
}

function normalizeStatusKey(value: string): string {
  return value
    .replace(/[œŒ]/g, "oe")
    .replace(/[æÆ]/g, "ae")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const DHD_STATUS_MAP: ReadonlyMap<string, DhdParcelStatus> = new Map(
  Object.entries({
    prete_a_expedier: "pending",
    prete_a_preparer: "pending",
    order_information_received_by_carrier: "created",
    en_preparation_stock: "created",
    en_ramassage: "created",
    picked: "in_transit",
    accepted_by_carrier: "in_transit",
    dispatched_to_driver: "in_transit",
    attempt_delivery: "in_transit",
    vers_hub: "in_transit",
    en_hub: "in_transit",
    vers_wilaya: "in_transit",
    en_preparation: "created",
    en_livraison: "in_transit",
    livred: "delivered",
    encaissed: "delivered",
    payed: "delivered",
    livre_non_encaisse: "delivered",
    encaisse_non_paye: "delivered",
    paiements_prets: "delivered",
    paye_et_archive: "delivered",
    return_asked: "returned",
    return_in_transit: "returned",
    return_received: "returned",
    retour_chez_livreur: "returned",
    retour_transit_entrepot: "returned",
    retour_en_traitement: "returned",
    retour_recu: "returned",
    retour_archive: "returned",
    annule: "cancelled",
  }).map(([key, status]) => [normalizeStatusKey(key), status as DhdParcelStatus]),
);

export function mapDhdStatus(nativeStatus: string | null | undefined): DhdParcelStatus {
  if (typeof nativeStatus !== "string" || !nativeStatus.trim()) return "unknown";
  return DHD_STATUS_MAP.get(normalizeStatusKey(nativeStatus)) ?? "unknown";
}

function extractTrackingNumber(body: unknown): string | null {
  const keys = ["tracking", "tracking_number", "tracking_id", "numero_tracking", "n_tracking", "track"];
  const from = (value: unknown): string | null => {
    if (!isRecord(value)) return null;
    for (const key of keys) {
      if (nonEmpty(value[key])) return String(value[key]).trim();
    }
    return null;
  };
  if (!isRecord(body)) return null;
  return from(body)
    ?? (isRecord(body.data) ? from(body.data) ?? from(body.data.order) : null)
    ?? from(body.order);
}

function genericErrorMessage(phase: DhdRequestPhase, status?: number): string {
  if (phase === "connection") return status === 401 || status === 403
    ? "DHD rejected the API token. Check the saved credentials."
    : "DHD connection test failed. Check the token and retry.";
  if (phase === "preflight") return "DHD could not resolve this order's delivery location. Check the wilaya and commune.";
  if (phase === "create") return status && status < 500 && status !== 408
    ? "DHD rejected shipment creation. Check the saved credentials and order details."
    : "The DHD create request may have been accepted without returning a tracking number. Check the DHD dashboard before retrying.";
  if (phase === "validate") return "DHD created the tracking number, but shipment validation is still pending.";
  return "DHD tracking could not be refreshed. The saved shipment was not changed.";
}

export class DhdEcotrackProvider {
  constructor(
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = globalThis.fetch,
  ) {
    const cleanToken = token.trim().replace(/^bearer\s+/i, "");
    if (!cleanToken || cleanToken.length > 4096) {
      throw new DhdProviderError("A valid DHD API token is required.", {
        phase: "connection",
        safeToRetry: true,
      });
    }
    this.token = cleanToken;
  }

  async testConnection(): Promise<{ wilayaCount: number }> {
    const response = await this.request("/get/wilayas", "GET", {}, "connection");
    const body = response.body;
    if (isRecord(body) && body.success === false) {
      throw this.businessError(body, "connection");
    }
    const data = isRecord(body) && body.data !== undefined ? body.data : body;
    const wilayas = entries(data).filter((entry): entry is Record<string, unknown> =>
      isRecord(entry)
      && (nonEmpty(entry.wilaya_id) || nonEmpty(entry.id) || nonEmpty(entry.code))
      && (nonEmpty(entry.wilaya_name) || nonEmpty(entry.nom) || nonEmpty(entry.name)),
    );
    if (wilayas.length === 0) {
      throw new DhdProviderError(genericErrorMessage("connection"), {
        phase: "connection",
        safeToRetry: true,
        httpStatus: response.status,
      });
    }
    return { wilayaCount: wilayas.length };
  }

  async createShipment(input: DhdShipmentInput): Promise<{ trackingNumber: string }> {
    let localPhone: string;
    let commune: Record<string, unknown>;
    try {
      localPhone = localAlgerianPhone(input.phone);
      if (!Number.isSafeInteger(input.wilayaCode) || input.wilayaCode < 1 || input.wilayaCode > 58) {
        throw new Error("invalid wilaya code");
      }
      if (!Number.isSafeInteger(input.totalPrice) || input.totalPrice < 0) {
        throw new Error("invalid COD amount");
      }
      if (!input.items.length || input.items.some((item) => !Number.isSafeInteger(item.quantity) || item.quantity < 1)) {
        throw new Error("invalid order items");
      }
      const communeResponse = await this.request(
        "/get/communes",
        "GET",
        { wilaya_id: String(input.wilayaCode) },
        "preflight",
      );
      const communeBody = isRecord(communeResponse.body) && communeResponse.body.data !== undefined
        ? communeResponse.body.data
        : communeResponse.body;
      if (!Array.isArray(communeBody) && !isRecord(communeBody)) {
        throw new Error("unexpected commune response");
      }
      const matches = entries(communeBody).filter((entry): entry is Record<string, unknown> =>
        isRecord(entry)
        && nonEmpty(entry.nom)
        && (!nonEmpty(entry.wilaya_id) || Number(entry.wilaya_id) === input.wilayaCode)
        && normalizePlace(String(entry.nom)) === normalizePlace(input.commune),
      );
      if (matches.length !== 1) throw new Error("commune was not found uniquely");
      commune = matches[0];
      if (input.deliveryMethod === "office" && (Number(commune.has_stop_desk) !== 1 || !nonEmpty(commune.code_postal))) {
        throw new Error("the selected commune has no DHD stop desk code");
      }
      if (input.deliveryMethod !== "home" && input.deliveryMethod !== "office") {
        throw new Error("invalid delivery method");
      }
      if (input.deliveryMethod === "home" && !input.address?.trim()) {
        throw new Error("home delivery requires a street address");
      }
    } catch (error) {
      if (error instanceof DhdProviderError) throw error;
      throw new DhdProviderError(genericErrorMessage("preflight"), {
        phase: "preflight",
        safeToRetry: true,
      });
    }

    const productDescription = input.items.map((item) => {
      const name = (item.productNameEn || item.productNameAr).trim();
      const options = [item.colorName?.trim(), item.size?.trim()].filter(Boolean).join(" / ");
      return `${name}${options ? ` (${options})` : ""} x${item.quantity}`;
    }).join(", ").slice(0, 900);
    const query: Record<string, string> = {
      nom_client: `${input.firstName} ${input.lastName}`.trim(),
      telephone: localPhone,
      adresse: input.address?.trim() || String(commune.nom).trim(),
      code_wilaya: String(input.wilayaCode),
      commune: String(commune.nom).trim(),
      montant: String(Math.round(input.totalPrice)),
      produit: productDescription,
      type: "1",
      stop_desk: input.deliveryMethod === "office" ? "1" : "0",
      reference: input.orderNumber,
    };
    if (input.deliveryMethod === "office") query.code_postal = String(commune.code_postal).trim();

    const response = await this.request("/create/order", "POST", query, "create");
    const body = response.body;
    if (isRecord(body) && body.success === false) throw this.businessError(body, "create");
    if (isRecord(body) && body.status === "error") {
      throw new DhdProviderError(genericErrorMessage("create", response.status), {
        phase: "create",
        safeToRetry: true,
        httpStatus: response.status,
      });
    }
    const trackingNumber = extractTrackingNumber(body);
    if (!trackingNumber) {
      throw new DhdProviderError(genericErrorMessage("create", response.status), {
        phase: "create",
        safeToRetry: false,
        httpStatus: response.status,
      });
    }
    return { trackingNumber };
  }

  async validateShipment(trackingNumber: string): Promise<void> {
    const response = await this.request(
      "/valid/order",
      "POST",
      { tracking: trackingNumber },
      "validate",
    );
    if (!isRecord(response.body) || response.body.success !== false) return;
    const code = nonEmpty(response.body.error) ? String(response.body.error) : undefined;
    if (code === "10001") {
      // DHD's business code means this order has already been validated/handed over.
      throw new DhdProviderError("DHD reports that this tracking number was already validated.", {
        phase: "validate",
        safeToRetry: false,
        code,
        alreadyValidated: true,
        httpStatus: response.status,
      });
    }
    throw this.businessError(response.body, "validate", response.status);
  }

  async trackShipment(trackingNumber: string): Promise<DhdTrackingResult> {
    const response = await this.request(
      "/get/tracking/info",
      "GET",
      { tracking: trackingNumber },
      "track",
    );
    const body = response.body;
    if (isRecord(body) && body.success === false) throw this.businessError(body, "track", response.status);
    const root = isRecord(body) && body.data !== undefined && body.activity === undefined ? body.data : body;

    let info: Record<string, unknown> | undefined;
    if (Array.isArray(root)) {
      const found = root.find((row) => isRecord(row) && nonEmpty(row.tracking) && String(row.tracking).trim() === trackingNumber);
      if (isRecord(found)) info = found;
    } else if (isRecord(root)) {
      if (root.activity !== undefined) {
        if (!nonEmpty(root.tracking) || String(root.tracking).trim() === trackingNumber) info = root;
      } else if (isRecord(root[trackingNumber])) {
        info = root[trackingNumber] as Record<string, unknown>;
      } else if (nonEmpty(root.tracking) && String(root.tracking).trim() === trackingNumber) {
        info = root;
      }
    }
    if (!info) {
      throw new DhdProviderError("DHD did not return tracking information for this number.", {
        phase: "track",
        safeToRetry: true,
        httpStatus: response.status,
      });
    }

    const activities = entries(info.activity).filter(isRecord);
    let currentStatus: DhdParcelStatus = "pending";
    let providerStatus: string | null = null;
    for (const activity of activities) {
      if (nonEmpty(activity.tracking) && String(activity.tracking).trim() !== trackingNumber) continue;
      const nativeStatus = nonEmpty(activity.status) ? String(activity.status).trim() : "";
      if (!nativeStatus || normalizeStatusKey(nativeStatus) === "notificationonorder") continue;
      currentStatus = mapDhdStatus(nativeStatus);
      providerStatus = nativeStatus.slice(0, 100);
    }

    if (!providerStatus && nonEmpty(info.status)) {
      providerStatus = String(info.status).trim().slice(0, 100);
      currentStatus = mapDhdStatus(providerStatus);
    }
    return { status: currentStatus, providerStatus };
  }

  private async request(
    path: string,
    method: "GET" | "POST",
    query: Record<string, string>,
    phase: DhdRequestPhase,
  ): Promise<DhdResponse> {
    const url = new URL(`${DHD_API_BASE}${path}`);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method,
        headers: {
          Authorization: `Bearer ${this.token}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        cache: "no-store",
        redirect: "error",
      });
    } catch {
      throw new DhdProviderError(genericErrorMessage(phase), {
        phase,
        safeToRetry: phase !== "create",
      });
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new DhdProviderError(genericErrorMessage(phase, response.status), {
        phase,
        safeToRetry: phase !== "create" || response.status >= 400 && response.status < 500 && response.status !== 408,
        httpStatus: response.status,
      });
    }

    if (!response.ok) {
      throw new DhdProviderError(genericErrorMessage(phase, response.status), {
        phase,
        safeToRetry: phase !== "create" || response.status >= 400 && response.status < 500 && response.status !== 408,
        httpStatus: response.status,
      });
    }
    return { status: response.status, body };
  }

  private businessError(body: Record<string, unknown>, phase: DhdRequestPhase, httpStatus?: number): DhdProviderError {
    const code = nonEmpty(body.error) ? String(body.error) : undefined;
    return new DhdProviderError(genericErrorMessage(phase, httpStatus), {
      phase,
      // A clear application-level rejection or ordinary 4xx is retryable; a 408/5xx body can
      // still follow a successful side effect, so keep the create claim locked for review.
      safeToRetry: phase === "create" && (httpStatus === undefined || httpStatus < 500 && httpStatus !== 408),
      code,
      httpStatus,
    });
  }
}

export const DHD_API_BASE_URL = DHD_API_BASE;
