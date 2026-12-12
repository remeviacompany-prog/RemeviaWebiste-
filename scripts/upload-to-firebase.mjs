// Uploads the website's documents, images and videos to Firebase Storage, keeping the same paths
// (docs/..., assets/img/..., assets/video/...), so the site can load them from Firebase instead of
// the web host.
//
// Run from the project folder, with the Firebase Admin values in .env.local:
//   FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, FIREBASE_STORAGE_BUCKET
//   npm run upload:firebase
//
// Files are made readable through the Storage security rules (see /storage.rules), served at
//   https://firebasestorage.googleapis.com/v0/b/<bucket>/o/<url-encoded path>?alt=media

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname, sep } from 'node:path';
import { initializeApp, cert } from 'firebase-admin/app';
import { getStorage } from 'firebase-admin/storage';

// Minimal .env.local reader (no extra dependency).
if (existsSync('.env.local')) {
  const text = readFileSync('.env.local', 'utf8');
  for (const match of text.matchAll(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/gm)) {
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (!(match[1] in process.env)) process.env[match[1]] = value;
  }
}

const projectId = process.env.FIREBASE_PROJECT_ID || 'remevia-website';
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
const bucketName = process.env.FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`;
if (!clientEmail || !privateKey) {
  console.error('Set FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY in .env.local first.');
  process.exit(1);
}

initializeApp({ credential: cert({ projectId, clientEmail, privateKey }), storageBucket: bucketName });
const bucket = getStorage().bucket();

const TYPES = {
  '.pdf': 'application/pdf', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4': 'video/mp4',
};
const ROOTS = ['public/docs', 'public/assets/img', 'public/assets/video'];

const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});

let count = 0;
for (const root of ROOTS) {
  if (!existsSync(root)) continue;
  for (const file of walk(root)) {
    const type = TYPES[extname(file).toLowerCase()];
    if (!type) continue;
    const destination = relative('public', file).split(sep).join('/');
    await bucket.upload(file, {
      destination,
      metadata: {
        contentType: type,
        // Cached for a year by browsers and Google's edge; change a file's name to replace it.
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });
    count += 1;
    console.log(`uploaded ${destination}`);
  }
}
console.log(`Done: ${count} files in gs://${bucketName}`);
