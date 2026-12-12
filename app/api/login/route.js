import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { COOKIE, authToken, isAuthed } from '@/lib/auth';

export async function GET(req) {
  return NextResponse.json({ authed: isAuthed(req), passwordRequired: !!process.env.APP_PASSWORD });
}

export async function POST(req) {
  const { password } = await req.json().catch(() => ({}));
  const want = process.env.APP_PASSWORD || '';
  const a = crypto.createHash('sha256').update(String(password || '')).digest();
  const b = crypto.createHash('sha256').update(want).digest();
  if (want && !crypto.timingSafeEqual(a, b)) {
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: 'Wrong password' }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, authToken(), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 400,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE);
  return res;
}
