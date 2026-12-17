# Driveway Detail — requirement notes (added after the original brief)

## Cancellation reason (2026-12-15)
- `job_status` has exactly 4 options: `pending`, `done`, `reschedule`, `cancelled`.
- When `cancelled` is selected, a **Cancellation reason** field becomes required with 2 options:
  - `cancelled_by_client` — "Cancelled by client"
  - `cancelled_by_technician` — "Cancelled by technician"
- Stored on bookings as `cancellation_reason` (nullable enum; must be NULL unless
  `job_status = 'cancelled'`, enforced by a CHECK constraint).
- The bookings list gets a **filter on cancellation reason** (URL-synced like the other
  filters) so we can track how many bookings were cancelled because of the technician.
- The dashboard shows a small "Cancelled by technician" count so the trend is visible.
