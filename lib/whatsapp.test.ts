import { describe, expect, it } from "vitest";

import { parseBookingMessage } from "@/lib/bookings/parse-message";
import {
  formatAddressLine,
  formatBookingMessage,
  formatDayPlan,
  formatJobLine,
  formatPriceLine,
} from "@/lib/whatsapp";

/** The shape the message builder reads, with the two jobs booked for tomorrow. */
const slader = {
  customer_name: "Slader Niue",
  phone: "0275248512",
  vehicle: "Subaru S4",
  address: "79 Avon Road, Clifton",
  city: "Invercargill",
  postcode: "9812",
  service_name: "Interior + Exterior",
  addons: [],
  total_amount: 260,
  booking_date: "2026-12-18",
  booking_time: "09:00:00",
};

const willie = {
  customer_name: "Willie Langeveld",
  phone: "0279000717",
  vehicle: "Ford Ranger",
  address: "14 Bay Road",
  city: "Invercargill",
  postcode: null,
  service_name: "Interior + Exterior",
  addons: [{ name: "Seats shampoo", price: 40 }],
  total_amount: 240,
  booking_date: "2026-12-18",
  booking_time: "15:00:00",
};

describe("formatBookingMessage", () => {
  it("matches the format the business already sends, line for line", () => {
    expect(formatBookingMessage(slader)).toBe(
      [
        "Name : Slader Niue",
        "Address : 79 Avon Road, Clifton, Invercargill 9812",
        "Phone number : 0275248512",
        "Job : Subaru S4 (interior+exterior)",
        "Price : $260",
        "Date/Day : 18 December Friday",
        "Time : 9:00AM",
      ].join("\n"),
    );
  });

  it("puts add-ons in the job line", () => {
    expect(formatJobLine(willie)).toBe("Ford Ranger (interior+exterior+seats shampoo)");
  });

  it("does not repeat a city the street line already names", () => {
    expect(
      formatAddressLine({ address: "12 Elles Road, Invercargill", city: "Invercargill", postcode: null }),
    ).toBe("12 Elles Road, Invercargill");
  });

  it("writes whole amounts without decimals", () => {
    expect(formatPriceLine(260)).toBe("$260");
    expect(formatPriceLine(260.5)).toBe("$260.50");
  });
});

describe("formatDayPlan", () => {
  const plan = formatDayPlan([willie, slader]);

  it("puts the jobs in time order, whatever order they arrive in", () => {
    expect(plan.indexOf("Slader Niue")).toBeLessThan(plan.indexOf("Willie Langeveld"));
  });

  it("separates the jobs with a blank line", () => {
    expect(plan.split("\n\n")).toHaveLength(2);
  });

  it("is the whole message for every job", () => {
    expect(plan).toBe(`${formatBookingMessage(slader)}\n\n${formatBookingMessage(willie)}`);
  });
});

describe("the message survives a round trip", () => {
  // What the dashboard copies for the technician is also what the paste box
  // reads back, so a forwarded message can become a booking.
  it("parses back into the booking it was built from", () => {
    const result = parseBookingMessage(formatBookingMessage(slader), {
      cities: ["Invercargill"],
      services: ["Interior + Exterior"],
      today: "2026-12-17",
    });

    expect(result.values).toMatchObject({
      customer_name: "Slader Niue",
      phone: "0275248512",
      address: "79 Avon Road, Clifton",
      city: "Invercargill",
      postcode: "9812",
      vehicle: "Subaru S4",
      service_name: "Interior + Exterior",
      price: 260,
      booking_date: "2026-12-18",
      booking_time: "09:00",
    });
    expect(result.missing).toEqual([]);
  });
});
