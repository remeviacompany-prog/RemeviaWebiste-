import { NextResponse } from 'next/server';
import { docFor, fileUrl } from '../../data/documents';

// /api/document?product=tltreat&kind=brochure
// Streams the PDF from Firebase Storage as an attachment. Firebase itself serves PDFs "inline", so a direct
// link opens a tab (often stopped by pop-up blockers) instead of saving the file. Only documents listed in
// app/data/documents.js can be fetched.
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const item = docFor(searchParams.get('product') || '', searchParams.get('kind') || '');
  if (!item) return NextResponse.json({ ok: false, error: 'Document not found.' }, { status: 404 });

  const source = new URL(fileUrl(item.file), request.url);
  const file = await fetch(source, { cache: 'no-store' }).catch(() => null);
  if (!file?.ok || !file.body) return NextResponse.redirect(source, 302);

  const headers = {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${item.file.split('/').pop()}"`,
    'Cache-Control': 'public, max-age=3600, s-maxage=86400',
  };
  const size = file.headers.get('content-length');
  if (size && !file.headers.get('content-encoding')) headers['Content-Length'] = size;
  return new Response(file.body, { headers });
}
