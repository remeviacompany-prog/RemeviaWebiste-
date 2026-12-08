import { NextResponse } from 'next/server';
import { saveRecord } from '../../lib/firebase';

// Newsletter sign-ups from the "Remevia field brief" popup, saved in Firestore → subscribers.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 });
  }

  // Hidden field that people never fill in; bots usually do.
  if (body.website) return NextResponse.json({ ok: true });

  const email = String(body.email ?? '').trim().slice(0, 200);
  const page = String(body.page ?? '').trim().slice(0, 300);
  if (!EMAIL.test(email)) {
    return NextResponse.json({ ok: false, error: 'Enter a valid email address.' }, { status: 400 });
  }

  try {
    const saved = await saveRecord('subscribers', { email, page });
    if (!saved) console.warn('[subscribe] Firebase is not configured, so this sign-up was not kept: ' + email);
    return NextResponse.json({ ok: true, saved });
  } catch (err) {
    console.error('[subscribe] Firestore save failed', err?.code || err?.message || err);
    return NextResponse.json({ ok: false, error: 'Could not save.' }, { status: 502 });
  }
}
