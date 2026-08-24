/**
 * Accounts are keyed by phone number, not email.
 *
 * Supabase Auth still wants an email address, so every account gets a synthetic
 * one built from the number. It is never shown to anyone and no mail is ever
 * sent to it - the address exists purely so Auth has something to key on.
 */

const SYNTHETIC_DOMAIN = "benchwarmers.local";

/**
 * Israeli mobile, however it was typed: "050-123 4567", "+972 50 1234567",
 * "50-1234567" all come back as "0501234567". null when it is not a number
 * anyone could be reached on.
 */
export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("972")) digits = "0" + digits.slice(3);
  if (/^5\d{8}$/.test(digits)) digits = "0" + digits; // typed without the zero
  return /^05\d{8}$/.test(digits) ? digits : null;
}

/** The address Auth keys the account on. Not an inbox - see the note above. */
export function phoneToEmail(phone: string) {
  return `${phone}@${SYNTHETIC_DOMAIN}`;
}

/** "0501234567" -> "050-1234567", for showing it back to the player. */
export function formatPhone(raw: string | null | undefined) {
  if (!raw) return "";
  const p = normalizePhone(raw);
  return p ? `${p.slice(0, 3)}-${p.slice(3)}` : raw;
}
