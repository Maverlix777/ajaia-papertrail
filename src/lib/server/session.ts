import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { DEMO_USERS, type User } from '../contracts';
import { ApiError } from './http';

const COOKIE = 'papertrail_session';
const MAX_AGE = 60 * 60 * 24 * 7;
const globals = globalThis as typeof globalThis & { papertrailDevelopmentKey?: string };

export function findDemoUser(id: string): User | undefined {
  return DEMO_USERS.find((user) => user.id === id);
}

function sessionKey() {
  if (process.env.SESSION_SECRET?.trim()) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === 'production') {
    throw new ApiError(503, 'Demo session service is not configured.');
  }
  // A per-process key supports development and HMR without a committed secret.
  return globals.papertrailDevelopmentKey ??= randomBytes(32).toString('base64url');
}

function signature(payload: string, key: string) {
  return createHmac('sha256', key).update(payload).digest('base64url');
}

export function sessionUser(request: Request): User | null {
  const key = sessionKey();
  const cookie = request.headers.get('cookie')?.split(';')
    .map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`));
  const match = cookie?.slice(COOKIE.length + 1).match(/^([a-z]{1,20})\.(\d{1,12})\.([A-Za-z0-9_-]{43})$/);
  if (!match) return null;
  const [, id, expires, sent] = match;
  if (Number(expires) <= Math.floor(Date.now() / 1000)) return null;
  const expected = signature(`${id}.${expires}`, key);
  if (!timingSafeEqual(Buffer.from(sent), Buffer.from(expected))) return null;
  return findDemoUser(id) ?? null;
}

export function requireUser(request: Request): User {
  const user = sessionUser(request);
  if (!user) throw new ApiError(401, 'Choose a demo identity first.');
  return user;
}

export function sessionCookie(user: User | null, secure: boolean): string {
  const key = sessionKey();
  const payload = user ? `${user.id}.${Math.floor(Date.now() / 1000) + MAX_AGE}` : '';
  const value = user ? `${payload}.${signature(payload, key)}` : '';
  return `${COOKIE}=${value}; Path=/; Max-Age=${user ? MAX_AGE : 0}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}
