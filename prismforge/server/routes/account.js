// Email verification, forgotten passwords, and removing organizer accounts
const r = require('express').Router(); const { z } = require('zod'); const bcrypt = require('bcryptjs'); const crypto = require('crypto'); const rl = require('express-rate-limit');
const { prisma, auth, role, pv } = require('../lib'); const { sendCode, checkCode } = require('../otp'); const jwt = require('jsonwebtoken');
const limit = rl.rateLimit({ windowMs: 15 * 60000, limit: 30, message: { error: 'Too many attempts. Try again in 15 minutes.' } });
const perEmail = rl.rateLimit({ windowMs: 60 * 60000, limit: 6, keyGenerator: q => 'e:' + String(q.body?.email || '').toLowerCase().slice(0, 254), message: { error: 'Too many codes requested. Try again later.' } });
const lower = v => String(v || '').toLowerCase().slice(0, 254);
const find = email => prisma.user.findUnique({ where: { email } });
const bad = (res, error, s = 400) => res.status(s).json({ error });

r.post('/auth/verify', limit, async (req, res) => {
  const email = lower(req.body.email), u = await find(email);
  // the password is required too, so a code alone can never activate someone else's sign-up
  if (!u || !(await bcrypt.compare(String(req.body.password || '').slice(0, 72), u.passwordHash)) || !(await checkCode(email, 'verify', req.body.code))) return bad(res, 'Wrong or expired code');
  const v = await prisma.user.update({ where: { id: u.id }, data: { emailVerified: true } });
  res.json({ token: jwt.sign({ id: v.id, role: v.role, pv: pv(v) }, process.env.JWT_SECRET, { expiresIn: '2h' }), user: { id: v.id, name: v.name, email: v.email, role: v.role } });
});
r.post('/auth/resend', limit, perEmail, async (req, res) => {
  const u = await find(lower(req.body.email));
  if (u && !u.emailVerified) sendCode(u, 'verify').catch(e => console.error('Code not sent', e.message));
  res.json({ ok: true });
});
r.post('/auth/forgot', limit, perEmail, async (req, res) => {
  const u = await find(lower(req.body.email)); // same answer whether or not the account exists
  if (u && u.role !== 'DELETED') sendCode(u, 'reset', req.body.channel === 'sms' ? 'sms' : 'email').catch(e => console.error('Code not sent', e.message));
  res.json({ ok: true });
});
r.post('/auth/reset', limit, async (req, res) => {
  const b = z.object({ email: z.email(), code: z.string().regex(/^\d{6}$/), password: z.string().min(10).max(72) }).safeParse(req.body);
  if (!b.success) return bad(res, 'Enter the 6-digit code and a password of at least 10 characters');
  const email = b.data.email.toLowerCase();
  if (b.data.password.toLowerCase().includes(email.split('@')[0])) return bad(res, 'Do not use your email name in the password');
  const u = await find(email);
  if (!u || !(await checkCode(email, 'reset', b.data.code))) return bad(res, 'Wrong or expired code');
  await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(b.data.password, 12), emailVerified: true } }); // also signs out every device
  res.json({ ok: true });
});

const admin = [auth, role('ADMIN')];
r.get('/admin/organizers', admin, async (_q, res) => res.json({ organizers: await prisma.user.findMany({ where: { role: 'ORGANIZER' }, select: { id: true, name: true, email: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 300 }) }));
// Removes the person's details and access and takes their listings down. Payment records are kept for your accounts.
r.post('/admin/organizers/:id/delete', limit, admin, async (req, res) => {
  const me = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!(await bcrypt.compare(String(req.body.password || ''), me.passwordHash))) return bad(res, 'Your admin password is incorrect');
  const u = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!u || u.role !== 'ORGANIZER') return bad(res, 'Organizer not found', 404);
  if (await prisma.withdrawal.count({ where: { userId: u.id, status: { in: ['PENDING', 'PROCESSING'] } } })) return bad(res, 'Finish or reject their pending withdrawal first', 409);
  const { available } = await require('./payouts').balance(prisma, u.id);
  if (available > 0 && req.body.force !== true) return res.status(409).json({ error: `This organizer still has ₦${available.toLocaleString()} unpaid.`, unpaid: available });
  await prisma.$transaction([
    prisma.contest.updateMany({ where: { organizerId: u.id }, data: { suspended: true } }),
    prisma.event.updateMany({ where: { organizerId: u.id }, data: { status: 'SUSPENDED' } }),
    prisma.bankAccount.deleteMany({ where: { userId: u.id } }),
    prisma.otpCode.deleteMany({ where: { email: u.email } }),
    prisma.user.update({ where: { id: u.id }, data: { name: 'Deleted organizer', email: `deleted-${u.id}@removed.invalid`, phone: null, role: 'DELETED', passwordHash: await bcrypt.hash(crypto.randomUUID(), 12) } })
  ]);
  console.log(`Organizer ${u.id} deleted by admin ${req.user.id}`);
  res.json({ ok: true });
});
module.exports = r;
