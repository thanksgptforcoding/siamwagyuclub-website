// How many Founding Member numbers are still free. GET /api/spots -> { total, taken, left }
import { getStore } from "@netlify/blobs";

export const config = { path: "/api/spots" };

const TOTAL = 100;
const FIRST_NUMBER = 2; // No. 001 is kept for David and counts as taken

export default async () => {
  let next = FIRST_NUMBER;
  try {
    const store = getStore({ name: "founding-members", consistency: "strong" });
    const state = await store.get("state", { type: "json" });
    if (state?.next) next = state.next;
  } catch (e) {
    console.error("spots lookup failed", e);
    return new Response(JSON.stringify({ error: "unavailable" }), { status: 503, headers: { "content-type": "application/json" } });
  }
  const taken = Math.min(TOTAL, next - 1);
  return new Response(JSON.stringify({ total: TOTAL, taken, left: TOTAL - taken }), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=30" },
  });
};
