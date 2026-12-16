export const DEFAULT_STORE_CONTACT = {
  phone: "0555970149",
  whatsappNumber: "+213555970149",
} as const;

/** Return a tel: URL for the exact phone setting, without display-only separators. */
export function getTelephoneHref(phone: string | null | undefined): string | null {
  if (!phone) return null;

  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;

  return `tel:${trimmed.startsWith("+") ? "+" : ""}${digits}`;
}

/**
 * Convert a local Algerian number or an international number into the digits
 * accepted by wa.me. Admin settings may contain spaces, a leading +, or 00.
 */
export function normalizeWhatsAppNumber(phone: string | null | undefined): string {
  if (!phone) return "";

  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }
  if (digits.startsWith("0")) {
    digits = `213${digits.slice(1)}`;
  }

  return digits;
}

export function getWhatsAppHref(
  phone: string | null | undefined,
  message?: string,
): string | null {
  const number = normalizeWhatsAppNumber(phone);
  if (!number) return null;

  const messageQuery = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${number}${messageQuery}`;
}
