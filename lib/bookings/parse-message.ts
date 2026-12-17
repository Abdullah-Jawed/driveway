/**
 * Turns a pasted WhatsApp message back into booking fields.
 *
 * The messages this reads are the ones the business already sends:
 *
 *   Name : Slader Niue
 *   Address : 79 Avon Road, Clifton, Invercargill 9812
 *   Phone number : 0275248512
 *   Job : Subaru S4 (interior+exterior)
 *   Price : $260
 *   Date/Day : 18 November Wednesday
 *   Time : 9:00AM
 *
 * …but a real inbox is messier than that: labels come in a dozen spellings,
 * the colon is sometimes a dash, the value sometimes sits on the next line,
 * and plenty of enquiries arrive with no labels at all. Nothing here throws —
 * whatever can be read is returned, and the rest is reported as missing so the
 * form can ask for it.
 *
 * Pure functions only: no database, no clock of its own (pass `today`), so the
 * unit tests in parse-message.test.ts can pin every case.
 */

export type ParsedBooking = {
  customer_name?: string;
  phone?: string;
  address?: string;
  city?: string;
  postcode?: string;
  vehicle?: string;
  service_name?: string;
  addons?: string[];
  price?: number;
  booking_date?: string; // yyyy-MM-dd
  booking_time?: string; // HH:mm
  notes?: string;
};

export type ParseOptions = {
  /** Cities we work in, so "Invercargill 9812" is recognised as a city. */
  cities?: string[];
  /** Service names from the catalogue, to map "interior+exterior" onto one. */
  services?: string[];
  /** Reference day for "tomorrow" and for guessing a missing year. */
  today?: string; // yyyy-MM-dd
};

export type ParseResult = {
  values: ParsedBooking;
  /** Fields that were read, in the order a person would check them. */
  found: (keyof ParsedBooking)[];
  /** Fields the form still needs. */
  missing: string[];
  /** Things worth a second look — an ambiguous date, an unreadable price. */
  warnings: string[];
};

/* -------------------------------------------------------------------------- */
/* Labels                                                                     */
/* -------------------------------------------------------------------------- */

type Field = "name" | "phone" | "address" | "job" | "price" | "date" | "time" | "notes";

/** Longest spellings first: "phone number" must win over "phone". */
const LABELS: [Field, string[]][] = [
  ["name", ["customer name", "client name", "customer", "client", "name"]],
  [
    "phone",
    ["phone number", "contact number", "mobile number", "phone no", "contact", "mobile", "number", "phone", "cell", "ph"],
  ],
  ["address", ["full address", "street address", "address", "location", "addr"]],
  ["job", ["job", "vehicle", "service", "car", "work"]],
  ["price", ["total price", "price", "amount", "total", "cost", "charge", "quote", "fee"]],
  ["date", ["date/day", "date / day", "booking date", "date", "day"]],
  ["time", ["start time", "booking time", "time", "at"]],
  ["notes", ["notes", "note", "extra", "comments", "comment"]],
];

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

/* -------------------------------------------------------------------------- */
/* Small helpers                                                              */
/* -------------------------------------------------------------------------- */

function clean(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  return [31, isLeap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 31;
}

/** Date strings sort chronologically, so plain string compare is enough. */
function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const moved = new Date(Date.UTC(y, m - 1, d + days));
  return `${moved.getUTCFullYear()}-${pad(moved.getUTCMonth() + 1)}-${pad(moved.getUTCDate())}`;
}

function systemToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/* -------------------------------------------------------------------------- */
/* Field parsers — each one is exported so the tests can hit it directly       */
/* -------------------------------------------------------------------------- */

/**
 * Keeps New Zealand's leading zero and leaves a US number international.
 * Anything unrecognisable comes back trimmed rather than mangled.
 */
export function parsePhone(raw: string): string | undefined {
  const text = raw.trim();
  if (!text) return undefined;

  const digits = text.replace(/\D/g, "");
  if (digits.length < 7) return undefined;

  // +64 27 524 8512 / 0064… -> 0275248512
  if (/^(\+?64|0064)/.test(text.replace(/\s/g, ""))) {
    const local = digits.replace(/^(0064|64)/, "");
    return `0${local}`;
  }

  // +1 432 888 0139 -> +14328880139
  if (text.trim().startsWith("+1") || (digits.length === 11 && digits.startsWith("1"))) {
    return `+${digits}`;
  }

  // 275248512 — a New Zealand mobile that lost its zero in the copy-paste.
  if (digits.length === 9 && digits.startsWith("2")) return `0${digits}`;

  return digits;
}

export type ParsedAddress = { address?: string; city?: string; postcode?: string };

/**
 * "79 Avon Road, Clifton, Invercargill 9812" ->
 *   address "79 Avon Road, Clifton", city "Invercargill", postcode "9812"
 *
 * A known city is matched wherever it appears; without that list the last
 * comma-separated part is taken as the city, which is how these are written.
 */
export function parseAddress(raw: string, cities: string[] = []): ParsedAddress {
  const text = clean(raw).replace(/[,\s]+$/, "");
  if (!text) return {};

  let postcode: string | undefined;
  // A postcode sits at the end: 4 digits (NZ) or 5 (US), never a street number.
  const postcodeMatch = text.match(/\b(\d{4,5})\s*$/);
  let body = text;
  if (postcodeMatch) {
    postcode = postcodeMatch[1];
    body = text.slice(0, postcodeMatch.index).replace(/[,\s]+$/, "");
  }

  const known = cities.find((city) => {
    const needle = city.trim().toLowerCase();
    return needle.length > 0 && new RegExp(`(^|[,\\s])${escapeRegExp(needle)}([,\\s]|$)`, "i").test(body);
  });

  if (known) {
    const pattern = new RegExp(`\\s*,?\\s*${escapeRegExp(known)}\\s*,?\\s*$`, "i");
    const street = body.replace(pattern, "").replace(/[,\s]+$/, "");
    return {
      address: street || body,
      city: known,
      postcode,
    };
  }

  const parts = body
    .split(",")
    .map((part) => clean(part))
    .filter(Boolean);

  if (parts.length >= 2) {
    const city = parts[parts.length - 1];
    return { address: parts.slice(0, -1).join(", "), city, postcode };
  }

  return { address: body, postcode };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type ParsedJob = { vehicle?: string; service_name?: string; addons?: string[] };

/**
 * "Subaru S4 (interior+exterior+seats shampoo)" ->
 *   vehicle "Subaru S4", service "Interior + Exterior", addons ["seats shampoo"]
 */
export function parseJob(raw: string, services: string[] = []): ParsedJob {
  const text = clean(raw);
  if (!text) return {};

  const match = text.match(/^(.*?)[([]([^)\]]*)[)\]]\s*$/);
  if (!match) return { vehicle: text };

  const vehicle = clean(match[1]).replace(/[-–:]+$/, "").trim();
  const pieces = match[2]
    .split(/[+,/]/)
    .map((piece) => clean(piece))
    .filter(Boolean);

  if (pieces.length === 0) return { vehicle: vehicle || text };

  // The service's own name holds a plus sign ("interior+exterior"), so the
  // split cannot simply hand the first piece over: take the longest run of
  // pieces that matches a real service, and treat whatever is left as add-ons.
  for (let take = pieces.length; take >= 1; take -= 1) {
    const service = matchService(pieces.slice(0, take).join("+"), services);
    if (service) {
      return { vehicle: vehicle || undefined, service_name: service, addons: pieces.slice(take) };
    }
  }

  const [first, ...rest] = pieces;
  return {
    vehicle: vehicle || undefined,
    service_name: titleCase(first),
    addons: rest,
  };
}

/** "interior+exterior" and "Interior + Exterior" are the same service. */
export function matchService(value: string, services: string[]): string | undefined {
  const squash = (text: string) => text.toLowerCase().replace(/[\s+&]/g, "");
  const needle = squash(value);
  return services.find((service) => squash(service) === needle);
}

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** "$260", "NZ$1,260.50", "260 nzd" -> 260 / 1260.5 / 260 */
export function parsePrice(raw: string): number | undefined {
  const match = clean(raw).match(/-?\d[\d,]*(?:\.\d+)?/);
  if (!match) return undefined;
  const value = Number(match[0].replace(/,/g, ""));
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

export type ParsedDate = { date?: string; ambiguous?: boolean };

/**
 * Reads the date spellings these messages actually use: "18 November
 * Wednesday", "18 Nov 2026", "2026-11-18", "18/11", "today", "tomorrow".
 *
 * A missing year is filled with the one that keeps the booking in the future,
 * because that is what a booking message always means.
 *
 * "05/06" is a real ambiguity — day-first here, since that is how it is
 * written in New Zealand — and comes back flagged so the UI can say so.
 */
export function parseDate(raw: string, today: string = systemToday()): ParsedDate {
  const text = clean(raw).toLowerCase();
  if (!text) return {};

  if (/\btoday\b/.test(text)) return { date: today };
  if (/\btomorrow\b/.test(text)) return { date: addDays(today, 1) };

  // 2026-11-18
  const iso = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) return { date: build(Number(iso[1]), Number(iso[2]), Number(iso[3])) };

  // 18 November 2026 / November 18 / 18th Nov
  const monthName = findMonth(text);
  if (monthName) {
    const { month, rest } = monthName;
    const day = rest.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/);
    if (day) {
      const yearMatch = text.match(/\b(20\d{2})\b/);
      const year = yearMatch ? Number(yearMatch[1]) : guessYear(month, Number(day[1]), today);
      return { date: build(year, month, Number(day[1])) };
    }
  }

  // 18/11/2026, 18-11-26, 18.11
  const numeric = text.match(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/);
  if (numeric) {
    const first = Number(numeric[1]);
    const second = Number(numeric[2]);
    const yearPart = numeric[3];
    const year = yearPart
      ? Number(yearPart.length === 2 ? `20${yearPart}` : yearPart)
      : guessYear(second, first, today);
    const date = build(year, second, first);
    return { date, ambiguous: second <= 12 && first <= 12 && first !== second };
  }

  return {};
}

function build(year: number, month: number, day: number): string | undefined {
  if (month < 1 || month > 12) return undefined;
  if (day < 1 || day > daysInMonth(year, month)) return undefined;
  return `${year}-${pad(month)}-${pad(day)}`;
}

function findMonth(text: string): { month: number; rest: string } | undefined {
  for (let index = 0; index < MONTHS.length; index += 1) {
    const full = MONTHS[index];
    const pattern = new RegExp(`\\b${full.slice(0, 3)}[a-z]*\\b`, "i");
    const match = text.match(pattern);
    if (match && full.startsWith(match[0].toLowerCase().slice(0, 3))) {
      return { month: index + 1, rest: text.replace(pattern, " ") };
    }
  }
  return undefined;
}

/** A bare "18 November" means the next 18 November, not one in the past. */
function guessYear(month: number, day: number, today: string): number {
  const year = Number(today.slice(0, 4));
  const candidate = build(year, month, day);
  if (candidate && candidate >= today) return year;
  return year + 1;
}

/** "9:00AM", "9am", "9.30 am", "14:30", "2 pm" -> "09:00" / "09:30" / "14:30" */
export function parseTime(raw: string): string | undefined {
  const text = clean(raw).toLowerCase();
  if (!text) return undefined;

  const match = text.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/);
  if (!match) return undefined;

  let hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  const suffix = match[3];

  if (minute > 59) return undefined;

  if (suffix === "pm" && hour < 12) hour += 12;
  if (suffix === "am" && hour === 12) hour = 0;
  // Without am/pm, a detailing job at "7" is 7am and at "17" is 5pm.
  if (hour > 23) return undefined;

  return `${pad(hour)}:${pad(minute)}`;
}

/* -------------------------------------------------------------------------- */
/* The message as a whole                                                     */
/* -------------------------------------------------------------------------- */

/** Pulls "Label : value" pairs, including the value-on-the-next-line form. */
function readLabelled(text: string): Partial<Record<Field, string>> {
  const found: Partial<Record<Field, string>> = {};
  const lines = text.split(/\r?\n/);

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    // "Name : X", "Name- X", "Name = X"; a bare "Name" takes the next line.
    const split = trimmed.match(/^([A-Za-z/ .]{2,22}?)\s*[:：=–-]\s*(.*)$/);
    const label = (split ? split[1] : trimmed).toLowerCase().replace(/[^a-z/ ]/g, "").trim();
    const field = labelFor(label);
    if (!field || found[field] !== undefined) return;

    const inline = split ? clean(split[2]) : "";
    if (inline) {
      found[field] = inline;
      return;
    }

    // Only a bare label on this line: the value is on the next one.
    if (!split) {
      const next = lines[index + 1]?.trim();
      if (next && !labelFor(next.toLowerCase().split(/[:：=]/)[0].trim())) {
        found[field] = clean(next);
      }
    }
  });

  return found;
}

function labelFor(label: string): Field | undefined {
  if (!label) return undefined;
  for (const [field, spellings] of LABELS) {
    if (spellings.includes(label)) return field;
  }
  return undefined;
}

/**
 * Nothing was labelled — a plain enquiry. Pick out what can be recognised on
 * its own: a phone number, a dollar amount, a date, a time.
 */
function readUnlabelled(text: string, today: string): Partial<Record<Field, string>> {
  const found: Partial<Record<Field, string>> = {};

  const phone = text.match(/(\+?\d[\d\s().-]{6,}\d)/);
  if (phone) found.phone = phone[1];

  const price = text.match(/(?:\$|\bnzd?\b|\busd?\b)\s*\d[\d,]*(?:\.\d+)?/i);
  if (price) found.price = price[0];

  const date = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => parseDate(line, today).date !== undefined);
  if (date) found.date = date;

  const time = text.match(/\b\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b/i);
  if (time) found.time = time[0];

  return found;
}

const ORDER: (keyof ParsedBooking)[] = [
  "customer_name",
  "phone",
  "address",
  "city",
  "postcode",
  "vehicle",
  "service_name",
  "addons",
  "price",
  "booking_date",
  "booking_time",
  "notes",
];

const REQUIRED: { key: keyof ParsedBooking; label: string }[] = [
  { key: "customer_name", label: "name" },
  { key: "phone", label: "phone" },
  { key: "address", label: "address" },
  { key: "vehicle", label: "vehicle" },
  { key: "price", label: "price" },
  { key: "booking_date", label: "date" },
  { key: "booking_time", label: "time" },
];

export function parseBookingMessage(message: string, options: ParseOptions = {}): ParseResult {
  const today = options.today ?? systemToday();
  const text = (message ?? "").replace(/ /g, " ");
  const warnings: string[] = [];

  const labelled = readLabelled(text);
  const raw = Object.keys(labelled).length > 0 ? labelled : readUnlabelled(text, today);

  const values: ParsedBooking = {};

  if (raw.name) values.customer_name = raw.name.replace(/[.,;]+$/, "").trim();

  if (raw.phone) {
    const phone = parsePhone(raw.phone);
    if (phone) values.phone = phone;
    else warnings.push(`Could not read the phone number "${clean(raw.phone)}".`);
  }

  if (raw.address) {
    const address = parseAddress(raw.address, options.cities);
    if (address.address) values.address = address.address;
    if (address.city) values.city = address.city;
    if (address.postcode) values.postcode = address.postcode;
  }

  if (raw.job) {
    const job = parseJob(raw.job, options.services);
    if (job.vehicle) values.vehicle = job.vehicle;
    if (job.service_name) values.service_name = job.service_name;
    if (job.addons?.length) values.addons = job.addons;
  }

  if (raw.price) {
    const price = parsePrice(raw.price);
    if (price !== undefined) values.price = price;
    else warnings.push(`Could not read the price "${clean(raw.price)}".`);
  }

  if (raw.date) {
    const date = parseDate(raw.date, today);
    if (date.date) {
      values.booking_date = date.date;
      if (date.ambiguous) {
        warnings.push(
          `"${clean(raw.date)}" was read as day/month — check the date before saving.`,
        );
      }
    } else {
      warnings.push(`Could not read the date "${clean(raw.date)}".`);
    }
  }

  if (raw.time) {
    const time = parseTime(raw.time);
    if (time) values.booking_time = time;
    else warnings.push(`Could not read the time "${clean(raw.time)}".`);
  }

  if (raw.notes) values.notes = clean(raw.notes);

  const found = ORDER.filter((key) => values[key] !== undefined);
  const missing = REQUIRED.filter((entry) => values[entry.key] === undefined).map(
    (entry) => entry.label,
  );

  return { values, found, missing, warnings };
}
