// Sends email over HTTPS (Resend) because Railway's Free/Hobby plans block SMTP. Falls back to SMTP elsewhere.
const nodemailer = require('nodemailer');
const configured = () => !!(process.env.RESEND_API_KEY || (process.env.SMTP_USER && process.env.SMTP_PASS));
async function sendMail({ to, subject, text, replyTo }) {
  const from = process.env.MAIL_FROM || (process.env.SMTP_USER ? `"Prismforge" <${process.env.SMTP_USER}>` : 'Prismforge <onboarding@resend.dev>');
  if (process.env.RESEND_API_KEY) {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text, ...(replyTo && { reply_to: replyTo }) }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('Email service refused the message (' + r.status + ') ' + (d.message || ''));
    console.log('Email accepted by Resend, id', d.id, 'to', to); // search this id in Resend to see if it was delivered
    return;
  }
  const port = Number(process.env.SMTP_PORT || 465);
  await nodemailer.createTransport({ host: process.env.SMTP_HOST || 'smtp.gmail.com', port, secure: port === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } }).sendMail({ from, to, subject, text, replyTo });
}
module.exports = { sendMail, configured };
