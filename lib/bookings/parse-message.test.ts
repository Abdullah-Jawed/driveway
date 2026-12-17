import { describe, expect, it } from "vitest";

import {
  matchService,
  parseAddress,
  parseBookingMessage,
  parseDate,
  parseJob,
  parsePhone,
  parsePrice,
  parseTime,
} from "@/lib/bookings/parse-message";

const TODAY = "2026-12-17";
const CITIES = ["Invercargill", "Dunedin", "Queenstown", "Midland"];
const SERVICES = ["Interior + Exterior", "Interior only", "Exterior only", "Full detail"];

const OPTIONS = { cities: CITIES, services: SERVICES, today: TODAY };

/* -------------------------------------------------------------------------- */

describe("the message the business actually sends", () => {
  const message = [
    "Name : Slader Niue",
    "Address : 79 Avon Road, Clifton, Invercargill 9812",
    "Phone number : 0275248512",
    "Job : Subaru S4 (interior+exterior)",
    "Price : $260",
    "Date/Day : 18 November Wednesday",
    "Time : 9:00AM",
  ].join("\n");

  const result = parseBookingMessage(message, OPTIONS);

  it("reads every field", () => {
    expect(result.values).toEqual({
      customer_name: "Slader Niue",
      phone: "0275248512",
      address: "79 Avon Road, Clifton",
      city: "Invercargill",
      postcode: "9812",
      vehicle: "Subaru S4",
      service_name: "Interior + Exterior",
      price: 260,
      booking_date: "2027-11-18",
      booking_time: "09:00",
    });
  });

  it("leaves nothing missing and warns about nothing", () => {
    expect(result.missing).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it("pushes a bare day-and-month into the future", () => {
    // 18 November is behind 17 December 2026, so it means next year's.
    expect(result.values.booking_date).toBe("2027-11-18");
  });
});

describe("messier real-world messages", () => {
  it("copes with other labels, a dash, and no spacing", () => {
    const result = parseBookingMessage(
      [
        "Customer- Jamie Harvey",
        "Mobile: +64 21 555 0199",
        "Location : 12 Elles Road, Invercargill",
        "Car : Nissan X-Trail (full detail + seats shampoo)",
        "Amount: NZ$ 1,260.50",
        "Day : 5 Jan 2027",
        "At : 2.30 pm",
      ].join("\n"),
      OPTIONS,
    );

    expect(result.values).toMatchObject({
      customer_name: "Jamie Harvey",
      phone: "0215550199",
      address: "12 Elles Road",
      city: "Invercargill",
      vehicle: "Nissan X-Trail",
      service_name: "Full detail",
      addons: ["seats shampoo"],
      price: 1260.5,
      booking_date: "2027-01-05",
      booking_time: "14:30",
    });
  });

  it("takes a value from the line below a bare label", () => {
    const result = parseBookingMessage(
      ["Name", "Willie Langeveld", "Phone number", "027 900 0717"].join("\n"),
      OPTIONS,
    );

    expect(result.values.customer_name).toBe("Willie Langeveld");
    expect(result.values.phone).toBe("0279000717");
  });

  it("reads an unlabelled enquiry", () => {
    const result = parseBookingMessage(
      [
        "Hi, can you do my car on 20 December?",
        "Around 10am would suit.",
        "My number is 027 524 8512, budget about $250.",
      ].join("\n"),
      OPTIONS,
    );

    expect(result.values.booking_date).toBe("2026-12-20");
    expect(result.values.booking_time).toBe("10:00");
    expect(result.values.phone).toBe("0275248512");
    expect(result.values.price).toBe(250);
  });

  it("lists what is still missing instead of guessing", () => {
    const result = parseBookingMessage("Name : Alan Davis\nPhone : 027 111 2222", OPTIONS);

    expect(result.found).toEqual(["customer_name", "phone"]);
    expect(result.missing).toEqual(["address", "vehicle", "price", "date", "time"]);
  });

  it("returns nothing for an empty message, without throwing", () => {
    const result = parseBookingMessage("   ", OPTIONS);
    expect(result.values).toEqual({});
    expect(result.found).toEqual([]);
  });

  it("warns when it cannot read a value", () => {
    const result = parseBookingMessage("Name : Test\nTime : whenever", OPTIONS);
    expect(result.warnings.join(" ")).toMatch(/could not read the time/i);
  });
});

/* -------------------------------------------------------------------------- */

describe("parsePhone", () => {
  it("keeps the New Zealand leading zero", () => {
    expect(parsePhone("027 524 8512")).toBe("0275248512");
  });

  it("brings +64 back to the local form", () => {
    expect(parsePhone("+64 27 524 8512")).toBe("0275248512");
    expect(parsePhone("0064275248512")).toBe("0275248512");
  });

  it("restores a zero a copy-paste dropped", () => {
    expect(parsePhone("275248512")).toBe("0275248512");
  });

  it("leaves a US number international", () => {
    expect(parsePhone("+1 432-888-0139")).toBe("+14328880139");
  });

  it("ignores something too short to be a phone number", () => {
    expect(parsePhone("12345")).toBeUndefined();
  });
});

describe("parseAddress", () => {
  it("splits street, city and postcode", () => {
    expect(parseAddress("79 Avon Road, Clifton, Invercargill 9812", CITIES)).toEqual({
      address: "79 Avon Road, Clifton",
      city: "Invercargill",
      postcode: "9812",
    });
  });

  it("finds a known city without a postcode", () => {
    expect(parseAddress("12 Elles Road, Invercargill", CITIES)).toEqual({
      address: "12 Elles Road",
      city: "Invercargill",
      postcode: undefined,
    });
  });

  it("falls back to the last comma part when the city is new", () => {
    expect(parseAddress("5 Beach Street, Riverton", [])).toEqual({
      address: "5 Beach Street",
      city: "Riverton",
      postcode: undefined,
    });
  });

  it("does not mistake a street number for a postcode", () => {
    expect(parseAddress("2006 Kings Drive, Midland", CITIES)).toMatchObject({
      address: "2006 Kings Drive",
      city: "Midland",
      postcode: undefined,
    });
  });

  it("keeps a lone street line as the address", () => {
    expect(parseAddress("79 Avon Road", CITIES)).toEqual({
      address: "79 Avon Road",
      postcode: undefined,
    });
  });
});

describe("parseJob", () => {
  it("splits the vehicle from the service", () => {
    expect(parseJob("Subaru S4 (interior+exterior)", SERVICES)).toEqual({
      vehicle: "Subaru S4",
      service_name: "Interior + Exterior",
      addons: [],
    });
  });

  it("keeps everything after the first piece as add-ons", () => {
    expect(parseJob("Mazda BT-50 (interior+exterior+pet hair+engine bay)", SERVICES)).toEqual({
      vehicle: "Mazda BT-50",
      service_name: "Interior + Exterior",
      addons: ["pet hair", "engine bay"],
    });
  });

  it("treats a line with no brackets as the vehicle", () => {
    expect(parseJob("Toyota Hilux", SERVICES)).toEqual({ vehicle: "Toyota Hilux" });
  });

  it("title-cases a service the catalogue does not have", () => {
    expect(parseJob("Ford Ranger (ceramic coating)", SERVICES).service_name).toBe(
      "Ceramic Coating",
    );
  });
});

describe("matchService", () => {
  it("ignores spaces and plus signs", () => {
    expect(matchService("interior+exterior", SERVICES)).toBe("Interior + Exterior");
    expect(matchService("INTERIOR EXTERIOR", SERVICES)).toBe("Interior + Exterior");
  });

  it("returns nothing for a service we do not sell", () => {
    expect(matchService("paint correction", SERVICES)).toBeUndefined();
  });
});

describe("parsePrice", () => {
  it("reads the shapes money is written in", () => {
    expect(parsePrice("$260")).toBe(260);
    expect(parsePrice("260")).toBe(260);
    expect(parsePrice("NZ$1,260.50")).toBe(1260.5);
    expect(parsePrice("260 nzd")).toBe(260);
  });

  it("gives up on words", () => {
    expect(parsePrice("to be confirmed")).toBeUndefined();
  });
});

describe("parseDate", () => {
  it("reads the format used in the messages", () => {
    expect(parseDate("18 November Wednesday", TODAY).date).toBe("2027-11-18");
    expect(parseDate("18 December Friday", TODAY).date).toBe("2026-12-18");
  });

  it("reads abbreviations, ordinals and ISO", () => {
    expect(parseDate("18th Dec", TODAY).date).toBe("2026-12-18");
    expect(parseDate("Dec 18 2026", TODAY).date).toBe("2026-12-18");
    expect(parseDate("2026-12-18", TODAY).date).toBe("2026-12-18");
  });

  it("reads today and tomorrow against the day it is given", () => {
    expect(parseDate("today", TODAY).date).toBe("2026-12-17");
    expect(parseDate("tomorrow", TODAY).date).toBe("2026-12-18");
    // Across a month end, too.
    expect(parseDate("tomorrow", "2026-12-31").date).toBe("2027-01-01");
  });

  it("reads a slashed date day-first and says when that is a guess", () => {
    expect(parseDate("18/12/2026", TODAY)).toEqual({ date: "2026-12-18", ambiguous: false });
    expect(parseDate("05/06", TODAY)).toEqual({ date: "2027-06-05", ambiguous: true });
    expect(parseDate("18-12-26", TODAY).date).toBe("2026-12-18");
  });

  it("rejects a day that does not exist", () => {
    expect(parseDate("31 February 2027", TODAY).date).toBeUndefined();
    expect(parseDate("32/01/2027", TODAY).date).toBeUndefined();
  });

  it("knows February has 29 days in a leap year", () => {
    expect(parseDate("29 February 2028", TODAY).date).toBe("2028-02-29");
    expect(parseDate("29 February 2027", TODAY).date).toBeUndefined();
  });

  it("returns nothing when there is no date in the text", () => {
    expect(parseDate("sometime next week", TODAY).date).toBeUndefined();
  });
});

describe("parseTime", () => {
  it("reads the clock the messages use", () => {
    expect(parseTime("9:00AM")).toBe("09:00");
    expect(parseTime("9am")).toBe("09:00");
    expect(parseTime("9.30 am")).toBe("09:30");
    expect(parseTime("2pm")).toBe("14:00");
    expect(parseTime("14:30")).toBe("14:30");
  });

  it("handles midnight and noon", () => {
    expect(parseTime("12:00AM")).toBe("00:00");
    expect(parseTime("12:00PM")).toBe("12:00");
  });

  it("gives up on nonsense", () => {
    expect(parseTime("whenever")).toBeUndefined();
    expect(parseTime("25:00")).toBeUndefined();
    expect(parseTime("9:75")).toBeUndefined();
  });
});
