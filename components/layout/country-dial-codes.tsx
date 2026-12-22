import { RegisterDialCodes } from "@/components/layout/dial-codes";
import { getCountries } from "@/lib/queries/countries";

/**
 * Renders first inside the app shell so that the dial codes are in place
 * before any phone number is formatted — on the server for this render, and in
 * the browser for every render after it.
 */
export async function CountryDialCodes() {
  // getCountries registers them for this server render; this hands the same
  // list to the browser, where the client components take over.
  const countries = await getCountries();
  return (
    <RegisterDialCodes
      entries={countries.map((country) => ({
        name: country.name,
        phoneCode: country.phoneCode,
        trunkPrefix: country.trunkPrefix,
      }))}
    />
  );
}
