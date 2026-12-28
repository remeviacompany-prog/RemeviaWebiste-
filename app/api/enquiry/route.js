import { after, NextResponse } from 'next/server';
import { saveRecord } from '../../lib/firebase';
import { sendMail, mailConfigured } from '../../lib/mail';
import { blocked } from '../../lib/guard';
import { readStore } from '../../lib/site-store';
import { documentsOf, fileUrl } from '../../data/documents';

// Receives enquiries from the site's forms: saves each one in Firestore, emails it to the Remevia
// team, and emails the chosen documents (PDFs attached, plus links) to the visitor when they gave an email address.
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

// Finds the documents a visitor chose, so they can be emailed.
const PRODUCT_SLUGS = { 'TL TREAT': 'tltreat', 'CURTECT-CRD': 'curtect-crd', 'EKSIT-CRD': 'eksit-crd', 'TL EGG': 'tlegg', 'TL HEALER': 'tl-healer', 'TL REPEAL': 'tlrepeal' };
const DOC_KINDS = { 'Product brochure': 'brochure', MSDS: 'msds', COA: 'coa', 'Research report': 'research' };
const KIND_TITLES = { brochure: 'product brochure', msds: 'MSDS', coa: 'COA (Certificate of Analysis)', research: 'research report' };
// `saved` is the document list from /admin; extra documents there are matched by their title.
function documentsFor(products, docLabels, saved) {
  const product = String(products || '').split(',')[0].trim();
  const slug = PRODUCT_SLUGS[product];
  const labels = [...new Set(String(docLabels || '').split(',').map((label) => label.trim()).filter(Boolean))];
  return labels.flatMap((label) => {
    const kind = DOC_KINDS[label];
    const item = slug && documentsOf(slug, saved).find((d) => (kind ? d.kind === kind : d.kind === 'other' && d.title === label));
    if (!item) return [];
    const url = fileUrl(item.file);
    return [{ product, title: `${product} ${KIND_TITLES[kind] || item.title}`, size: item.size || 0, name: item.name || item.file.split('/').pop(), url: url.startsWith('http') ? url : `https://remevia.in${url}` }];
  });
}

// Chosen documents that are not on the website, so the team knows to send them by hand.
function missingDocuments(products, docLabels, saved) {
  return String(docLabels || '').split(',').map((label) => label.trim())
    .filter((label) => DOC_KINDS[label] && !documentsFor(products, label, saved).length);
}

// Emails the visitor their PDFs in one message. A file that cannot be fetched is still there as a link.
async function emailDocuments(docs, data) {
  // Mail servers refuse very large messages, so big files are sent as links only.
  let room = 10 * 1024 * 1024;
  const attachments = (await Promise.all(docs.map(async (doc) => {
    if (doc.size > room) return null;
    room -= doc.size;
    try {
      const file = await fetch(doc.url, { cache: 'no-store' });
      if (!file.ok) throw new Error(`HTTP ${file.status}`);
      return { name: doc.name, type: 'application/pdf', base64: Buffer.from(await file.arrayBuffer()).toString('base64') };
    } catch (err) {
      console.error('[enquiry] could not attach', doc.name, err?.message || err);
      return null;
    }
  }))).filter(Boolean);
  const one = docs.length === 1;
  const what = one ? docs[0].title : `${docs[0].product} documents`;
  const attached = attachments.length === docs.length;
  const intro = `Thank you for your interest in Remevia. ${attached ? 'Attached' : 'Here'} ${one ? 'is' : 'are'} your`;
  const links = docs.map((doc) => `<p><a href="${doc.url}" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#2E9E48;color:#fff;text-decoration:none;font-weight:600">Download ${escape(doc.title)}</a></p>`).join('');
  try {
    await sendMail({
      to: data.email,
      subject: `Your ${what} from Remevia`,
      text: `Hello ${data.name},\n\n${intro} ${what}. You can also download here:\n${docs.map((doc) => `${doc.title}: ${doc.url}`).join('\n')}\n\nOur team will be in touch shortly. You can reply to this email with any questions.\n\nRemevia · care@remevia.in`,
      html: `<div style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#13325B"><p>Hello ${escape(data.name)},</p><p>${intro} <b>${escape(what)}</b>. You can also download here:</p>${links}<p>Our team will be in touch shortly. You can reply to this email with any questions.</p><p style="color:#5B6886">Remevia · care@remevia.in</p></div>`,
      replyTo: process.env.ENQUIRY_TO?.split(',')[0]?.trim() || 'care@remevia.in',
      attachments,
    });
  } catch (err) {
    console.error('[enquiry] visitor email failed', err?.message || err);
  }
}

export async function POST(request) {
  const stop = blocked(request, 'enquiry');
  if (stop) return NextResponse.json({ ok: false, error: stop.error }, { status: stop.status });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  // Hidden field that people never fill in; bots usually do. It used to be called "website", which
  // Chrome autofill filled in for real visitors, so their requests were dropped; that name is now ignored.
  if (body.remevia_hp) {
    console.warn('[enquiry] spam trap filled, request ignored:', String(body.email || '').slice(0, 80));
    return NextResponse.json({ ok: true });
  }

  const data = Object.fromEntries(FIELDS.map(([key]) => {
    const value = Array.isArray(body[key]) ? body[key].join(', ') : body[key];
    return [key, String(value ?? '').trim().slice(0, 4000)];
  }));

  // Names go into email subjects and greetings, and Firestore accepts at most these lengths.
  data.name = data.name.replace(/\s+/g, ' ').slice(0, 200);
  data.company = data.company.replace(/\s+/g, ' ').slice(0, 200);
  data.phone = data.phone.slice(0, 60);

  // Datasheet requests ask only for name, company and WhatsApp; email is optional there.
  const isDocRequest = body.kind === 'document';
  const emailOk = data.email ? EMAIL.test(data.email) : isDocRequest;
  const complete = isDocRequest ? data.company : data.country;
  if (!data.name || !data.phone || !emailOk || !complete) {
    return NextResponse.json({ ok: false, error: 'Missing required details.' }, { status: 400 });
  }

  const documents = isDocRequest ? await readStore('documents').catch((err) => {
    console.error('[enquiry] could not read the document list', err?.message || err);
    return null;
  }) : null;
  const missing = isDocRequest ? missingDocuments(data.products, data.doc, documents) : [];
  const rows = [
    ...FIELDS.filter(([key]) => data[key]).map(([key, label]) => [label, data[key]]),
    ...(missing.length ? [['Please send by hand', `${missing.join(', ')} (not on the website yet)`]] : []),
  ];
  const subject = `New ${data.type || 'website'} enquiry: ${data.name}${data.company ? ` (${data.company})` : ''}`;
  const text = rows.map(([label, value]) => `${label}: ${value}`).join('\n');
  const html = `<h2 style="font-family:sans-serif">${escape(subject)}</h2><table style="font-family:sans-serif;font-size:14px;border-collapse:collapse">${rows
    .map(([label, value]) => `<tr><td style="padding:6px 14px 6px 0;color:#666;vertical-align:top">${label}</td><td style="padding:6px 0;white-space:pre-wrap">${escape(value)}</td></tr>`)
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

    const docs = isDocRequest ? documentsFor(data.products, data.doc, documents) : [];
    // Sent after the response, so fetching the PDFs does not hold up the visitor's download.
    if (docs.length && data.email && EMAIL.test(data.email)) after(() => emailDocuments(docs, data));
  }

  if (saved || emailed) return NextResponse.json({ ok: true, saved, emailed });
  console.warn('[enquiry] Neither Firestore nor email worked, so this enquiry was not kept:\n' + text);
  // In development, accept it so the form can be tested. In production, report the failure
  // so the visitor is told to email instead of the lead being lost.
  if (process.env.NODE_ENV !== 'production') return NextResponse.json({ ok: true, saved: false, emailed: false });
  return NextResponse.json({ ok: false, error: 'Enquiries are not configured.' }, { status: 503 });
}
