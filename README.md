# Siam Wagyu Club – Founding Members website

Static site in `public/`, hosted on Netlify (project "siamwagyuclub", domain siamwagyuclub.com).
Every push to `main` deploys automatically.

## Sign-up flow
1. The form on `index.html` posts to `/api/reserve` (`netlify/functions/reserve.mjs`).
2. The function assigns the next Founding Member number (Netlify Blobs store `founding-members`, No. 001 is reserved),
   forwards the entry to Netlify Forms (`founding-members`, so the dashboard and email notifications keep working)
   and sends a confirmation email via Resend from hello@siamwagyuclub.com.
3. The visitor lands on `/thanks.html?no=7` and sees their number.
`/api/spots` (`netlify/functions/spots.mjs`) feeds the live counter "98 of 100 numbers left". The thanks page offers WhatsApp and LINE share links and a member card image for stories.
Without JavaScript, or if the API fails, the plain Netlify form still records the sign-up (without a number).

Needs the environment variable `RESEND_API_KEY` (set in Netlify, never in this repo).
