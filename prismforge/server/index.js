require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rl = require('express-rate-limit');
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.startsWith('replace-with')) throw new Error('Set a real JWT_SECRET environment variable');
if (process.env.JWT_SECRET.length < 32) console.warn('Warning: JWT_SECRET should be at least 32 random characters');
const app = express();
app.set('trust proxy', 1);
// Cloudflare and Railway sit in front of the app. Only the real domain is served, and the visitor's real IP comes from Cloudflare.
const APP_HOST = process.env.APP_URL ? new URL(process.env.APP_URL).host : '';
const ORIGIN_SECRET = process.env.ORIGIN_SECRET || ''; // optional: Cloudflare adds this header, so direct hits on the Railway address are refused
app.use((req, res, next) => {
  if (ORIGIN_SECRET && req.path !== '/api/health') { const h = Buffer.from(req.get('x-origin-secret') || ''), s = Buffer.from(ORIGIN_SECRET); if (h.length !== s.length || !require('crypto').timingSafeEqual(h, s)) return res.status(403).send('Forbidden'); }
  if (APP_HOST && process.env.NODE_ENV === 'production' && req.get('host') !== APP_HOST && req.path !== '/api/health' && req.path !== '/api/payments/webhook') return res.redirect(301, process.env.APP_URL.replace(/\/$/, '') + req.originalUrl);
  const ip = req.get('cf-connecting-ip'); if (ip) Object.defineProperty(req, 'ip', { value: ip, configurable: true });
  next();
});
app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://challenges.cloudflare.com', 'https://static.cloudflareinsights.com'], scriptSrcAttr: ["'none'"], frameSrc: ['https://challenges.cloudflare.com'], objectSrc: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'], fontSrc: ['https://fonts.gstatic.com'], imgSrc: ["'self'", 'data:', 'blob:', 'https:'], connectSrc: ["'self'", 'https://cloudflareinsights.com', 'https://challenges.cloudflare.com'], frameAncestors: ["'none'"] } } }));
app.use(cors({ origin: process.env.APP_URL?.replace(/\/$/, '') || false })); // only your own site may call the API from a browser
app.use((_q, res, next) => { res.set('Permissions-Policy', 'geolocation=(), microphone=(), payment=()'); next(); });
app.use('/api', (_q, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use('/api', rl.rateLimit({ windowMs: 60000, limit: 3000, skip: req => req.path === '/payments/webhook' })); // global flood guard, before any body is read
const big = express.json({ limit: '8mb' }); // contest images: only signed-in users may send large bodies
app.use('/api/voting', (req, res, next) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? next() : require('./lib').auth(req, res, () => big(req, res, next)));
app.use(express.json({ limit: '1mb', verify: (req, _res, buf) => { req.rawBody = buf; } })); // rawBody needed for Paystack webhook signatures

app.get('/api/health', (_q, r) => r.json({ ok: true, app: 'Prismforge' }));
app.get('/api/config', (_q, r) => r.json({ serviceChargePercent: Number(process.env.SERVICE_CHARGE_PERCENT || 10), termsVersion: '2026-12', smsReset: require('./otp').smsOn(), turnstileSiteKey: process.env.TURNSTILE_SITE_KEY || '' }));

['auth','events','voting','account','payments','payouts','tickets','support'].forEach(n => app.use('/api', require('./routes/' + n)));
app.use('/api', require('./routes/ai'));      // /translate and /assistant
app.use('/api/admin', require('./routes/admin'));

// Clean addresses: /login serves login.html, and old .html links are forwarded (the ?query is kept)
app.use((req, res, next) => {
  if (!['GET', 'HEAD'].includes(req.method) || !req.path.endsWith('.html')) return next();
  const clean = req.path.slice(0, -5).replace(/\/index$/, '/').replace(/^[\/\\]+/, '/'); // never redirects off this site
  res.redirect(301, clean + req.originalUrl.slice(req.path.length));
});
app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'], setHeaders: (res, f) => res.set('Cache-Control', f.endsWith('.html') ? 'no-cache' : 'public, max-age=300') })); // pages always fresh; scripts, styles and images cached 5 minutes at Cloudflare
app.use('/api', (_q, r) => r.status(404).json({ error: 'Not found' }));
// Errors come back as JSON so the page can show the reason (e.g. Paystack's own message)
app.use((err, _q, res, _n) => { console.error(err); const s = err.status || 500; res.status(s).json({ error: s === 500 ? 'Something went wrong' : err.message }); });
const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Prismforge running on http://localhost:${port}`));
// Housekeeping: abandoned checkouts older than 30 days are deleted so spam cannot fill the database
setInterval(async () => { try { const { prisma } = require('./lib'), old = new Date(Date.now() - 30 * 864e5);
  await prisma.voteTransaction.deleteMany({ where: { status: { in: ['PENDING', 'FAILED'] }, createdAt: { lt: old } } });
  await prisma.order.deleteMany({ where: { status: { in: ['PENDING', 'FAILED'] }, createdAt: { lt: old } } }); } catch (e) { console.error('Cleanup failed', e.message); } }, 6 * 3600000).unref();
