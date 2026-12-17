/**
 * Imports the Excel booking sheet into Supabase.
 *
 *   npm run import:excel              # dry run: prints everything it would do
 *   npm run import:excel -- --commit  # actually writes
 *   npm run import:excel -- --file "C:/path/to/Book.xlsx" --commit
 *
 * Uses the service role key from .env.local. Script only — this key never
 * goes anywhere near client code.
 *
 * Idempotent on booking_number: re-running updates the same rows instead of
 * creating duplicates, so you can fix the sheet and import again.
 *
 * The sheet is messy on purpose (it was filled in by hand over months), so the
 * script normalises as it goes and prints every correction it makes:
 *   - blank rows skipped, double spaces collapsed, values trimmed
 *   - Excel date serials and time fractions turned into local date + time
 *   - the Day column is used to verify each date landed on the right weekday
 *   - state names fixed from the city ("South Island" -> Southland, TX -> Texas)
 *   - phones kept as text, NZ numbers get their leading 0 back
 *   - payment "Pending"/"Outstanding" -> unpaid
 *   - duplicate booking numbers get the next free number
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---------------------------------------------------------------------------
// args
// ---------------------------------------------------------------------------
const argv = process.argv.slice(2);
const commit = argv.includes("--commit");
const fileArg = argv.indexOf("--file");
const filePath =
  fileArg !== -1 && argv[fileArg + 1]
    ? path.resolve(argv[fileArg + 1])
    : path.join(root, "data/Driveway_Detail_Bookings.xlsx");

// ---------------------------------------------------------------------------
// A very small .xlsx reader. An .xlsx is a zip of XML files; Node can inflate,
// so this needs no dependency at all.
// ---------------------------------------------------------------------------
function unzip(buffer) {
  const files = new Map();
  // End of central directory: scan back from the tail for its signature.
  let eocd = -1;
  for (let i = buffer.length - 22; i >= 0 && i > buffer.length - 66000; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) throw new Error("Not a zip file (no end-of-central-directory record).");

  const count = buffer.readUInt16LE(eocd + 10);
  let p = buffer.readUInt32LE(eocd + 16);

  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(p) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(p + 10);
    const compressedSize = buffer.readUInt32LE(p + 20);
    const nameLength = buffer.readUInt16LE(p + 28);
    const extraLength = buffer.readUInt16LE(p + 30);
    const commentLength = buffer.readUInt16LE(p + 32);
    const localOffset = buffer.readUInt32LE(p + 42);
    const name = buffer.toString("utf8", p + 46, p + 46 + nameLength);

    // The local header repeats the name and carries its own extra field.
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const raw = buffer.subarray(start, start + compressedSize);

    files.set(name, method === 0 ? raw : zlib.inflateRawSync(raw));
    p += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

function decodeXmlText(s) {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&");
}

function sharedStrings(xml) {
  if (!xml) return [];
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => decodeXmlText(t[1])).join(""),
  );
}

function columnNumber(ref) {
  const letters = ref.match(/^[A-Z]+/)[0];
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

/** Returns the sheet as an array of rows, each row an array indexed by column (1-based). */
function readSheet(xml, strings) {
  const rows = [];
  for (const rowMatch of xml.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    // The alternation matters: an empty cell is written `<c r="N2"/>`, and a
    // body group that may match nothing would swallow the NEXT cell's value.
    for (const cell of rowMatch[2].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cell[1];
      const body = cell[2] ?? "";
      const ref = attrs.match(/r="([A-Z]+\d+)"/)?.[1];
      if (!ref) continue;
      const type = attrs.match(/t="([^"]+)"/)?.[1];
      const v = body.match(/<v[^>]*>([\s\S]*?)<\/v>/)?.[1];
      let value;
      if (type === "s" && v !== undefined) value = strings[Number(v)];
      else if (type === "inlineStr")
        value = [...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)]
          .map((t) => decodeXmlText(t[1]))
          .join("");
      else if (v !== undefined) value = decodeXmlText(v);
      if (value !== undefined && value !== "") cells[columnNumber(ref)] = value;
    }
    if (cells.length) rows[Number(rowMatch[1])] = cells;
  }
  return rows;
}

function readWorkbook(file) {
  const zip = unzip(fs.readFileSync(file));
  const strings = sharedStrings(zip.get("xl/sharedStrings.xml")?.toString("utf8"));
  const workbook = zip.get("xl/workbook.xml").toString("utf8");
  const rels = zip.get("xl/_rels/workbook.xml.rels").toString("utf8");

  const target = new Map(
    [...rels.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)].map((m) => [m[1], m[2]]),
  );
  const sheets = [...workbook.matchAll(/<sheet[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)].map(
    (m) => ({
      name: decodeXmlText(m[1]),
      path: "xl/" + target.get(m[2]).replace(/^\/?(xl\/)?/, ""),
    }),
  );

  const out = new Map();
  for (const sheet of sheets) {
    out.set(sheet.name, readSheet(zip.get(sheet.path).toString("utf8"), strings));
  }
  return out;
}

// ---------------------------------------------------------------------------
// normalisation
// ---------------------------------------------------------------------------
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const clean = (v) =>
  v === undefined || v === null ? "" : String(v).replace(/\s+/g, " ").trim();

/** Excel stores dates as days since 1899-12-30. Date maths only, never a parsed string. */
function serialToDate(serial) {
  const ms = Math.round(Number(serial)) * 86400000;
  const d = new Date(Date.UTC(1899, 11, 30) + ms);
  return {
    iso: d.toISOString().slice(0, 10),
    weekday: WEEKDAYS[d.getUTCDay()],
  };
}

/** 0.375 -> "09:00:00". Rounded to the nearest minute. */
function fractionToTime(fraction) {
  const minutes = Math.round(Number(fraction) * 24 * 60);
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  return `${h}:${m}:00`;
}

/**
 * Phones stay text. A NZ mobile typed into Excel as a number lost its leading
 * zero, so give it back; US numbers are 10 digits and must NOT get one.
 */
function normalisePhone(raw, country) {
  const value = clean(raw);
  if (!value) return { value, note: null };
  if (value.startsWith("+")) return { value, note: null };

  const digits = value.replace(/\D/g, "");
  if (country === "New Zealand") {
    if (!value.startsWith("0") && digits.length === 9) {
      return { value: `0${digits}`, note: `leading 0 restored (${value} -> 0${digits})` };
    }
    return { value, note: null };
  }
  if (digits.length === 10) {
    const formatted = `+1 ${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
    return value === formatted
      ? { value, note: null }
      : { value: formatted, note: `US number formatted (${value} -> ${formatted})` };
  }
  return { value, note: null };
}

const JOB_STATUS = {
  done: "done",
  pending: "pending",
  reschedule: "reschedule",
  rescheduled: "reschedule",
  "to reschedule": "reschedule",
  cancelled: "cancelled",
  canceled: "cancelled",
};

// "Pending" in the sheet's payment column means the money has not arrived.
const PAYMENT_STATUS = {
  paid: "paid",
  unpaid: "unpaid",
  pending: "unpaid",
  outstanding: "unpaid",
  "not paid": "unpaid",
};

// ---------------------------------------------------------------------------
// read the sheet
// ---------------------------------------------------------------------------
if (!fs.existsSync(filePath)) {
  console.error(`No such file: ${filePath}`);
  process.exit(1);
}

const book = readWorkbook(filePath);
const sheet = book.get("Bookings");
if (!sheet) {
  console.error(`No "Bookings" sheet in ${path.basename(filePath)}.`);
  process.exit(1);
}

const headerRow = sheet.findIndex((row) => row && clean(row[1]) === "#");
if (headerRow === -1) {
  console.error('Could not find the header row (a cell with "#" in column A).');
  process.exit(1);
}
const header = sheet[headerRow];
const columnOf = (name) => header.findIndex((h) => clean(h).toLowerCase() === name.toLowerCase());

const COLUMNS = {
  number: columnOf("#"),
  date: columnOf("Date"),
  day: columnOf("Day"),
  time: columnOf("Time"),
  name: columnOf("Customer Name"),
  phone: columnOf("Phone"),
  address: columnOf("Address"),
  city: columnOf("City"),
  state: columnOf("State / Region"),
  postcode: columnOf("ZIP / Postcode"),
  country: columnOf("Country"),
  vehicle: columnOf("Vehicle"),
  service: columnOf("Service"),
  addon: columnOf("Add-on"),
  servicePrice: columnOf("Service Price"),
  travel: columnOf("Travel Charge"),
  jobStatus: columnOf("Job Status"),
  paymentStatus: columnOf("Payment Status"),
  notes: columnOf("Notes"),
};
for (const [key, index] of Object.entries(COLUMNS)) {
  if (index === -1) {
    console.error(`The sheet is missing a column this import needs: ${key}`);
    process.exit(1);
  }
}

// The locations file is the authority on which state a city belongs to; the
// sheet's own state column is inconsistent ("South Island", "TX").
const locationData = JSON.parse(
  fs.readFileSync(path.join(root, "supabase/data/locations.json"), "utf8"),
);
const cityIndex = new Map();
for (const country of locationData.countries) {
  for (const state of country.states) {
    for (const city of state.cities) {
      const name = typeof city === "string" ? city : city.name;
      cityIndex.set(`${country.name}|${name.toLowerCase()}`, {
        country: country.name,
        state: state.name,
      });
    }
  }
}

const COUNTRY_ALIASES = {
  usa: "USA",
  us: "USA",
  "united states": "USA",
  "new zealand": "New Zealand",
  nz: "New Zealand",
};

const rows = [];
const notes = [];
const problems = [];
const usedNumbers = new Set();
let nextFreeNumber = 0;

for (let r = headerRow + 1; r < sheet.length; r++) {
  const row = sheet[r];
  if (!row) continue;

  const name = clean(row[COLUMNS.name]);
  const rawDate = clean(row[COLUMNS.date]);
  if (!name && !rawDate) continue; // blank row
  if (!name || !rawDate) {
    problems.push(`Row ${r}: skipped, it has no ${name ? "date" : "customer name"}.`);
    continue;
  }

  const label = `Row ${r} (${name})`;
  const rawCountry = clean(row[COLUMNS.country]);
  const country = COUNTRY_ALIASES[rawCountry.toLowerCase()] ?? rawCountry;
  if (country !== "New Zealand" && country !== "USA") {
    problems.push(`${label}: unknown country "${rawCountry}", row skipped.`);
    continue;
  }
  const currency = country === "USA" ? "USD" : "NZD";

  const { iso, weekday } = serialToDate(rawDate);
  const sheetDay = clean(row[COLUMNS.day]);
  if (sheetDay && sheetDay !== weekday) {
    problems.push(`${label}: sheet says ${sheetDay} but ${iso} is a ${weekday}. Using ${iso}.`);
  }

  const city = clean(row[COLUMNS.city]);
  const resolved = cityIndex.get(`${country}|${city.toLowerCase()}`);
  const sheetState = clean(row[COLUMNS.state]);
  let state = sheetState;
  if (resolved) {
    state = resolved.state;
    if (sheetState !== state) notes.push(`${label}: state "${sheetState}" -> "${state}".`);
  } else {
    problems.push(`${label}: city "${city}" is not in the locations list; keeping "${sheetState}".`);
  }

  const phone = normalisePhone(row[COLUMNS.phone], country);
  if (phone.note) notes.push(`${label}: ${phone.note}`);

  const rawName = String(row[COLUMNS.name]);
  if (rawName !== name) notes.push(`${label}: name tidied ("${rawName}" -> "${name}").`);

  const address = clean(row[COLUMNS.address]);
  const rawAddress = String(row[COLUMNS.address] ?? "");
  if (rawAddress !== address) notes.push(`${label}: address tidied.`);

  const jobStatusRaw = clean(row[COLUMNS.jobStatus]).toLowerCase();
  const jobStatus = JOB_STATUS[jobStatusRaw] ?? "pending";
  if (!JOB_STATUS[jobStatusRaw]) {
    problems.push(`${label}: job status "${jobStatusRaw}" not recognised, saved as pending.`);
  }

  const paymentRaw = clean(row[COLUMNS.paymentStatus]).toLowerCase();
  const paymentStatus = PAYMENT_STATUS[paymentRaw] ?? "unpaid";
  if (!PAYMENT_STATUS[paymentRaw]) {
    problems.push(`${label}: payment status "${paymentRaw}" not recognised, saved as unpaid.`);
  }
  if (paymentRaw === "pending" || paymentRaw === "outstanding") {
    notes.push(`${label}: payment "${paymentRaw}" -> unpaid.`);
  }

  const addonName = clean(row[COLUMNS.addon]);
  const addons = addonName ? [{ name: addonName, price: 0 }] : [];
  if (addonName) {
    problems.push(`${label}: add-on "${addonName}" has no price in the sheet, imported at 0.`);
  }

  let bookingNumber = Number(clean(row[COLUMNS.number]));
  if (!Number.isInteger(bookingNumber) || bookingNumber < 1) bookingNumber = 0;
  nextFreeNumber = Math.max(nextFreeNumber, bookingNumber);
  if (bookingNumber && usedNumbers.has(bookingNumber)) {
    const taken = bookingNumber;
    bookingNumber = 0; // assigned after the loop, once the highest is known
    problems.push(`${label}: booking number ${taken} is already used; it gets a new number.`);
  }
  if (bookingNumber) usedNumbers.add(bookingNumber);

  rows.push({
    sheetRow: r,
    booking_number: bookingNumber,
    booking_date: iso,
    booking_time: fractionToTime(row[COLUMNS.time] ?? 0.375),
    customer_name: name,
    phone: phone.value,
    address,
    city,
    state,
    postcode: clean(row[COLUMNS.postcode]) || null,
    country,
    currency,
    vehicle: clean(row[COLUMNS.vehicle]),
    service_name: clean(row[COLUMNS.service]) || "Interior + Exterior",
    addons,
    service_price: Number(clean(row[COLUMNS.servicePrice]) || 0),
    travel_charge: Number(clean(row[COLUMNS.travel]) || 0),
    job_status: jobStatus,
    cancellation_reason: jobStatus === "cancelled" ? "cancelled_by_client" : null,
    payment_status: paymentStatus,
    notes: clean(row[COLUMNS.notes]) || null,
    source: "import",
  });
}

// Rows that lost their number to a duplicate get the next free one.
for (const row of rows) {
  if (row.booking_number) continue;
  do nextFreeNumber += 1;
  while (usedNumbers.has(nextFreeNumber));
  row.booking_number = nextFreeNumber;
  usedNumbers.add(nextFreeNumber);
  notes.push(`Row ${row.sheetRow} (${row.customer_name}): given booking number ${nextFreeNumber}.`);
}

// ---------------------------------------------------------------------------
// report
// ---------------------------------------------------------------------------
const money = (n) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const totals = {};
for (const row of rows) {
  const t = (totals[row.currency] ??= {
    bookings: 0,
    done: 0,
    pending: 0,
    reschedule: 0,
    cancelled: 0,
    booked: 0,
    paid: 0,
    outstanding: 0,
    upcoming: 0,
  });
  const amount = row.service_price + row.travel_charge;
  t.bookings += 1;
  t[row.job_status] += 1;
  if (row.job_status !== "cancelled") {
    t.booked += amount;
    if (row.payment_status === "paid") t.paid += amount;
    if (row.job_status === "done" && row.payment_status === "unpaid") t.outstanding += amount;
    // "Upcoming" matches the Summary sheet: jobs still marked pending.
    if (row.job_status === "pending") t.upcoming += amount;
  }
}

console.log(`\nFile:  ${filePath}`);
console.log(`Mode:  ${commit ? "COMMIT (writing to Supabase)" : "DRY RUN (nothing is written)"}`);
console.log(`Rows:  ${rows.length} bookings read\n`);

console.log("Bookings to import");
console.log("------------------");
for (const row of [...rows].sort((a, b) => a.booking_number - b.booking_number)) {
  console.log(
    `#${String(row.booking_number).padStart(2)} ${row.booking_date} ${row.booking_time.slice(0, 5)} ` +
      `${row.customer_name.padEnd(30).slice(0, 30)} ${row.city.padEnd(13)} ` +
      `${money(row.service_price + row.travel_charge).padStart(7)} ${row.currency} ` +
      `${row.job_status}/${row.payment_status}`,
  );
}

if (notes.length) {
  console.log("\nNormalised (expected, no action needed)");
  console.log("---------------------------------------");
  for (const note of notes) console.log(`  ${note}`);
}
if (problems.length) {
  console.log("\nWorth a look");
  console.log("------------");
  for (const problem of problems) console.log(`  ${problem}`);
}

console.log("\nTotals per currency (never added together)");
console.log("------------------------------------------");
for (const [currency, t] of Object.entries(totals)) {
  console.log(
    `  ${currency}: ${t.bookings} bookings | done ${t.done}, pending ${t.pending}, ` +
      `reschedule ${t.reschedule}, cancelled ${t.cancelled}`,
  );
  console.log(
    `       booked ${money(t.booked)} | paid ${money(t.paid)} | ` +
      `outstanding ${money(t.outstanding)} | upcoming ${money(t.upcoming)}`,
  );
}

if (!commit) {
  console.log("\nNothing was written. Re-run with --commit to import.\n");
  process.exit(0);
}

// ---------------------------------------------------------------------------
// write
// ---------------------------------------------------------------------------
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (.env.local).");
  process.exit(1);
}
const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const payload = rows.map((row) => {
  const copy = { ...row };
  delete copy.sheetRow; // only used for the report
  return copy;
});
const { error } = await supabase
  .from("bookings")
  .upsert(payload, { onConflict: "booking_number" });

if (error) {
  console.error("\nImport failed:", error.message);
  process.exit(1);
}

const { count } = await supabase
  .from("bookings")
  .select("*", { count: "exact", head: true })
  .is("deleted_at", null);

console.log(`\nImported ${rows.length} bookings. The table now holds ${count} live bookings.`);

/**
 * The rows above carry their own numbers from the sheet, which the sequence
 * behind booking_number knows nothing about — so the next booking added in the
 * app would try to reuse a number that is already taken.
 *
 * setval() would be one line of SQL, but the REST API cannot run SQL, and
 * making you open the SQL editor after every import is a poor trade. So the
 * sequence is wound forward the only way the API allows: ask for a number,
 * throw the row away, repeat. The probe rows never survive the function, and
 * their activity log goes with them (on delete cascade).
 */
async function syncBookingNumberSequence(highest) {
  for (let attempt = 0; attempt < 500; attempt++) {
    const { data, error } = await supabase
      .from("bookings")
      .insert({
        booking_date: "1900-01-01",
        booking_time: "00:00:00",
        customer_name: "sequence probe",
        phone: "0",
        address: "-",
        city: "-",
        state: "-",
        country: "New Zealand",
        currency: "NZD",
        vehicle: "-",
        service_name: "-",
      })
      .select("id, booking_number")
      .single();

    if (error) {
      // A number that is already taken: the sequence is still behind, so the
      // insert failed on the unique index. Try the next one.
      if (error.code === "23505") continue;
      return { ok: false, message: error.message };
    }

    await supabase.from("bookings").delete().eq("id", data.id);
    if (data.booking_number > highest) return { ok: true, next: data.booking_number };
  }
  return { ok: false, message: "gave up after 500 attempts" };
}

const highest = Math.max(...usedNumbers);
const sequence = await syncBookingNumberSequence(highest);
if (sequence.ok) {
  console.log(`Booking numbers are in step: the next new booking will be #${sequence.next}.\n`);
} else {
  console.log(
    `\nCould not wind the booking number sequence forward (${sequence.message}).\n` +
      `Run this once in the Supabase SQL editor instead:\n` +
      `  select setval('public.bookings_booking_number_seq', ${highest});\n`,
  );
}
