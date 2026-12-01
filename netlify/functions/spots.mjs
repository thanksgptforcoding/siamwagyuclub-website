// How many Founding Member numbers are still free. GET /api/spots -> { total, taken, left }
import { loadState, takenCount, TOTAL } from "../lib/members.mjs";

export const config = { path: "/api/spots" };

export default async () => {
  try {
    const { state } = await loadState();
    const taken = takenCount(state);
    return new Response(JSON.stringify({ total: TOTAL, taken, left: TOTAL - taken }), {
      headers: { "content-type": "application/json", "cache-control": "public, max-age=30" },
    });
  } catch (e) {
    console.error("spots lookup failed", e);
    return new Response(JSON.stringify({ error: "unavailable" }), { status: 503, headers: { "content-type": "application/json" } });
  }
};
