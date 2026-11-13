const PASSWORD_ITERATIONS = 100_000;
const PASSWORD_KEY_LENGTH = 256;
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const SESSION_COOKIE = "luma_session";

type UserRow = {
	id: string;
	username: string;
	password_hash: string;
	password_salt: string;
	password_iterations: number;
};

export type AuthUser = {
	id: string;
	username: string;
};

export type AuthResult =
	| { ok: true; user: AuthUser; responseHeaders?: HeadersInit }
	| { ok: false; status: number; error: string };

function toBase64Url(bytes: Uint8Array): string {
	let binary = "";
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array {
	const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
	const binary = atob(base64);
	return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function derivePasswordHash(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
	const key = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(password),
		"PBKDF2",
		false,
		["deriveBits"],
	);
	const bits = await crypto.subtle.deriveBits(
		{ name: "PBKDF2", hash: "SHA-256", salt, iterations },
		key,
		PASSWORD_KEY_LENGTH,
	);
	return new Uint8Array(bits);
}

async function hashSessionToken(token: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
	return toBase64Url(new Uint8Array(digest));
}

function sessionCookie(token: string, requestUrl: URL): string {
	const secure = requestUrl.protocol === "https:" ? "; Secure" : "";
	return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax${secure}`;
}

function clearSessionCookie(requestUrl: URL): string {
	const secure = requestUrl.protocol === "https:" ? "; Secure" : "";
	return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`;
}

function readSessionCookie(request: Request): string | null {
	const cookieHeader = request.headers.get("Cookie");
	if (!cookieHeader) return null;

	for (const cookie of cookieHeader.split(";")) {
		const separator = cookie.indexOf("=");
		if (separator < 0) continue;
		if (cookie.slice(0, separator).trim() === SESSION_COOKIE) {
			return cookie.slice(separator + 1).trim() || null;
		}
	}
	return null;
}

function validUsername(value: unknown): value is string {
	return typeof value === "string" && /^[a-zA-Z0-9._-]{3,32}$/.test(value);
}

function validPassword(value: unknown): value is string {
	return typeof value === "string" && value.length >= 12 && value.length <= 128;
}

export async function registerUser(
	database: D1Database,
	usernameInput: unknown,
	passwordInput: unknown,
	requestUrl: URL,
): Promise<AuthResult> {
	const username = typeof usernameInput === "string" ? usernameInput.trim() : "";
	if (!validUsername(username)) {
		return { ok: false, status: 400, error: "El nombre de usuario debe tener entre 3 y 32 caracteres y solo puede contener letras, números, punto, guion y guion bajo." };
	}
	if (!validPassword(passwordInput)) {
		return { ok: false, status: 400, error: "La contraseña debe tener entre 12 y 128 caracteres." };
	}

	const existingUser = await database.prepare("SELECT 1 AS present FROM users LIMIT 1").first();
	if (existingUser) {
		return { ok: false, status: 409, error: "Ya existe una cuenta en Luma. El registro inicial está cerrado." };
	}

	const userId = crypto.randomUUID();
	const now = new Date().toISOString();
	const salt = crypto.getRandomValues(new Uint8Array(16));
	const passwordHash = await derivePasswordHash(passwordInput, salt, PASSWORD_ITERATIONS);
	const token = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
	const tokenHash = await hashSessionToken(token);
	const sessionId = crypto.randomUUID();
	const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

	const results = await database.batch([
		database.prepare(
			`INSERT INTO users (id, username, password_hash, password_salt, password_iterations, created_at, updated_at)
			 SELECT ?, ?, ?, ?, ?, ?, ?
			 WHERE NOT EXISTS (SELECT 1 FROM users)`,
		).bind(userId, username, toBase64Url(passwordHash), toBase64Url(salt), PASSWORD_ITERATIONS, now, now),
		database.prepare(
			`INSERT INTO user_settings (user_id, created_at, updated_at)
			 SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE id = ?)`,
		).bind(userId, now, now, userId),
		database.prepare(
			`INSERT INTO user_sessions (id, user_id, token_hash, expires_at, last_used_at, created_at)
			 SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM users WHERE id = ?)`,
		).bind(sessionId, userId, tokenHash, expiresAt, now, now, userId),
	]);

	if ((results[0]?.meta.changes ?? 0) !== 1) {
		return { ok: false, status: 409, error: "Ya existe una cuenta en Luma. El registro inicial está cerrado." };
	}

	return {
		ok: true,
		user: { id: userId, username },
		responseHeaders: { "Set-Cookie": sessionCookie(token, requestUrl) },
	};
}

export async function loginUser(
	database: D1Database,
	usernameInput: unknown,
	passwordInput: unknown,
	requestUrl: URL,
): Promise<AuthResult> {
	const username = typeof usernameInput === "string" ? usernameInput.trim() : "";
	if (!validUsername(username) || typeof passwordInput !== "string" || passwordInput.length > 128) {
		return { ok: false, status: 401, error: "Usuario o contraseña incorrectos." };
	}

	const user = await database
		.prepare("SELECT id, username, password_hash, password_salt, password_iterations FROM users WHERE username = ?")
		.bind(username)
		.first<UserRow>();

	if (!user) return { ok: false, status: 401, error: "Usuario o contraseña incorrectos." };

	const salt = fromBase64Url(user.password_salt);
	const expectedHash = fromBase64Url(user.password_hash);
	const actualHash = await derivePasswordHash(passwordInput, salt, user.password_iterations);
	let difference = expectedHash.length ^ actualHash.length;
	for (let index = 0; index < Math.min(expectedHash.length, actualHash.length); index++) {
		difference |= expectedHash[index] ^ actualHash[index];
	}
	if (difference !== 0) {
		return { ok: false, status: 401, error: "Usuario o contraseña incorrectos." };
	}

	const token = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
	const tokenHash = await hashSessionToken(token);
	const now = new Date().toISOString();
	const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

	await database
		.prepare(
			"INSERT INTO user_sessions (id, user_id, token_hash, expires_at, last_used_at, created_at) VALUES (?, ?, ?, ?, ?, ?)",
		)
		.bind(crypto.randomUUID(), user.id, tokenHash, expiresAt, now, now)
		.run();

	return {
		ok: true,
		user: { id: user.id, username: user.username },
		responseHeaders: { "Set-Cookie": sessionCookie(token, requestUrl) },
	};
}

export async function getSessionUser(
	database: D1Database,
	request: Request,
	requestUrl: URL,
): Promise<{ user: AuthUser; responseHeaders: HeadersInit } | null> {
	const token = readSessionCookie(request);
	if (!token) return null;

	const tokenHash = await hashSessionToken(token);
	const now = new Date().toISOString();
	const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
	const session = await database
		.prepare(
			`UPDATE user_sessions
			 SET last_used_at = ?, expires_at = ?
			 WHERE token_hash = ?
			   AND revoked_at IS NULL
			   AND expires_at > ?
			 RETURNING user_id`,
		)
		.bind(now, expiresAt, tokenHash, now)
		.first<{ user_id: string }>();

	if (!session) return null;

	const user = await database
		.prepare("SELECT id, username FROM users WHERE id = ?")
		.bind(session.user_id)
		.first<AuthUser>();

	if (!user) return null;

	return {
		user,
		responseHeaders: { "Set-Cookie": sessionCookie(token, requestUrl) },
	};
}

export async function logoutUser(database: D1Database, request: Request, requestUrl: URL): Promise<HeadersInit> {
	const token = readSessionCookie(request);
	if (token) {
		const tokenHash = await hashSessionToken(token);
		await database
			.prepare("UPDATE user_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL")
			.bind(new Date().toISOString(), tokenHash)
			.run();
	}
	return { "Set-Cookie": clearSessionCookie(requestUrl) };
}
