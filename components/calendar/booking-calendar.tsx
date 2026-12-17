"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { startProgress } from "@/lib/progress";
import FullCalendar, { useCalendarController } from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import listPlugin from "@fullcalendar/react/list";
import interactionPlugin from "@fullcalendar/react/interaction";
import classicTheme from "@fullcalendar/react/themes/classic";
import type {
  DateClickInfo,
  DatesSetInfo,
  EventClickInfo,
  EventDisplayInfo,
  EventDropInfo,
  EventInput,
} from "@fullcalendar/react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { toast } from "sonner";

import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/theme.css";
import "@fullcalendar/react/themes/classic/palette.css";

import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { ComboField } from "@/components/ui/combo-field";
import { STATUS_COLORS, type CalendarEvent } from "@/lib/bookings/calendar";
import { formatDateShort, formatMoney, formatTime } from "@/lib/format";
import { rescheduleBookingAction } from "@/lib/actions/bookings";
import { useMediaQuery } from "@/lib/use-media-query";
import { JOB_STATUS_LABEL } from "@/lib/validation/booking";
import type { JobStatus } from "@/types/database";

const VIEWS = [
  { value: "dayGridMonth", label: "Month" },
  { value: "timeGridWeek", label: "Week" },
  { value: "timeGridDay", label: "Day" },
  { value: "listWeek", label: "List" },
] as const;

type ViewName = (typeof VIEWS)[number]["value"];

export type BookingCalendarProps = {
  /** Today in each country's own timezone — not the browser's idea of it. */
  todayByCountry: Record<string, string>;
  /** The country whose "today" the calendar opens on. */
  defaultCountry: string;
  countries: string[];
};

/** The date FullCalendar hands back, read in UTC. See lib/bookings/calendar.ts. */
function partsOf(date: Date) {
  return {
    date: date.toISOString().slice(0, 10),
    time: date.toISOString().slice(11, 16),
  };
}

export function BookingCalendar({
  todayByCountry,
  defaultCountry,
  countries,
}: BookingCalendarProps) {
  const router = useRouter();
  const controller = useCalendarController();
  const isMobile = useMediaQuery("(max-width: 767px)");
  const [, startTransition] = useTransition();

  const [view, setView] = useState<ViewName>("dayGridMonth");
  const [chosenView, setChosenView] = useState<ViewName | null>(null);
  const [shownDate, setShownDate] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [country, setCountry] = useState<string | null>(null);
  const [events, setEvents] = useState<EventInput[]>([]);

  // 9am in Invercargill and 9am in Midland are different moments, so "today"
  // follows whichever country is in view.
  const today = todayByCountry[country ?? defaultCountry] ?? todayByCountry[defaultCountry];
  const [loading, setLoading] = useState(true);

  // One fetch per visible range, and again whenever the country filter changes.
  useEffect(() => {
    if (!range) return;

    const controllerAbort = new AbortController();
    const load = async () => {
      setLoading(true);
      try {
        const query = new URLSearchParams({ from: range.from, to: range.to });
        if (country) query.set("country", country);
        const response = await fetch(`/api/bookings/range?${query}`, {
          signal: controllerAbort.signal,
        });
        if (!response.ok) return;
        const data = (await response.json()) as { events: CalendarEvent[] };
        setEvents(
          data.events.map((event) => ({
            ...event,
            // A cancelled job stays put: dragging it would only confuse.
            editable: event.extendedProps.jobStatus !== "cancelled",
          })),
        );
        setLoading(false);
      } catch {
        // Aborted by the next range change, or offline: the grid keeps what it has.
      }
    };
    load();

    return () => controllerAbort.abort();
  }, [range, country]);

  const refresh = () => setRange((current) => (current ? { ...current } : current));

  const handleDatesSet = (info: DatesSetInfo) => {
    setTitle(info.view.title);
    setView(info.view.type as ViewName);
    setShownDate(info.view.currentStart.toISOString().slice(0, 10));
    setRange({ from: info.startStr.slice(0, 10), to: info.endStr.slice(0, 10) });
  };

  const handleEventClick = (info: EventClickInfo) => {
    startProgress();
    router.push(`/bookings/${info.event.id}`);
  };

  const handleDateClick = (info: DateClickInfo) => {
    const { date, time } = partsOf(info.date);
    // A month cell has no time of day; the form's own default takes over.
    const query = info.allDay ? `date=${date}` : `date=${date}&time=${time}`;
    startProgress();
    router.push(`/bookings/new?${query}`);
  };

  const handleEventDrop = (info: EventDropInfo) => {
    const moved = partsOf(info.event.start!);
    // The old slot comes from `oldEvent`, never from `delta`: a move across
    // days reports `{ days: 5 }` with milliseconds at 0, so subtracting the
    // delta would "undo" a job back onto the day it already sits on.
    const previous = partsOf(info.oldEvent.start!);
    const name = info.event.title;

    startTransition(async () => {
      const result = await rescheduleBookingAction({
        id: info.event.id,
        booking_date: moved.date,
        booking_time: moved.time,
      });

      if (result.error) {
        info.revert();
        toast.error(result.error);
        return;
      }

      toast.success(`${name} moved to ${formatDateShort(moved.date)}, ${formatTime(moved.time)}`, {
        action: {
          label: "Undo",
          onClick: () => {
            startTransition(async () => {
              const undone = await rescheduleBookingAction({
                id: info.event.id,
                booking_date: previous.date,
                booking_time: previous.time,
              });
              if (undone.error) {
                toast.error(undone.error);
                return;
              }
              refresh();
              toast.success(`${name} back to ${formatDateShort(previous.date)}`);
            });
          },
        },
        duration: 8000,
      });
    });
  };

  // The phone defaults to the list: a month grid at 360px is unreadable.
  // Only until the user picks a view — then theirs stands, phone or not.
  useEffect(() => {
    if (!chosenView) controller.changeView(isMobile ? "listWeek" : "dayGridMonth");
  }, [isMobile, chosenView, controller]);

  return (
    <div className="space-y-4 pb-20 lg:pb-0">
      {/* ---------------- Toolbar ---------------- */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11 rounded-xl"
            aria-label="Previous"
            onClick={() => controller.prev()}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-xl"
            onClick={() => controller.today()}
          >
            Today
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11 rounded-xl"
            aria-label="Next"
            onClick={() => controller.next()}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>

        <h2 className="min-w-0 flex-1 text-base font-semibold text-slate-900 sm:text-lg">
          {title}
        </h2>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {countries.length > 1 ? (
            <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
              <ComboField
                id="calendar-country"
                placeholder="All countries"
                searchPlaceholder="Search country..."
                emptyText="No country found."
                options={countries.map((name) => ({ value: name, label: name }))}
                value={country}
                onSelect={(option) => setCountry(option.value)}
                onClear={() => setCountry(null)}
              />
            </div>
          ) : null}

          <ChipGroup
            name="calendar-view"
            value={view}
            onChange={(next) => {
              setChosenView(next);
              controller.changeView(next);
            }}
            options={VIEWS.map((item) => ({ value: item.value, label: item.label }))}
          />
        </div>
      </div>

      {/* ---------------- Legend ---------------- */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
        {(Object.keys(STATUS_COLORS) as JobStatus[]).map((status) => (
          <span key={status} className="inline-flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-full"
              style={{ backgroundColor: STATUS_COLORS[status].border }}
              aria-hidden
            />
            {JOB_STATUS_LABEL[status]}
          </span>
        ))}
        <span className="ml-auto hidden sm:inline">
          {loading ? (
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              Loading jobs…
            </span>
          ) : (
            "Drag a job to move it · click a slot to book it"
          )}
        </span>
      </div>

      {/* ---------------- Calendar ---------------- */}
      <div
        className="calendar-shell card-surface p-2 sm:p-4"
        data-loading={loading ? "" : undefined}
      >
        <FullCalendar
          // Remount when "today" moves to another country's date: FullCalendar
          // reads `now` once, at startup. The view and date are carried over,
          // so the only visible change is which day is marked today.
          key={today}
          controller={controller}
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin, classicTheme]}
          initialView={chosenView ?? (isMobile ? "listWeek" : "dayGridMonth")}
          initialDate={`${shownDate ?? today}T00:00:00`}
          now={`${today}T00:00:00`}
          // Bookings carry their own local time, so the grid must not shift
          // them. UTC keeps every string exactly as it was stored.
          timeZone="UTC"
          headerToolbar={false}
          height="auto"
          firstDay={1}
          nowIndicator
          slotMinTime="06:00:00"
          slotMaxTime="21:00:00"
          slotDuration="00:30:00"
          expandRows
          dayMaxEvents={3}
          // Filled blocks, not the default dot-and-text: the status colour is
          // how the month view is read at a glance.
          eventDisplay="block"
          editable
          eventStartEditable
          eventDurationEditable={false}
          eventTimeFormat={{ hour: "numeric", minute: "2-digit", meridiem: "short" }}
          events={events}
          eventClass={(info: EventDisplayInfo) =>
            `booking-status-${(info.event.extendedProps as CalendarEvent["extendedProps"]).jobStatus}`
          }
          eventClick={handleEventClick}
          dateClick={handleDateClick}
          eventDrop={handleEventDrop}
          datesSet={handleDatesSet}
          noEventsText="Nothing booked in this stretch."
          eventContent={(info) => {
            const props = info.event.extendedProps as CalendarEvent["extendedProps"];
            return (
              <div className="flex min-w-0 flex-col gap-0.5 px-1 py-0.5 text-xs leading-tight">
                <span className="truncate font-semibold">
                  {info.timeText ? `${info.timeText} · ` : ""}
                  {info.event.title}
                </span>
                <span className="truncate opacity-80">
                  {props.city} · {formatMoney(props.total, props.currency)}
                  {props.paymentStatus === "unpaid" ? "" : " · paid"}
                </span>
              </div>
            );
          }}
        />
      </div>

    </div>
  );
}
