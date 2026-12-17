"use client";

import { useTransition } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  Copy,
  CopyPlus,
  CreditCard,
  Ellipsis,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { copyText } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { BookingActionResult } from "@/lib/actions/bookings";
import {
  deleteBookingAction,
  restoreBookingAction,
  setJobStatusAction,
  setPaymentStatusAction,
} from "@/lib/actions/bookings";
import { mapsHref, telHref, whatsappHref } from "@/lib/format";
import { formatBookingMessage } from "@/lib/whatsapp";
import type { BookingRow } from "@/types/database";

export function BookingQuickActions({ booking }: { booking: BookingRow }) {
  const [pending, startTransition] = useTransition();

  const run = (
    action: () => Promise<BookingActionResult>,
    success: string,
    onSuccess?: () => void,
  ) => {
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        toast.error(result.error);
        return;
      }
      if (onSuccess) onSuccess();
      else toast.success(success);
    });
  };

  const setStatus = (
    job_status: BookingRow["job_status"],
    cancellation_reason?: BookingRow["cancellation_reason"],
  ) =>
    run(
      () => setJobStatusAction({ id: booking.id, job_status, cancellation_reason }),
      "Status updated",
    );

  const remove = () =>
    run(() => deleteBookingAction(booking.id), "", () => {
      toast.success(`Booking #${booking.booking_number} deleted`, {
        action: {
          label: "Undo",
          onClick: () => {
            startTransition(async () => {
              const result = await restoreBookingAction(booking.id);
              toast[result.error ? "error" : "success"](result.error ?? "Booking restored");
            });
          },
        },
        duration: 8000,
      });
    });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          disabled={pending}
          aria-label={`Actions for booking #${booking.booking_number}`}
          className="size-9 rounded-lg"
        >
          <Ellipsis className="size-4" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Job status</DropdownMenuLabel>
        {booking.job_status !== "done" ? (
          <DropdownMenuItem onSelect={() => setStatus("done")}>
            <CheckCircle2 className="size-4 text-status-done" />
            Mark done
          </DropdownMenuItem>
        ) : null}
        {booking.job_status !== "pending" ? (
          <DropdownMenuItem onSelect={() => setStatus("pending")}>
            <CalendarClock className="size-4 text-status-pending" />
            Mark pending
          </DropdownMenuItem>
        ) : null}
        {booking.job_status !== "reschedule" ? (
          <DropdownMenuItem onSelect={() => setStatus("reschedule")}>
            <CalendarClock className="size-4 text-status-reschedule" />
            Needs reschedule
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem onSelect={() => setStatus("cancelled", "cancelled_by_client")}>
          <XCircle className="size-4 text-status-cancelled" />
          Cancel — by client
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setStatus("cancelled", "cancelled_by_technician")}>
          <XCircle className="size-4 text-status-cancelled" />
          Cancel — by technician
        </DropdownMenuItem>

        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() =>
            run(
              () =>
                setPaymentStatusAction({
                  id: booking.id,
                  payment_status: booking.payment_status === "paid" ? "unpaid" : "paid",
                }),
              booking.payment_status === "paid" ? "Marked unpaid" : "Marked paid",
            )
          }
        >
          <CreditCard className="size-4" />
          {booking.payment_status === "paid" ? "Mark unpaid" : "Mark paid"}
        </DropdownMenuItem>

        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={async () => {
            const ok = await copyText(formatBookingMessage(booking));
            toast[ok ? "success" : "error"](ok ? "Copied to clipboard" : "Could not copy");
          }}
        >
          <Copy className="size-4" />
          Copy details
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={telHref(booking.phone, booking.country)}>
            <Phone className="size-4" />
            Call {booking.customer_name.split(" ")[0]}
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={whatsappHref(booking.phone, booking.country)} target="_blank" rel="noreferrer">
            <MessageCircle className="size-4" />
            WhatsApp
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={mapsHref(booking)} target="_blank" rel="noreferrer">
            <MapPin className="size-4" />
            Open in Maps
          </a>
        </DropdownMenuItem>

        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/bookings/new?from=${booking.id}`}>
            <CopyPlus className="size-4" />
            Duplicate
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/bookings/${booking.id}/edit`}>
            <Pencil className="size-4" />
            Edit booking
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={remove}>
          <Trash2 className="size-4" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
