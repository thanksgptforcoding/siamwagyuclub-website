// Reserve a Founding Member number, record it in Netlify Forms and send a confirmation email.
// POST /api/reserve  { name, email, line_id, area, source, consent, company }
import { getStore } from "@netlify/blobs";

export const config = { path: "/api/reserve" };

const FIRST_NUMBER = 2; // No. 001 is kept for David
const CAP = 100;
const FROM = "Siam Wagyu Club <hello@siamwagyuclub.com>";
const REPLY_TO = "dkoeglmeier@icloud.com";
const NOTIFY = ["patrick.neulinger@googlemail.com", "dkoeglmeier@icloud.com"]; // team gets every sign-up by email
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const clean = (v, max) => String(v ?? "").replace(/[\r\n<>]/g, " ").trim().slice(0, max);
export const pad = (n) => String(n).padStart(3, "0");

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let data;
  try {
    data = await req.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }

  // Honeypot: bots fill the hidden "company" field. Pretend success, store nothing.
  if (clean(data.company, 10)) return json({ ok: true, number: null });

  const entry = {
    name: clean(data.name, 80),
    email: clean(data.email, 120).toLowerCase(),
    line_id: clean(data.line_id, 60),
    area: clean(data.area, 60),
    source: clean(data.source, 40) || "direct",
  };
  if (!entry.name || !EMAIL_RE.test(entry.email) || data.consent !== "yes") {
    return json({ error: "invalid" }, 400);
  }

  const { number, isNew } = await assignNumber(entry.email);
  if (!number) return json({ error: "busy" }, 503);
  const waitlist = number > CAP;

  if (isNew) {
    // The member record in Netlify Blobs and the team email are the records of truth.
    // Netlify Forms is only an extra copy: entries there have gone missing before.
    const record = { number, ...entry, waitlist, at: new Date().toISOString() };
    const results = await Promise.allSettled([
      saveMember(record),
      sendConfirmation(entry, number, waitlist),
      notifyTeam(record),
      recordInNetlifyForms(entry, number),
    ]);
    results.forEach((r) => r.status === "rejected" && console.error("sign-up step failed", r.reason));
  }
  return json({ ok: true, number, waitlist, existing: !isNew });
};

// Same email always gets the same number. Conditional writes avoid double numbers on parallel sign-ups.
async function assignNumber(email) {
  const store = getStore({ name: "founding-members", consistency: "strong" });
  for (let attempt = 0; attempt < 8; attempt++) {
    const current = await store.getWithMetadata("state", { type: "json" });
    const state = current?.data ?? { next: FIRST_NUMBER, byEmail: {} };
    if (state.byEmail[email]) return { number: state.byEmail[email], isNew: false };

    const number = state.next;
    state.byEmail[email] = number;
    state.next = number + 1;
    const opts = current ? { onlyIfMatch: current.etag } : { onlyIfNew: true };
    const result = await store.setJSON("state", state, opts);
    if (result.modified) return { number, isNew: true };
    await new Promise((r) => setTimeout(r, 50 + Math.random() * 150));
  }
  return { number: null, isNew: false };
}

async function saveMember(record) {
  const store = getStore({ name: "founding-members", consistency: "strong" });
  await store.setJSON(`members/${pad(record.number)}`, record);
}

async function sendMail(payload) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("RESEND_API_KEY missing");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from: FROM, ...payload }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

async function notifyTeam(r) {
  const no = pad(r.number);
  await sendMail({
    to: NOTIFY,
    reply_to: r.email,
    subject: `Neuer Founding Member: No. ${no}${r.waitlist ? " (Warteliste)" : ""} · ${r.name}`,
    text: [
      `Nummer: ${no}${r.waitlist ? " (Warteliste)" : ""}`,
      `Name: ${r.name}`,
      `E-Mail: ${r.email}`,
      `LINE: ${r.line_id || "-"}`,
      `Gegend: ${r.area || "-"}`,
      `Herkunft: ${r.source}`,
      `Zeit: ${r.at}`,
    ].join("\n"),
  });
}

// Keeps the Netlify Forms dashboard and the email notifications to Patrick and David working.
async function recordInNetlifyForms(entry, number) {
  const base = process.env.URL || "https://siamwagyuclub.com";
  const body = new URLSearchParams({
    "form-name": "founding-members",
    ...entry,
    consent: "yes",
    member_no: pad(number),
  });
  const res = await fetch(`${base}/`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!res.ok) console.error("Netlify Forms forward failed", res.status);
}

async function sendConfirmation(entry, number, waitlist) {
  const no = pad(number);
  const firstName = entry.name.split(" ")[0];
  await sendMail({
    to: [entry.email],
    reply_to: REPLY_TO,
    subject: waitlist ? `You're on the waitlist · Siam Wagyu Club` : `You're No. ${no} · Siam Wagyu Club`,
    html: emailHtml(firstName, no, waitlist),
    text: emailText(firstName, no, waitlist),
  });
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

export function emailText(firstName, no, waitlist) {
  const head = waitlist
    ? `All 100 Founding Member numbers are taken, but you're first in line if a spot opens up.`
    : `Your spot is reserved. You are Founding Member No. ${no} of 100.`;
  return `Hi ${firstName},

${head}

What happens next
- Before we open, we send you the opening date and how to confirm your membership.
- Nothing to pay today.
- Founding Members eat first at the soft opening.

Know someone who loves a good burger? Send them siamwagyuclub.com. Only 100 numbers.

Questions? Just reply to this email.

Siam Wagyu Club
Japanese Wagyu Smash Burgers · Charoen Nakhon, Bangkok
`;
}

export function emailHtml(firstName, no, waitlist) {
  const cream = "#F2E9DA", ink = "#0F0D0C", ember = "#E8622C", muted = "#5A4E44";
  const numberBlock = waitlist
    ? `<div style="font-size:15px;font-weight:600;letter-spacing:.14em;color:${muted}">WAITLIST</div>
       <div style="font-size:40px;font-weight:900;line-height:1.05;color:${ink}">FIRST IN LINE</div>`
    : `<div style="font-size:12px;font-weight:600;letter-spacing:.18em;color:${muted}">FOUNDING MEMBER</div>
       <div style="font-size:64px;font-weight:900;line-height:1;letter-spacing:-.02em;color:${ink}">NO. ${no}</div>`;
  const lead = waitlist
    ? `All 100 Founding Member numbers are taken. You're first in line if a spot opens up.`
    : `Your spot is reserved. This number is yours.`;
  return `<!doctype html><html><body style="margin:0;padding:0;background:${ink}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${ink}">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:Inter,Helvetica,Arial,sans-serif;color:${cream}">
<tr><td style="padding-bottom:24px">
<img src="https://siamwagyuclub.com/img/lockup-cream.png" alt="Siam Wagyu Club" width="200" style="display:block;width:200px;height:auto;border:0">
</td></tr>
<tr><td style="font-size:12px;font-weight:600;letter-spacing:.18em;color:${ember};padding-bottom:8px">YOU ARE IN</td></tr>
<tr><td style="font-size:30px;font-weight:900;line-height:1.1;padding-bottom:20px">Hi ${esc(firstName)}. ${lead}</td></tr>
<tr><td style="padding-bottom:24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${cream};border-radius:16px">
<tr><td style="padding:22px 24px">
<div style="font-size:13px;font-weight:900;letter-spacing:.14em;color:${ink};padding-bottom:28px">SIAM WAGYU CLUB</div>
${numberBlock}
<div style="font-size:11px;font-weight:600;letter-spacing:.14em;color:${muted};padding-top:24px">CHAROEN NAKHON · BANGKOK &nbsp;·&nbsp; OF 100</div>
</td></tr></table>
</td></tr>
<tr><td style="font-size:16px;font-weight:900;padding-bottom:8px">What happens next</td></tr>
<tr><td style="font-size:15px;line-height:1.6;color:#D9CFBF;padding-bottom:20px">
Before we open, we send you the opening date and how to confirm your membership. Nothing to pay today. Founding Members eat first at the soft opening.
</td></tr>
<tr><td style="font-size:15px;line-height:1.6;color:#D9CFBF;padding-bottom:28px">
Know someone who loves a good burger? Send them <a href="https://siamwagyuclub.com/?src=email" style="color:${ember}">siamwagyuclub.com</a>. Only 100 numbers.
</td></tr>
<tr><td style="font-size:12px;line-height:1.6;color:#8C8075;border-top:1px solid #2A2522;padding-top:16px">
Questions? Just reply to this email.<br>Siam Wagyu Club · Japanese Wagyu Smash Burgers · Charoen Nakhon, Bangkok<br>
<a href="https://siamwagyuclub.com/privacy.html" style="color:#8C8075">Privacy notice</a>
</td></tr>
</table></td></tr></table></body></html>`;
}
