import { NextResponse } from 'next/server';

// Serves documents, images and videos from Firebase Storage instead of the web host, so they do not
// use the host's bandwidth. Default: the Remevia bucket below. Set NEXT_PUBLIC_FILES_BASE=local to
// serve them from /public instead. New files: upload with `npm run upload:firebase`
// (same paths: docs/..., assets/img/..., assets/video/...).

const FIREBASE_FILES = 'https://firebasestorage.googleapis.com/v0/b/remevia-website.firebasestorage.app/o/';
const BASE = process.env.NEXT_PUBLIC_FILES_BASE === 'local' ? '' : (process.env.NEXT_PUBLIC_FILES_BASE || FIREBASE_FILES);

export function proxy(request) {
  if (!BASE.includes('firebasestorage.googleapis.com')) return NextResponse.next();
  const path = decodeURIComponent(request.nextUrl.pathname.slice(1)); // e.g. assets/img/tltreat.webp
  const target = `${BASE.replace(/\/?$/, '/')}${encodeURIComponent(path)}?alt=media`;
  const res = NextResponse.redirect(target, 308);
  // Let browsers and Vercel's edge remember the redirect so each file is looked up once.
  res.headers.set('Cache-Control', 'public, max-age=86400, s-maxage=31536000');
  return res;
}

export const config = {
  matcher: ['/docs/:path*', '/assets/img/:path*', '/assets/video/:path*'],
};
