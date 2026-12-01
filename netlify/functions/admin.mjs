// Member list for the team. Needs the password from the environment variable ADMIN_KEY.
// GET /api/admin -> { members, left }     DELETE /api/admin?no=3 -> frees that number again
import { timingSafeEqual, createHash } from "node:crypto";
import { loadState, saveState, takenCount, TOTAL } from "../lib/members.mjs";

export const config = { path: "/api/admin" };

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const sha = (v) => createHash("sha256").update(String(v)).digest();

export default async (req) => {
  const key = process.env.ADMIN_KEY;
  if (!key || key.length < 12) return json({ error: "admin_not_configured" }, 503);
  const given = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!given || !timingSafeEqual(sha(given), sha(key))) {
    await new Promise((r) => setTimeout(r, 600)); // slows down guessing
    return json({ error: "unauthorized" }, 401);
  }

  if (req.method === "GET") {
    const { state } = await loadState();
    const members = Object.values(state.members).sort((a, b) => a.number - b.number);
    return json({ members, left: TOTAL - takenCount(state) });
  }

  if (req.method === "DELETE") {
    const no = parseInt(new URL(req.url).searchParams.get("no"), 10);
    if (!no) return json({ error: "bad_request" }, 400);
    for (let attempt = 0; attempt < 8; attempt++) {
      const { state, etag } = await loadState();
      if (!state.members[no]) return json({ error: "not_found" }, 404);
      delete state.members[no];
      for (const [email, n] of Object.entries(state.byEmail)) if (n === no) delete state.byEmail[email];
      if (await saveState(state, etag)) return json({ ok: true, left: TOTAL - takenCount(state) });
    }
    return json({ error: "busy" }, 503);
  }
  return json({ error: "method_not_allowed" }, 405);
};
