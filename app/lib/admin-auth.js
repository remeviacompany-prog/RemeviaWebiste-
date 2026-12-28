// The admin login. One account, kept in the site store with the password hashed (scrypt). The first
// login is ID "1", password "1"; on the live site that login can only be used to choose a new email
// and password (see `mustChange`).
//
// Forgotten password: delete the document admin/account in the Firebase console → Firestore. The
// first login then works again.

import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { readStore, updateStore } from './site-store';

const COOKIE = 'remevia-admin';
const HOURS = 12;
const FIRST = { id: '1', password: '1' };

const hash = (password, salt) => scryptSync(password, salt, 64).toString('hex');
const same = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
const newAccount = (id, password, first = false) => {
  const salt = randomBytes(16).toString('hex');
  // A new secret signs everyone out, so changing the password also ends other sessions.
  return { id, salt, hash: hash(password, salt), secret: randomBytes(32).toString('hex'), first };
};

const sign = (body, secret) => createHmac('sha256', secret).update(body).digest('base64url');

async function startSession(account) {
  const body = String(Date.now() + HOURS * 3600 * 1000);
  (await cookies()).set(COOKIE, `${body}.${sign(body, account.secret)}`, {
    httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' && process.env.ADMIN_LOCAL !== '1', path: '/', maxAge: HOURS * 3600,
  });
}

const matches = (account, password) => same(hash(password, account.salt), account.hash);

export async function login(id, password) {
  let account = await readStore('account');
  if (!account) {
    if (id !== FIRST.id || password !== FIRST.password) return false;
    account = await updateStore('account', (current) => current || newAccount(FIRST.id, FIRST.password, true));
  }
  const ok = matches(account, password) && same(id.toLowerCase(), account.id.toLowerCase());
  if (ok) await startSession(account);
  return ok;
}

export async function logout() {
  (await cookies()).delete(COOKIE);
}

// The signed-in admin, or null.
export async function currentAdmin() {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return null;
  const [body, signature] = value.split('.');
  if (!body || !signature || !(Number(body) > Date.now())) return null;
  const account = await readStore('account');
  if (!account || !same(signature, sign(body, account.secret))) return null;
  return { id: account.id, first: Boolean(account.first), mustChange: Boolean(account.first) && process.env.NODE_ENV === 'production' };
}

// Returns an error message, or null when changed.
export async function changeAccount({ current, email, password }) {
  const account = await readStore('account');
  if (!account || !matches(account, current)) return 'The current password is not right.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return 'Enter a valid email address.';
  if (password.length < 8 || password.length > 200) return 'Use at least 8 characters for the new password.';
  await startSession(await updateStore('account', () => newAccount(email, password)));
  return null;
}
