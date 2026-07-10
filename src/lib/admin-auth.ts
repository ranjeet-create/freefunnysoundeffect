/**
 * Single shared-password admin gate — no accounts, no database. The session
 * cookie is an opaque `expiresAt.signature` token, HMAC-signed server-side so
 * it can't be forged or extended by tampering with the expiry.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { AstroCookies } from 'astro';

export const ADMIN_COOKIE_NAME = 'ffse_admin_session';
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function sign(payload: string, secret: string): string {
	return createHmac('sha256', secret).update(payload).digest('hex');
}

export function createSessionToken(secret: string): string {
	const expiresAt = Date.now() + SESSION_TTL_MS;
	const signature = sign(`admin.${expiresAt}`, secret);
	return `${expiresAt}.${signature}`;
}

export function verifySessionToken(token: string | undefined, secret: string): boolean {
	if (!token) return false;
	const [expiresAtStr, signature] = token.split('.');
	if (!expiresAtStr || !signature) return false;

	const expiresAt = Number(expiresAtStr);
	if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;

	const expected = Buffer.from(sign(`admin.${expiresAt}`, secret), 'hex');
	const actual = Buffer.from(signature, 'hex');
	if (expected.length !== actual.length) return false;
	return timingSafeEqual(expected, actual);
}

export function passwordMatches(candidate: string, actual: string): boolean {
	const candidateBuf = Buffer.from(candidate);
	const actualBuf = Buffer.from(actual);
	if (candidateBuf.length !== actualBuf.length) return false;
	return timingSafeEqual(candidateBuf, actualBuf);
}

export function isAuthenticated(cookies: AstroCookies, secret: string): boolean {
	return verifySessionToken(cookies.get(ADMIN_COOKIE_NAME)?.value, secret);
}

/** For API routes: returns a 401 Response if the caller isn't an authenticated admin, else null. */
export function requireAdminSession(cookies: AstroCookies): Response | null {
	const secret = import.meta.env.ADMIN_SESSION_SECRET;
	if (!secret || !isAuthenticated(cookies, secret)) {
		return new Response(JSON.stringify({ error: 'Unauthorized' }), {
			status: 401,
			headers: { 'Content-Type': 'application/json' },
		});
	}
	return null;
}
