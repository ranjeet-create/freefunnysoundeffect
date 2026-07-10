import type { APIRoute } from 'astro';
import { ADMIN_COOKIE_NAME, SESSION_TTL_MS, createSessionToken, passwordMatches } from '../../../lib/admin-auth';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
	const adminPassword = import.meta.env.ADMIN_PASSWORD;
	const sessionSecret = import.meta.env.ADMIN_SESSION_SECRET;

	if (!adminPassword || !sessionSecret) {
		return new Response('Admin auth is not configured (missing env vars).', { status: 500 });
	}

	const formData = await request.formData();
	const password = String(formData.get('password') ?? '');

	if (!passwordMatches(password, adminPassword)) {
		return redirect('/admin/login/?error=1');
	}

	cookies.set(ADMIN_COOKIE_NAME, createSessionToken(sessionSecret), {
		httpOnly: true,
		secure: true,
		sameSite: 'lax',
		path: '/',
		maxAge: SESSION_TTL_MS / 1000,
	});

	return redirect('/admin/');
};
