// Firebase (Firestore) for the website's server routes: saves enquiries, datasheet requests and
// newsletter sign-ups so no lead is lost, even when email is not set up.
//
// Writes go through Firestore's REST API, so no API key or secret is needed: the Firestore
// security rules (copy in /firestore.rules, live in Firebase console → Firestore → Rules) only
// allow adding documents to `enquiries` and `subscribers`, with the expected fields, and nobody
// can read them back from outside. View them in the Firebase console → Firestore → Data.
//
// Optional setting (Vercel → Project → Settings → Environment Variables):
//   FIREBASE_PROJECT_ID   defaults to remevia-website
//   FIREBASE_DISABLED=1   turn saving off (for example in a preview deployment)

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'remevia-website';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

export const firebaseConfigured = process.env.FIREBASE_DISABLED !== '1';

// Firestore REST wants every field typed; the site only stores strings.
const toFields = (data) => Object.fromEntries(
  Object.entries(data).map(([key, value]) => [key, { stringValue: String(value ?? '') }]),
);

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(15)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 20);

// Adds one document to a collection with a server `createdAt` time. Returns true when saved,
// false when saving is turned off. Throws if Firestore rejects it (for example a field the
// security rules do not allow).
export async function saveRecord(collectionName, data) {
  if (!firebaseConfigured) return false;
  const name = `projects/${PROJECT_ID}/databases/(default)/documents/${collectionName}/${randomId()}`;
  const res = await fetch(`${BASE}:commit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      writes: [{
        update: { name, fields: toFields(data) },
        updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
        currentDocument: { exists: false },
      }],
    }),
  });
  if (!res.ok) throw new Error(`Firestore ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return true;
}
