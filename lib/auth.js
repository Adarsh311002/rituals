import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getDb } from './db';

export const COOKIE = 'tracker_auth';

export function authToken() {
  return crypto.createHash('sha256').update('tracker-v1:' + (process.env.APP_PASSWORD || '')).digest('hex');
}

export function isAuthed(req) {
  if (!process.env.APP_PASSWORD) return true;
  const got = req.cookies.get(COOKIE)?.value || '';
  const want = authToken();
  return got.length === want.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

// Wraps a route handler: checks the login cookie, provides the db query function, and turns errors into JSON.
export function route(fn) {
  return async (req) => {
    if (!isAuthed(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    try {
      const q = await getDb();
      const body = ['POST', 'PATCH', 'PUT'].includes(req.method) ? await req.json().catch(() => ({})) : {};
      const result = await fn({ req, q, body, params: req.nextUrl.searchParams });
      return result instanceof Response ? result : NextResponse.json(result ?? { ok: true });
    } catch (e) {
      console.error(e);
      const status = e.status || 500;
      return NextResponse.json({ error: e.message || 'Server error' }, { status });
    }
  };
}

export function bad(message) {
  const e = new Error(message);
  e.status = 400;
  return e;
}

export const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const cleanTitle = (s) => {
  const t = typeof s === 'string' ? s.trim().slice(0, 500) : '';
  if (!t) throw bad('Title is required');
  return t;
};
