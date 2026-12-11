# Sapphire Scents

The website for Sapphire Scents, the Nigerian perfume house founded by Wale Jana in 2015.

## Pages
- `index.html`: animated logo intro, lights-on hero (a new scent on every visit), the Lineup, best sellers, diffusers, collections and refills
- `perfumes.html`: all 27 perfumes with filters by collection and note, search and sort
- `diffusers.html`: the i-1, i-3, i-5 and F-AIR diffusers, with a comparison table
- `refills.html`: 25 scent refills
- `product.html?id=…`: one page per product (perfume, refill or diffuser)
- `about.html`, `contact.html`, `checkout.html`, `404.html`

## How it's built
Plain HTML, CSS and JavaScript. No framework or build step.
- `assets/js/catalog.js`: every product, price, note and description, plus the ingredient artwork. Edit this file to change prices or add products.
- `assets/js/site.js`: shared header, menu, footer, bag and product cards.
- `assets/css/site.css`: all styles.
- `images/`: product photos and the logo.

The bag is kept in the visitor's browser. Checkout sends the order to info@shopsapphirescents.com by email; the team then confirms delivery and payment. Online card payment (for example Paystack) can be added later.

Deployed on Vercel from the `main` branch.

## Order and contact emails
Checkout orders and contact messages are sent by `api/send.js` (a Vercel function using Resend).
Set these in Vercel → Project → Settings → Environment Variables, then redeploy:
- `RESEND_API_KEY` – Resend API key
- `MAIL_FROM` – sender on a domain verified in Resend, e.g. `Sapphire Scents <orders@shopsapphirescents.com>`
- `MAIL_TO` – inbox for orders (defaults to info@shopsapphirescents.com)

Until they are set, the site falls back to letting the customer email, copy or Instagram the order.

## Dashboard (admin)
`/admin` is the staff dashboard: products, prices, stock, photos, bulk CSV upload, history and team.
Data lives in Supabase (project "Sapphire Scents"): `supabase/schema.sql` creates the tables, security rules and the
`products` photo bucket; `supabase/seed.sql` loads the original 56 products. Set the project URL and publishable key in
`assets/js/config.json`. Every page loads `/api/catalog`, which returns the live products; if it can't, the built-in list
in `assets/js/catalog.js` is used.

Adding staff: an owner adds the email on the dashboard's Team tab, then creates the login in Supabase
(Authentication › Users › Add user, with "Auto confirm"). Turn off public sign-ups in Supabase Auth settings.

## Hosting: Cloudflare Pages
Connect this GitHub repo in Cloudflare Pages (no build command, output directory `/`). The server code is in `functions/`
(`/api/catalog`, `/api/send`); `_headers` sets caching. Environment variables for order emails: `RESEND_API_KEY` (secret),
`MAIL_FROM`, `MAIL_TO`. The `api/` folder and `vercel.json` are the old Vercel versions and can be deleted after the move.

## Paying online (Paystack)

Checkout has a **Pay now** button that appears only once Paystack is switched on. To switch it on, add `PAYSTACK_SECRET_KEY` (a secret) in Cloudflare › Workers & Pages › sapphire-scents › Settings › Variables and secrets, then redeploy. Use the `sk_test_…` key first, then swap in `sk_live_…`.

- `/api/pay/init` re-prices the bag from the database (the browser's prices are ignored) and opens a Paystack payment.
- `/api/pay/verify` asks Paystack whether the payment went through before the customer sees "Paid".
- `/api/pay/webhook` emails the team and the customer when Paystack confirms a payment. Set it in Paystack › Settings › API Keys & Webhooks as `https://www.shopsapphirescents.com/api/pay/webhook`.
- Every payment also appears in the Paystack dashboard with the customer, address and items.
- The payment covers the products. Delivery is agreed with the customer afterwards, as before.
- "Place order, pay later" still works the old way.

## Security

- No secret keys live in the code. Secrets (Paystack, Resend) are set only in Cloudflare › Variables and secrets. The Supabase key in `config.json` is the publishable one and is meant to be public; the database rules decide what it can do.
- Database: row-level security on every table. Shoppers can only read visible products. Only signed-in staff can change products; only owners can change the team; there is always at least one owner; public sign-ups are off.
- `functions/_middleware.js` hides repository-only files (database SQL, notes, function source, old Vercel files) and throttles the order, contact and payment endpoints per visitor.
- Product text from the database is cleaned before it is shown, so a tampered product can't inject code. Pictures load only from this site or the shop's own Supabase storage.
- `_headers` sets a strict content security policy, HTTPS-only, no framing, and keeps the dashboard out of search engines and caches.
- Payments: prices are always taken from the database, the "Paid" screen is confirmed with Paystack directly, and the webhook only trusts messages signed with the Paystack secret key and matching the order total.

## Flutterwave (main payment platform)

Pay now uses Flutterwave when its key is set, and falls back to Paystack only if Flutterwave isn't set up. In Cloudflare › Workers & Pages › sapphire-scents › Settings › Variables and secrets, add as secrets:

- `FLW_SECRET_KEY`: the secret key from Flutterwave › Settings › API keys (`FLWSECK_TEST-…` first, then the live `FLWSECK-…`)
- `FLW_WEBHOOK_HASH`: a long random phrase. Type the same phrase in Flutterwave › Settings › Webhooks › Secret hash, with the webhook URL `https://www.shopsapphirescents.com/api/pay/flutterwave`.

Every payment is checked with Flutterwave before an order is marked paid: status successful, naira, the right order number and the full amount.
