import 'server-only';

import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export const GUEST_CART_COOKIE_NAME = 'ts_guest_cart';
const THIRTY_DAYS_SECONDS = 60 * 60 * 24 * 30;

function getCookieSecret(): string | null {
  const secret = process.env.GUEST_CART_COOKIE_SECRET;
  if (!secret || secret.length < 16) {
    return null;
  }
  return secret;
}

export function signGuestToken(token: string, secret: string): string {
  const sig = createHmac('sha256', secret).update(token).digest('hex');
  return `${token}.${sig}`;
}

export function verifySignedGuestToken(
  cookieValue: string | undefined,
  secret: string,
): string | null {
  if (!cookieValue) return null;
  const dotIdx = cookieValue.lastIndexOf('.');
  if (dotIdx <= 0) return null;

  const token = cookieValue.slice(0, dotIdx);
  const providedSig = cookieValue.slice(dotIdx + 1);
  if (!token || !providedSig) return null;

  const expectedSig = createHmac('sha256', secret).update(token).digest('hex');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }

  return timingSafeEqual(providedBuf, expectedBuf) ? token : null;
}

export async function readVerifiedGuestToken(): Promise<string | null> {
  const secret = getCookieSecret();
  if (!secret) return null;

  const store = await cookies();
  const raw = store.get(GUEST_CART_COOKIE_NAME)?.value;
  return verifySignedGuestToken(raw, secret);
}

export async function getOrCreateGuestTokenCookie(): Promise<string | null> {
  const secret = getCookieSecret();
  if (!secret) return null;

  const existing = await readVerifiedGuestToken();
  if (existing) return existing;

  const token = randomUUID();
  const signed = signGuestToken(token, secret);
  const store = await cookies();
  store.set(GUEST_CART_COOKIE_NAME, signed, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: THIRTY_DAYS_SECONDS,
  });
  return token;
}

export async function clearGuestTokenCookie(): Promise<void> {
  const store = await cookies();
  store.delete(GUEST_CART_COOKIE_NAME);
}
