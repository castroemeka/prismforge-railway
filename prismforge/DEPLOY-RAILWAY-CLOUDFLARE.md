# Deploying Prismforge on Railway + Cloudflare

## 1. Railway (runs the app and the database)
1. Push this project to GitHub.
2. Railway → **New Project → Deploy from GitHub repo** → pick the repo.
3. In the project, **+ New → Database → PostgreSQL**.
4. Open the web service → **Variables** and add:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`
   - `JWT_SECRET` (32+ random characters), `NODE_ENV` = `production`
   - `PAYSTACK_SECRET_KEY`, `SERVICE_CHARGE_PERCENT`, `ANTHROPIC_API_KEY`, `TRANSLATE_API_KEY`
   - `RESEND_API_KEY`, `MAIL_FROM`, `SUPPORT_EMAIL` (see step 4)
   - Leave `APP_URL` unset until step 3 is finished.
5. Deploy. `railway.json` creates the database tables on each deploy and health-checks `/api/health`.
6. **Settings → Networking → Generate Domain** to test the app at the Railway address.

## 2. Domain on Cloudflare
1. Buy the domain (Cloudflare Registrar) or add an existing one to Cloudflare and switch its nameservers.
2. In Railway: **Settings → Networking → Custom Domain**, enter `yourdomain.com`. Railway shows a CNAME target.
3. In Cloudflare **DNS**, add the CNAME it shows (Name `@` or `www`), with the orange cloud (Proxied) on.
4. Cloudflare → **SSL/TLS**: set the mode to **Full** (use Full (strict) only after Railway shows the certificate as active). Turn on **Always Use HTTPS**.
5. Cloudflare → **Security → WAF → Custom rules**: add a rule where URI Path equals `/api/payments/webhook`, action **Skip** (all security features), so Paystack's confirmations are never challenged.

## 3. Switch the app to the real domain
1. Railway variable `APP_URL` = `https://yourdomain.com` (no `/` at the end). Redeploy.
2. Paystack → **Settings → API Keys & Webhooks**: webhook URL `https://yourdomain.com/api/payments/webhook`. Remove `PAYSTACK_CALLBACK_URL` from Railway if it is set.
3. Opening the Railway address now redirects to your domain.

## 4. Email (Railway Free/Hobby block SMTP, so Gmail will not work)
1. Create a free account at resend.com → **Domains → Add** `yourdomain.com`, then add the DNS records it shows in Cloudflare (DNS only, grey cloud).
2. Create an API key → `RESEND_API_KEY`. Set `MAIL_FROM` = `Prismforge <no-reply@yourdomain.com>`.

## 5. First admin account
Install the Railway CLI, run `railway link`, then `railway run npm run make-admin -- you@email.com` (check `prisma/make-admin.js` for the exact usage).
Use Railway's *public* database URL if `railway run` cannot reach the private one.

## 6. Test before real money
Sign up, create a contest, make a 5-vote payment with a Paystack **test** key, confirm votes appear without any manual step, then send a support message.
