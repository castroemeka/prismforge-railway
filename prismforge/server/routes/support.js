const r = require('express').Router(); const { z } = require('zod'); const { sendMail, configured } = require('../mail'); const { turnstile } = require('../lib'); const rl = require('express-rate-limit');
const TO = process.env.SUPPORT_EMAIL || 'prismforge977@gmail.com';
const limit = rl.rateLimit({ windowMs: 60 * 60000, limit: 5, message: { error: 'Too many messages. Please try again later.' } });
const clean = s => s.replace(/[\r\n]+/g, ' ').trim();
r.post('/support', limit, turnstile, async (req, res) => {
  const b = z.object({ name: z.string().min(2).max(80), email: z.email(), subject: z.string().min(3).max(120), message: z.string().min(10).max(3000), pf_hp: z.string().max(0).optional() }).safeParse(req.body);
  if (!b.success) return res.status(400).json({ error: 'Please fill every field (message at least 10 characters).' });
  if (!configured()) return res.status(503).json({ error: 'Support email is not configured yet.' });
  const d = b.data;
  await sendMail({ to: TO, replyTo: `"${clean(d.name)}" <${d.email}>`, subject: '[Prismforge] ' + clean(d.subject), text: `From: ${clean(d.name)} <${d.email}>\n\n${d.message}` });
  res.json({ ok: true });
});
module.exports = r;
