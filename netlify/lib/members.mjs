// The Founding Members list: one JSON document in Netlify Blobs.
// state = { byEmail: { email: number }, members: { number: { number, name, email, line_id, area, source, at } } }
import { getStore } from "@netlify/blobs";

export const TOTAL = 100;
export const FIRST_NUMBER = 2; // No. 001 is kept for David

const store = () => getStore({ name: "founding-members", consistency: "strong" });

export async function loadState() {
  const current = await store().getWithMetadata("state", { type: "json" });
  const state = current?.data ?? {};
  state.byEmail ??= {};
  state.members ??= {};
  // Entries from before the member records existed only have email and number.
  for (const [email, number] of Object.entries(state.byEmail)) {
    state.members[number] ??= { number, name: "", email, line_id: "", area: "", source: "", at: "" };
  }
  delete state.next;
  return { state, etag: current?.etag ?? null };
}

// Returns false when someone else wrote in between; the caller reloads and retries.
export async function saveState(state, etag) {
  const result = await store().setJSON("state", state, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
  return result.modified;
}

export function lowestFree(state) {
  const used = new Set(Object.values(state.byEmail));
  let n = FIRST_NUMBER;
  while (used.has(n)) n++;
  return n;
}

// Numbers taken out of the 100, counting David's No. 001.
export function takenCount(state) {
  const used = Object.values(state.byEmail).filter((n) => n >= FIRST_NUMBER && n <= TOTAL).length;
  return Math.min(TOTAL, FIRST_NUMBER - 1 + used);
}
