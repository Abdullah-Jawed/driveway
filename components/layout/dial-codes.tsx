"use client";

import { registerDialInfo, type DialInfo } from "@/lib/format";

/**
 * Teaches the browser how each country we work in dials, once per load.
 *
 * Phone numbers are rendered deep inside list rows, search results and copy
 * buttons, where passing a country's dial code down as a prop would mean
 * threading it through a dozen components that have no other use for it.
 * Registering it in the module is the trade: writing a Map is idempotent, so
 * re-rendering costs nothing and the data is the same for everyone.
 */
export function RegisterDialCodes({
  entries,
}: {
  entries: ({ name: string } & DialInfo)[];
}) {
  registerDialInfo(entries);
  return null;
}
