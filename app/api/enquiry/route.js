import { after, NextResponse } from 'next/server';
import { saveRecord } from '../../lib/firebase';
import { sendMail, mailConfigured } from '../../lib/mail';
import { DOCUMENTS, fileUrl } from '../../data/documents';

// Receives enquiries from the site's forms: saves each one in Firestore, emails it to the Remevia
// team, and emails the requested document (PDF attached, plus a link) to the visitor when they gave an email address.
// Email settings are in app/lib/mail.js (Mailjet keys, sender, ENQUIRY_TO).

// Time for the visitor's email, which is sent after the page has its answer.
export const maxDuration = 60;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FIELDS = [
  ['type', 'Request type'],
  ['name', 'Name'],
  ['company', 'Company'],
  ['email', 'Email'],
  ['phone', 'Phone / WhatsApp'],
  ['country', 'Country'],
  ['city', 'City'],
  ['business', 'Business type'],
  ['flock', 'Flock size'],
  ['products', 'Products of interest'],
  ['doc', 'Document'],
  ['deliver', 'Send it by'],
  ['web', 'Website'],
  ['message', 'Message'],
  ['page', 'Sent from page'],
];

const escape = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Finds the document a visitor asked for, so its link can be emailed to them.
const PRODUCT_SLUGS = { 'TL TREAT': 'tltreat', 'CURTECT-CRD': 'curtect-crd', 'EKSIT-CRD': 'eksit-crd', 'TL EGG': 'tlegg', 'TL HEALER': 'tl-healer', 'TL REPEAL': 'tlrepeal' };
const DOC_KINDS = { 'Product brochure': 'brochure', MSDS: 'msds', COA: 'coa', 'Research report': 'research' };
const KIND_TITLES = { brochure: 'product brochure', msds: 'MSDS', coa: 'COA (Certificate of Analysis)', research: 'research report' };
function documentFor(products, docLabel) {
  const product = String(products || '').split(',')[0].trim();
  const slug = PRODUCT_SLUGS[product];
  const kind = DOC_KINDS[docLabel];
  const item = slug && kind && (DOCUMENTS[slug] || []).find((d) => d.kind === kind);
  if (!item) return null;
  const url = fileUrl(item.file);
  return { title: `${product} ${KIND_TITLES[kind]}`, name: item.file.split('/').pop(), url: url.startsWith('http') ? url : `https://remevia.in${url}` };
}

// Emails the visitor their PDF. If the file cannot be fetched, the email still goes out with the link.
async function emailDocument(doc, data) {
  let attachments = [];
  try {
    const file = await fetch(doc.url, { cache: 'no-store' });
    if (!file.ok) throw new Error(`HTTP ${file.status}`);
    attachments = [{ name: doc.name, type: 'application/pdf', base64: Buffer.from(await file.arrayBuffer()).toString('base64') }];
  } catch (err) {
    console.error('[enquiry] could not attach the document', err?.message || err);
  }
  const attached = attachments.length > 0;
  const intro = `Thank you for your interest in Remevia. ${attached ? 'Attached is your' : 'Here is your'}`;
  try {
    await sendMail({
      to: data.email,
      subject: `Your ${doc.title} from Remevia`,
      text: `Hello ${data.name},\n\n${intro} ${doc.title}. You can also download it here:\n${doc.url}\n\nOur team will be in touch shortly. You can reply to this email with any questions.\n\nRemevia · care@remevia.in`,
      html: `<div style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#13325B"><p>Hello ${escape(data.name)},</p><p>${intro} <b>${escape(doc.title)}</b>. You can also download it here:</p><p><a href="${doc.url}" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#2E9E48;color:#fff;text-decoration:none;font-weight:600">Download ${escape(doc.title)}</a></p><p>Our team will be in touch shortly. You can reply to this email with any questions.</p><p style="color:#5B6886">Remevia · care@remevia.in</p></div>`,
      replyTo: process.env.ENQUIRY_TO?.split(',')[0]?.trim() || 'care@remevia.in',
      attachments,
    });
  } catch (err) {
    console.error('[enquiry] visitor email failed', err?.message || err);
  }
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  // Hidden field that people never fill in; bots usually do.
  if (body.website) return NextResponse.json({ ok: true });

  const data = Object.fromEntries(FIELDS.map(([key]) => {
    const value = Array.isArray(body[key]) ? body[key].join(', ') : body[key];
    return [key, String(value ?? '').trim().slice(0, 4000)];
  }));

  // Datasheet requests ask only for name, company and WhatsApp; email is optional there.
  const isDocRequest = body.kind === 'document';
  const emailOk = data.email ? EMAIL.test(data.email) : isDocRequest;
  const complete = isDocRequest ? data.company : data.country;
  if (!data.name || !data.phone || !emailOk || !complete) {
    return NextResponse.json({ ok: false, error: 'Missing required details.' }, { status: 400 });
  }

  const rows = FIELDS.filter(([key]) => data[key]);
  const subject = `New ${data.type || 'website'} enquiry: ${data.name}${data.company ? ` (${data.company})` : ''}`;
  const text = rows.map(([key, label]) => `${label}: ${data[key]}`).join('\n');
  const html = `<h2 style="font-family:sans-serif">${escape(subject)}</h2><table style="font-family:sans-serif;font-size:14px;border-collapse:collapse">${rows
    .map(([key, label]) => `<tr><td style="padding:6px 14px 6px 0;color:#666;vertical-align:top">${label}</td><td style="padding:6px 0;white-space:pre-wrap">${escape(data[key])}</td></tr>`)
    .join('')}</table>`;

  // 1. Save every enquiry in Firestore first, so the lead is kept even if email fails.
  let saved = false;
  try {
    saved = await saveRecord('enquiries', { kind: isDocRequest ? 'document' : 'enquiry', ...data });
  } catch (err) {
    console.error('[enquiry] Firestore save failed', err?.code || err?.message || err);
  }

  // 2. Email it to the team, and send the document link to the visitor when they asked for one.
  let emailed = false;
  if (mailConfigured) {
    try {
      emailed = await sendMail({
        to: (process.env.ENQUIRY_TO || 'care@remevia.in').split(',').map((s) => s.trim()),
        replyTo: data.email || undefined,
        subject,
        text,
        html,
      });
    } catch (err) {
      console.error('[enquiry] team email failed', err?.message || err);
    }

    const doc = isDocRequest ? documentFor(data.products, data.doc) : null;
    // Sent after the response, so fetching the PDF does not hold up the visitor's download.
    if (doc && data.email && EMAIL.test(data.email)) after(() => emailDocument(doc, data));
  }

  if (saved || emailed) return NextResponse.json({ ok: true, saved, emailed });
  console.warn('[enquiry] Neither Firestore nor email worked, so this enquiry was not kept:\n' + text);
  // In development, accept it so the form can be tested. In production, report the failure
  // so the visitor is told to email instead of the lead being lost.
  if (process.env.NODE_ENV !== 'production') return NextResponse.json({ ok: true, saved: false, emailed: false });
  return NextResponse.json({ ok: false, error: 'Enquiries are not configured.' }, { status: 503 });
}
