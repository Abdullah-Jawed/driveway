/**
 * Hand-maintained mirror of supabase/migrations/0001_init.sql.
 * Keep both in sync: every schema change lands in a migration *and* here.
 */

export type JobStatus = "pending" | "reschedule" | "done" | "cancelled";
export type PaymentStatus = "paid" | "unpaid";
export type CancellationReason = "cancelled_by_client" | "cancelled_by_technician";
/**
 * An ISO-4217 code. Not a union of two: a country carries its own currency
 * now, so NZD, USD, AUD and whatever comes next are all just codes.
 */
export type CurrencyCode = string;
export type BookingSource = "manual" | "whatsapp_paste" | "import";

export type BookingAddon = {
  name: string;
  price: number;
};

export type Json = string | number | boolean | null | { [key: string]: Json } | Json[];

type Timestamps = {
  created_at: string;
  updated_at: string;
};

export type BookingRow = {
  id: string;
  booking_number: number;
  booking_date: string; // yyyy-MM-dd, local to the job's location
  booking_time: string; // HH:mm:ss, local to the job's location
  customer_name: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  postcode: string | null;
  country: string;
  currency: CurrencyCode;
  vehicle: string;
  service_name: string;
  addons: BookingAddon[];
  service_price: number;
  addons_total: number;
  travel_charge: number;
  total_amount: number; // generated: service_price + addons_total + travel_charge
  job_status: JobStatus;
  cancellation_reason: CancellationReason | null;
  payment_status: PaymentStatus;
  notes: string | null;
  assigned_technician_id: string | null;
  source: BookingSource;
  created_by: string | null;
  updated_by: string | null;
  deleted_at: string | null;
} & Timestamps;

/** Columns the database fills in: generated, defaulted or set by a trigger. */
export type BookingInsert = Omit<
  BookingRow,
  | "id"
  | "booking_number"
  | "addons_total"
  | "total_amount"
  | "created_at"
  | "updated_at"
  | "created_by"
  | "updated_by"
  | "deleted_at"
  | "source"
  | "currency"
> & {
  id?: string;
  /** Left out: the trigger reads it off the country, so it is always right. */
  currency?: CurrencyCode;
  booking_number?: number;
  created_at?: string;
  updated_at?: string;
  created_by?: string | null;
  updated_by?: string | null;
  deleted_at?: string | null;
  source?: BookingSource;
};

export type BookingUpdate = Partial<BookingInsert>;

export type ProfileRow = {
  id: string;
  display_name: string;
} & Timestamps;

/** A country we work in: its money, its dial code and its clock. */
export type CountryRow = {
  id: string;
  name: string;
  code: string | null;
  currency: CurrencyCode;
  phone_code: string;
  /** The 0 a local number carries: "0" in NZ and AU, nothing in the US. */
  trunk_prefix: string | null;
  default_timezone: string;
  sort_order: number;
} & Timestamps;

export type LocationRow = {
  id: string;
  country: string;
  country_code: string | null;
  state: string;
  state_code: string | null;
  city: string;
  timezone: string;
  is_custom: boolean;
  created_at: string;
};

/** { "NZD": 230, "USD": 230 } — one default price per currency in use. */
export type PriceMap = Record<string, number>;

export type ServiceRow = {
  id: string;
  name: string;
  prices: PriceMap;
  is_active: boolean;
  sort_order: number;
} & Timestamps;

export type AddonRow = {
  id: string;
  name: string;
  prices: PriceMap;
  is_active: boolean;
  sort_order: number;
} & Timestamps;

export type TechnicianRow = {
  id: string;
  name: string;
  phone: string | null;
  is_active: boolean;
} & Timestamps;

export type AppSettingRow = {
  key: string;
  value: Json;
  updated_at: string;
  updated_by: string | null;
};

export type BookingActivityAction =
  | "created"
  | "updated"
  | "status_changed"
  | "payment_changed"
  | "deleted"
  | "restored";

export type BookingActivityRow = {
  id: string;
  booking_id: string;
  actor_id: string | null;
  action: BookingActivityAction;
  changes: Record<string, { from: Json; to: Json }>;
  created_at: string;
};

export type CustomerRow = {
  phone: string;
  customer_name: string;
  address: string;
  city: string;
  state: string;
  country: string;
  last_vehicle: string;
  currency: CurrencyCode;
  bookings_count: number;
  jobs_done: number;
  lifetime_value: number;
  outstanding: number;
  last_booking_date: string;
  first_booking_date: string;
};

type TableDef<Row, Insert = Row, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: TableDef<ProfileRow, Pick<ProfileRow, "id" | "display_name">>;
      countries: TableDef<
        CountryRow,
        Omit<CountryRow, "id" | "created_at" | "updated_at"> & { id?: string; sort_order?: number }
      >;
      locations: TableDef<LocationRow, Omit<LocationRow, "id" | "created_at" | "is_custom"> & {
        id?: string;
        is_custom?: boolean;
      }>;
      services: TableDef<ServiceRow, Omit<ServiceRow, "id" | "created_at" | "updated_at">>;
      addons: TableDef<AddonRow, Omit<AddonRow, "id" | "created_at" | "updated_at">>;
      technicians: TableDef<TechnicianRow, Omit<TechnicianRow, "id" | "created_at" | "updated_at">>;
      app_settings: TableDef<AppSettingRow, Pick<AppSettingRow, "key" | "value">>;
      bookings: TableDef<BookingRow, BookingInsert, BookingUpdate>;
      booking_activity: TableDef<
        BookingActivityRow,
        Omit<BookingActivityRow, "id" | "created_at">
      >;
    };
    Views: {
      customers: { Row: CustomerRow; Relationships: [] };
    };
    Functions: Record<string, never>;
    Enums: {
      job_status: JobStatus;
      payment_status: PaymentStatus;
      cancellation_reason: CancellationReason;
      booking_source: BookingSource;
    };
    CompositeTypes: Record<string, never>;
  };
};
