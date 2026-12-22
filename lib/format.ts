/**
 * Formatting helpers. Dates and times are *local values of the job's
 * location* — never converted through UTC.
 */
import { format, parse } from "date-fns";

import type { CurrencyCode } from "@/types/database";

/* -------------------------------------------------------------------------- */
/* Dates                                                                      */
/* -------------------------------------------------------------------------- */

/** "2026-12-18" -> Date at local midnight. Never `new Date("2026-12-18")`. */
export function parseLocalDate(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

/** Date -> "2026-12-18" using the local calendar day. */
export function toDateString(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/** "Today" in a given IANA timezone, as "yyyy-MM-dd". */
export function todayInTimezone(timeZone: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function addDaysToDateString(date: string, days: number): string {
  const d = parseLocalDate(date);
  d.setDate(d.getDate() + days);
  return toDateString(d);
}

/** "2026-12-18" -> "Friday" */
export function weekdayOf(date: string): string {
  return format(parseLocalDate(date), "EEEE");
}

/** "2026-12-18" -> "18 Dec 2026" */
export function formatDate(date: string): string {
  return format(parseLocalDate(date), "d MMM yyyy");
}

/** "2026-12-18" -> "Fri 18 Dec" */
export function formatDateShort(date: string): string {
  return format(parseLocalDate(date), "EEE d MMM");
}

/** "2026-12-18" -> "18 Dec" — tight columns where the year is obvious. */
export function formatDateCompact(date: string): string {
  return format(parseLocalDate(date), "d MMM");
}

/** "2026-12-18" -> "18 November Wednesday" style used in WhatsApp messages. */
export function formatDateDayLong(date: string): string {
  return format(parseLocalDate(date), "d MMMM EEEE");
}

/* -------------------------------------------------------------------------- */
/* Times                                                                      */
/* -------------------------------------------------------------------------- */

function parseTime(time: string): Date {
  const normalised = time.length === 5 ? `${time}:00` : time;
  return parse(normalised, "HH:mm:ss", new Date(2000, 0, 1));
}

/** "09:00:00" -> "9:00 AM" */
export function formatTime(time: string): string {
  return format(parseTime(time), "h:mm a");
}

/** "09:00:00" -> "9:00AM" (WhatsApp format, no space) */
export function formatTimeCompact(time: string): string {
  return format(parseTime(time), "h:mma").toUpperCase();
}

/** "09:00:00" -> "09:00" for <input type="time"> */
export function toTimeInputValue(time: string): string {
  return time.slice(0, 5);
}

/* -------------------------------------------------------------------------- */
/* Money — NZD and USD are never mixed                                        */
/* -------------------------------------------------------------------------- */

/**
 * The symbol for any ISO-4217 code, asked of the platform rather than kept in
 * a table we would have to extend for every new country. "narrowSymbol" is
 * what gives "$" for AUD instead of "A$", which is what the dashboard wants:
 * each block already says which currency it is in, and the two are never added
 * together.
 */
const symbols = new Map<string, string>();

export function currencySymbol(currency: CurrencyCode): string {
  const code = (currency || "").toUpperCase();
  if (!code) return "$";
  const cached = symbols.get(code);
  if (cached) return cached;

  let symbol = code;
  try {
    const parts = new Intl.NumberFormat("en", {
      style: "currency",
      currency: code,
      currencyDisplay: "narrowSymbol",
    }).formatToParts(0);
    symbol = parts.find((part) => part.type === "currency")?.value ?? code;
  } catch {
    // Not a currency Intl knows: show the code itself, e.g. "XYZ 40".
    symbol = code;
  }

  // A code standing in for a symbol needs air between it and the number.
  if (/^[A-Z]{3}$/.test(symbol)) symbol = `${symbol} `;
  symbols.set(code, symbol);
  return symbol;
}

/** 260 -> "$260" · 260.5 -> "$260.50" */
export function formatMoney(amount: number, currency: CurrencyCode = "NZD"): string {
  const rounded = Math.round(amount * 100) / 100;
  const body = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
  return `${currencySymbol(currency)}${body}`;
}

/** 260 -> "NZD 260" — use wherever two currencies can appear side by side. */
export function formatMoneyWithCode(amount: number, currency: CurrencyCode): string {
  const rounded = Math.round(amount * 100) / 100;
  const body = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
  return `${currency} ${body}`;
}

/* -------------------------------------------------------------------------- */
/* Phones — stored as text, NZ numbers keep their leading 0                   */
/* -------------------------------------------------------------------------- */

export function digitsOf(phone: string): string {
  return phone.replace(/\D/g, "");
}

/** How a country's numbers dial: its code, and the 0 a local number carries. */
export type DialInfo = { phoneCode: string; trunkPrefix: string | null };

/**
 * Phone numbers are rendered deep inside list rows and search results, far
 * from any place that could fetch a country — so the countries we work in
 * register their dial codes here once per render on the server and once per
 * load in the browser (see components/layout/country-dial-registry.tsx). The
 * two original countries are the starting values, which also keeps the
 * formatting honest if the table cannot be read.
 */
const dials = new Map<string, DialInfo>([
  ["New Zealand", { phoneCode: "+64", trunkPrefix: "0" }],
  ["USA", { phoneCode: "+1", trunkPrefix: null }],
]);

export function registerDialInfo(
  entries: { name: string; phoneCode: string; trunkPrefix: string | null }[],
) {
  for (const entry of entries) {
    if (!entry.name || !entry.phoneCode) continue;
    dials.set(entry.name, { phoneCode: entry.phoneCode, trunkPrefix: entry.trunkPrefix });
  }
}

export function dialInfoFor(country?: string | null): DialInfo | null {
  if (!country) return null;
  return dials.get(country) ?? null;
}

/** Display form: "0275248512" -> "027 524 8512", US -> "+1 432-553-0292". */
export function formatPhone(phone: string, country?: string): string {
  const raw = phone.trim();
  const digits = digitsOf(raw);
  const dial = dialInfoFor(country);

  // North American numbers read as +1 432-553-0292, written or not.
  if (raw.startsWith("+1") || (dial?.phoneCode === "+1" && digits.length === 10)) {
    const d = digits.startsWith("1") ? digits.slice(1) : digits;
    if (d.length === 10) return `+1 ${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
    return raw;
  }

  if (raw.startsWith("+")) return raw;

  // Anywhere that keeps a trunk 0 — NZ, Australia, the UK — groups 3-3-rest.
  const trunk = dial?.trunkPrefix ?? "0";
  if (digits.startsWith(trunk) && digits.length >= 9 && digits.length <= 11) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`.trim();
  }

  return raw;
}

/** tel: / wa.me need an international number without spaces. */
export function toInternationalPhone(phone: string, country: string): string {
  const raw = phone.trim();
  if (raw.startsWith("+")) return `+${digitsOf(raw)}`;

  const digits = digitsOf(raw);
  const dial = dialInfoFor(country);
  // An unknown country gets the digits as they were typed rather than a
  // guessed country code: a wrong number is worse than an unlinked one.
  if (!dial) return digits ? `+${digits}` : "";

  const code = digitsOf(dial.phoneCode);
  let local = digits;

  if (dial.trunkPrefix && local.startsWith(dial.trunkPrefix)) {
    local = local.slice(dial.trunkPrefix.length);
  } else if (local.startsWith(code) && local.length > code.length + 6) {
    // Already written with its country code.
    return `+${local}`;
  }

  return `+${code}${local}`;
}

export function telHref(phone: string, country: string): string {
  return `tel:${toInternationalPhone(phone, country)}`;
}

export function whatsappHref(phone: string, country: string): string {
  return `https://wa.me/${toInternationalPhone(phone, country).replace("+", "")}`;
}

export function mapsHref(parts: { address: string; city: string; postcode?: string | null; country: string }) {
  const query = [parts.address, parts.city, parts.postcode, parts.country]
    .filter(Boolean)
    .join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
