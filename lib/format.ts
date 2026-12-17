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

export const CURRENCY_SYMBOL: Record<CurrencyCode, string> = { NZD: "$", USD: "$" };

export function currencyForCountry(country: string): CurrencyCode {
  return country === "New Zealand" ? "NZD" : "USD";
}

/** 260 -> "$260" · 260.5 -> "$260.50" */
export function formatMoney(amount: number, currency: CurrencyCode = "NZD"): string {
  const rounded = Math.round(amount * 100) / 100;
  const body = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
  return `${CURRENCY_SYMBOL[currency]}${body}`;
}

/** 260 -> "NZD 260" — use wherever both currencies can appear side by side. */
export function formatMoneyWithCode(amount: number, currency: CurrencyCode): string {
  return `${currency} ${formatMoney(amount, currency).replace(CURRENCY_SYMBOL[currency], "")}`;
}

/* -------------------------------------------------------------------------- */
/* Phones — stored as text, NZ numbers keep their leading 0                   */
/* -------------------------------------------------------------------------- */

export function digitsOf(phone: string): string {
  return phone.replace(/\D/g, "");
}

/** Display form: "0275248512" -> "027 524 8512", US -> "+1 432-553-0292". */
export function formatPhone(phone: string, country?: string): string {
  const raw = phone.trim();
  const digits = digitsOf(raw);

  if (raw.startsWith("+1") || (country === "USA" && digits.length === 10)) {
    const d = digits.startsWith("1") ? digits.slice(1) : digits;
    if (d.length === 10) return `+1 ${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
    return raw;
  }

  if (digits.startsWith("0") && digits.length >= 9 && digits.length <= 11) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`.trim();
  }

  return raw;
}

/** tel: / wa.me need an international number without spaces. */
export function toInternationalPhone(phone: string, country: string): string {
  const raw = phone.trim();
  if (raw.startsWith("+")) return `+${digitsOf(raw)}`;
  const digits = digitsOf(raw);

  if (country === "New Zealand") {
    return `+64${digits.replace(/^0/, "")}`;
  }
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return `+${digits}`;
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
