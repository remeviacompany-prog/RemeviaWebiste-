// Sends email from the website. Uses Mailjet when its keys are set, otherwise Resend, otherwise
// nothing (returns false). Set on the server (Vercel → Settings → Environment Variables):
//   MAILJET_API_KEY, MAILJET_SECRET_KEY   Mailjet → Account → API Key Management
//   MAIL_FROM        sender address validated in Mailjet, default care@remevia.in
//   MAIL_FROM_NAME   default "Remevia"
//   ENQUIRY_TO       where enquiries go, default care@remevia.in
//   (or RESEND_API_KEY + ENQUIRY_FROM for Resend)

const FROM = process.env.MAIL_FROM || 'care@remevia.in';
const FROM_NAME = process.env.MAIL_FROM_NAME || 'Remevia';

export const mailConfigured = Boolean(
  (process.env.MAILJET_API_KEY && process.env.MAILJET_SECRET_KEY) || process.env.RESEND_API_KEY,
);

// message: { to: string | string[], subject, text, html, replyTo?, attachments? }. Returns true when sent.
// attachments: [{ name, type, base64 }]
export async function sendMail({ to, subject, text, html, replyTo, attachments = [] }) {
  const recipients = (Array.isArray(to) ? to : [to]).filter(Boolean);
  if (!recipients.length) return false;

  if (process.env.MAILJET_API_KEY && process.env.MAILJET_SECRET_KEY) {
    const auth = Buffer.from(`${process.env.MAILJET_API_KEY}:${process.env.MAILJET_SECRET_KEY}`).toString('base64');
    const res = await fetch('https://api.mailjet.com/v3.1/send', {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        Messages: [{
          From: { Email: FROM, Name: FROM_NAME },
          To: recipients.map((Email) => ({ Email })),
          ...(replyTo ? { ReplyTo: { Email: replyTo } } : {}),
          Subject: subject,
          TextPart: text,
          HTMLPart: html,
          ...(attachments.length ? { Attachments: attachments.map((a) => ({ ContentType: a.type, Filename: a.name, Base64Content: a.base64 })) } : {}),
        }],
      }),
    });
    if (!res.ok) throw new Error(`Mailjet ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return true;
  }

  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.ENQUIRY_FROM || `${FROM_NAME} <${FROM}>`,
        to: recipients,
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject,
        text,
        html,
        ...(attachments.length ? { attachments: attachments.map((a) => ({ filename: a.name, content: a.base64 })) } : {}),
      }),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return true;
  }

  return false;
}
