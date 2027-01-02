const r = require('express').Router(); const { z } = require('zod'); const bcrypt = require('bcryptjs'); const jwt = require('jsonwebtoken'); const rl = require('express-rate-limit');
const { prisma, auth, pv, turnstile } = require('../lib');
const { sendCode } = require('../otp'); const { configured } = require('../mail');
const DUMMY = bcrypt.hashSync('prismforge-dummy', 12); // so unknown emails take as long to reject as real ones
const COMMON = new Set(['password1234', '1234567890', '12345678910', 'qwertyuiop', 'iloveyou123', 'password123', 'prismforge1', 'welcome1234', '0123456789', 'abcdefghij']);
const fails = new Map(); // email -> { n, until }: blocks password guessing on one account from any address
const lockedOut = e => { const f = fails.get(e); return f && f.n >= 8 && Date.now() < f.until; };
setInterval(() => { for (const [k, f] of fails) if (Date.now() > f.until) fails.delete(k); }, 10 * 60000).unref();
const limit = rl.rateLimit({ windowMs: 15 * 60000, limit: 10, message: { error: 'Too many attempts. Try again in 15 minutes.' } });
const sign = u => jwt.sign({ id: u.id, role: u.role, pv: pv(u) }, process.env.JWT_SECRET, { expiresIn: '2h' });
const pub = u => ({ id: u.id, name: u.name, email: u.email, phone: u.phone || '', role: u.role });
r.post('/auth/register', limit, turnstile, async (req, res) => {
  const b = z.object({ name: z.string().min(2).max(80), email: z.email(), password: z.string().min(10).max(72), phone: z.string().max(20).optional(), role: z.enum(['VOTER', 'ORGANIZER']).default('VOTER') }).safeParse(req.body);
  if (!b.success) return res.status(400).json({ error: 'Check your details. Password needs at least 10 characters.' });
  const email = b.data.email.toLowerCase();
  if (COMMON.has(b.data.password.toLowerCase()) || b.data.password.toLowerCase().includes(email.split('@')[0])) return res.status(400).json({ error: 'Choose a stronger password that is not common or based on your email' });
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && (existing.emailVerified || !configured())) return res.status(409).json({ error: 'Email already registered' });
  const data = { name: b.data.name, email, phone: b.data.phone || null, role: b.data.role, passwordHash: await bcrypt.hash(b.data.password, 12), emailVerified: !configured() };
  const u = existing ? await prisma.user.update({ where: { id: existing.id }, data }) : await prisma.user.create({ data });
  if (u.emailVerified) return res.status(201).json({ token: sign(u), user: pub(u) }); // no email service set up
  try { await sendCode(u, 'verify'); } catch (e) { console.error(e.message); return res.status(502).json({ error: 'We could not send your code. Please try again shortly.' }); }
  res.status(201).json({ needsVerification: true, email });
});
r.post('/auth/login', limit, async (req, res) => {
  const email = String(req.body.email || '').toLowerCase().slice(0, 254);
  if (lockedOut(email)) return res.status(429).json({ error: 'Too many failed attempts. Try again in 15 minutes.' });
  const u = await prisma.user.findUnique({ where: { email } });
  const ok = await bcrypt.compare(String(req.body.password || '').slice(0, 72), u ? u.passwordHash : DUMMY) && u;
  if (!ok) { const f = fails.get(email); const n = f && Date.now() < f.until ? f.n + 1 : 1; if (fails.size < 20000) fails.set(email, { n, until: Date.now() + 15 * 60000 }); return res.status(401).json({ error: 'Incorrect email or password' }); }
  fails.delete(email);
  if (!u.emailVerified && configured()) { try { await sendCode(u, 'verify'); } catch (e) { console.error(e.message); } return res.status(403).json({ needsVerification: true, email, error: 'Confirm your email first' }); }
  res.json({ token: sign(u), user: pub(u) });
});
r.get('/me', auth, async (req, res) => res.json({ user: pub(await prisma.user.findUnique({ where: { id: req.user.id } })) }));
r.patch('/me', auth, async (req, res) => {
  const b = z.object({ name: z.string().min(2).max(80).optional(), phone: z.string().max(20).optional() }).safeParse(req.body);
  if (!b.success) return res.status(400).json({ error: 'Check your name and phone number' });
  res.json({ user: pub(await prisma.user.update({ where: { id: req.user.id }, data: b.data })) });
});
r.post('/auth/change-password', limit, auth, async (req, res) => {
  const b = z.object({ current: z.string().max(100), next: z.string().min(10).max(72) }).safeParse(req.body);
  if (!b.success) return res.status(400).json({ error: 'New password needs at least 10 characters' });
  const u = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!(await bcrypt.compare(b.data.current, u.passwordHash))) return res.status(400).json({ error: 'Current password is incorrect' });
  const nu = await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(b.data.next, 12) } });
  res.json({ ok: true, token: sign(nu) }); // other devices are signed out
});
module.exports = r;
