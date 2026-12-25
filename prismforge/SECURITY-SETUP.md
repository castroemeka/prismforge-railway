# Security setup (do these once)

## A. Cloudflare dashboard
1. **Security → Bots → Bot Fight Mode: On.**
2. **SSL/TLS → Edge Certificates:** Always Use HTTPS on, Minimum TLS 1.2, HSTS on (after everything works on https).
3. **Security → WAF → Rate limiting rules → Create rule** (free plan allows one):
   If URI Path starts with `/api/auth/` → 10 requests per 1 minute per IP → Block for 10 minutes.
4. **Security → WAF → Custom rules:** keep the rule that SKIPS security for `/api/payments/webhook` (Paystack).
5. **Turnstile (free spam check):** Cloudflare → Turnstile → Add widget → your domain. In Railway add
   `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET`. Sign-up and the support form then require it.
6. **Lock the origin (stops anyone bypassing Cloudflare via the Railway address):**
   - Make a long random value, add it in Railway as `ORIGIN_SECRET`.
   - Cloudflare → Rules → Transform Rules → Modify Request Header → Create:
     all incoming requests → Set static header `X-Origin-Secret` = the same value.
   - Do both together. If only Railway has it, the site shows "Forbidden".
7. Under attack? Security → Settings → Security Level: "I'm Under Attack" (switch back after).

## B. Accounts
Turn on two-step login for GitHub, Railway, Cloudflare, Paystack, your email and the Resend account.
Use a unique, long password on your Prismforge admin login.

## C. Railway
- `DATABASE_URL` must be the private one: `${{Postgres.DATABASE_URL}}`. Do not enable the database's public TCP proxy unless you need it.
- Never paste real keys into GitHub. `.env` is in `.gitignore`.
- Repo-level: enable Dependabot alerts and security updates in GitHub (Settings → Code security). `.github/dependabot.yml` is included.

## D. Backups
Download a database backup regularly (Railway Postgres → Backups, or `pg_dump`).

# Using www.prismforgevote.com
1. Railway → web service → Settings → Networking → **+ Custom Domain** → `www.prismforgevote.com` (port 8080). (Hobby plan allows 2 domains: main + www.)
2. Cloudflare → DNS → add the CNAME Railway shows: Name `www`, Proxied. Add its TXT record (`_railway-verify.www`), DNS only.
3. Wait for the green check in Railway, then open `https://www.prismforgevote.com/api/health`.
4. To make **www the main address**: Railway Variables → `APP_URL` = `https://www.prismforgevote.com`. Visitors to the plain domain are then sent to www automatically.
5. Update Paystack's callback and webhook URLs to the www address.
