/**
 * A country as the app reads it: how its money is written, how its phone
 * numbers dial, and what the clock says there. Shared by the server queries
 * and the client forms, so neither side has to know a country by name.
 */
export type Country = {
  name: string;
  code: string | null;
  currency: string;
  phoneCode: string;
  trunkPrefix: string | null;
  timeZone: string;
};

/**
 * Only used when the countries table cannot be read at all — a database that
 * has not had migration 0003 run yet. It keeps the two original countries
 * working rather than letting every page fail.
 */
export const FALLBACK_COUNTRIES: Country[] = [
  {
    name: "New Zealand",
    code: "NZ",
    currency: "NZD",
    phoneCode: "+64",
    trunkPrefix: "0",
    timeZone: "Pacific/Auckland",
  },
  {
    name: "USA",
    code: "US",
    currency: "USD",
    phoneCode: "+1",
    trunkPrefix: null,
    timeZone: "America/Chicago",
  },
];

/** Whatever clock to use before a country has been chosen. */
export function defaultTimeZone(countries: Country[]): string {
  return countries[0]?.timeZone ?? "Pacific/Auckland";
}

export function findCountry(countries: Country[], name?: string | null): Country | undefined {
  if (!name) return undefined;
  return countries.find((country) => country.name === name);
}

/**
 * The currency a booking in this country is priced in. Empty when the country
 * is not set yet, so a form can hold off on showing a symbol at all.
 */
export function currencyFor(countries: Country[], name?: string | null): string {
  return findCountry(countries, name)?.currency ?? "";
}

/** Every currency in use, in the order the countries are listed. */
export function currenciesInUse(countries: Country[]): string[] {
  const seen: string[] = [];
  for (const country of countries) {
    if (country.currency && !seen.includes(country.currency)) seen.push(country.currency);
  }
  return seen;
}
