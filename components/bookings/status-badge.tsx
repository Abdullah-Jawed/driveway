import {
  CANCELLATION_REASON_LABEL,
  JOB_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
} from "@/lib/validation/booking";
import { cn } from "@/lib/utils";
import type { CancellationReason, JobStatus, PaymentStatus } from "@/types/database";

const JOB_TONE: Record<JobStatus, string> = {
  pending: "bg-status-pending-bg text-status-pending-fg",
  reschedule: "bg-status-reschedule-bg text-status-reschedule-fg",
  done: "bg-status-done-bg text-status-done-fg",
  cancelled: "bg-status-cancelled-bg text-status-cancelled-fg",
};

const JOB_DOT: Record<JobStatus, string> = {
  pending: "bg-status-pending",
  reschedule: "bg-status-reschedule",
  done: "bg-status-done",
  cancelled: "bg-status-cancelled",
};

const PAYMENT_TONE: Record<PaymentStatus, string> = {
  paid: "bg-status-paid-bg text-status-paid-fg",
  unpaid: "bg-status-unpaid-bg text-status-unpaid-fg",
};

const PAYMENT_DOT: Record<PaymentStatus, string> = {
  paid: "bg-status-paid",
  unpaid: "bg-status-unpaid",
};

const base =
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap";

export function JobStatusBadge({
  status,
  reason,
  className,
}: {
  status: JobStatus;
  reason?: CancellationReason | null;
  className?: string;
}) {
  return (
    <span
      className={cn(base, JOB_TONE[status], className)}
      title={reason ? CANCELLATION_REASON_LABEL[reason] : undefined}
    >
      <span className={cn("size-1.5 rounded-full", JOB_DOT[status])} aria-hidden />
      {JOB_STATUS_LABEL[status]}
      {reason ? (
        <span className="opacity-70">
          · {reason === "cancelled_by_technician" ? "technician" : "client"}
        </span>
      ) : null}
    </span>
  );
}

export function PaymentBadge({
  status,
  className,
}: {
  status: PaymentStatus;
  className?: string;
}) {
  return (
    <span className={cn(base, PAYMENT_TONE[status], className)}>
      <span className={cn("size-1.5 rounded-full", PAYMENT_DOT[status])} aria-hidden />
      {PAYMENT_STATUS_LABEL[status]}
    </span>
  );
}
