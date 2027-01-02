// One-time codes: 6 digits, valid 10 minutes, 5 tries, one per minute. Only a fingerprint is stored.
const crypto = require('crypto'); const { prisma } = require('./lib'); const { sendMail } = require('./mail');
const smsOn = () => !!(process.env.TERMII_API_KEY && process.env.TERMII_BASE_URL);
const hash = (email, purpose, code) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(`${email}|${purpose}|${code}`).digest('hex');
async function sendSms(phone, text) {
  const to = phone.replace(/\D/g, '').replace(/^0/, '234');
  const r = await fetch(process.env.TERMII_BASE_URL.replace(/\/$/, '') + '/api/sms/send', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: process.env.TERMII_API_KEY, to, from: process.env.TERMII_SENDER_ID, sms: text, type: 'plain', channel: process.env.TERMII_CHANNEL || 'dnd' }) });
  if (!r.ok) throw new Error('SMS service refused the message (' + r.status + ')');
}
async function sendCode(user, purpose, channel = 'email') {
  const key = { email_purpose: { email: user.email, purpose } }, old = await prisma.otpCode.findUnique({ where: key });
  if (old && Date.now() - old.createdAt < 60000) return;
  const code = String(crypto.randomInt(100000, 1000000));
  const data = { codeHash: hash(user.email, purpose, code), attempts: 0, createdAt: new Date(), expiresAt: new Date(Date.now() + 10 * 60000) };
  await prisma.otpCode.upsert({ where: key, update: data, create: { email: user.email, purpose, ...data } });
  const text = `Your Prismforge ${purpose === 'reset' ? 'password reset' : 'verification'} code is ${code}. It expires in 10 minutes. Never share it.`;
  try {
    if (channel === 'sms' && smsOn() && user.phone) await sendSms(user.phone, text);
    else await sendMail({ to: user.email, subject: 'Your Prismforge code', text });
  } catch (e) { await prisma.otpCode.deleteMany({ where: { email: user.email, purpose } }); throw e; } // allow an immediate retry
}
async function checkCode(email, purpose, code) {
  const n = await prisma.otpCode.updateMany({ where: { email, purpose, attempts: { lt: 5 }, expiresAt: { gt: new Date() } }, data: { attempts: { increment: 1 } } });
  if (!n.count) return false;
  const row = await prisma.otpCode.findUnique({ where: { email_purpose: { email, purpose } } });
  if (!row || row.codeHash !== hash(email, purpose, String(code))) return false;
  return (await prisma.otpCode.deleteMany({ where: { id: row.id } })).count === 1; // each code works once
}
module.exports = { sendCode, checkCode, smsOn };
