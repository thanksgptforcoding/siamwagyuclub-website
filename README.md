# Siam Wagyu Club – Founding Members website

Static site in `public/`, hosted on Netlify (project "siamwagyuclub", domain siamwagyuclub.com).
Every push to `main` deploys automatically.

## Sign-up flow
1. The form on `index.html` posts to `/api/reserve` (`netlify/functions/reserve.mjs`).
2. The function gives the member the lowest free Founding Member number (No. 001 is reserved), stores the member
   in Netlify Blobs (store `founding-members`, see `netlify/lib/members.mjs`), sends a confirmation email via Resend
   from hello@siamwagyuclub.com and emails the team.
3. The visitor lands on `/thanks.html?no=7`, sees their number and can share it.

`/api/spots` feeds the live counter "98 of 100 numbers left".
`/admin.html` (password = environment variable `ADMIN_KEY`) lists all members, exports CSV and deletes entries;
a deleted entry frees its number for the next sign-up.
Without JavaScript, or if the API fails, the plain Netlify form still records the sign-up (without a number).

Environment variables (set in Netlify, never in this repo): `RESEND_API_KEY`, `ADMIN_KEY`.
