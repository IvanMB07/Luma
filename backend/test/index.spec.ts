import {
	env,
	createExecutionContext,
	waitOnExecutionContext,
	SELF,
} from "cloudflare:test";
import { beforeEach, describe, it, expect, vi } from "vitest";
import worker from "../src/index";

const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

async function resetUsers(): Promise<void> {
	await env.luma_db.prepare("DELETE FROM users").run();
}

async function postJson(path: string, body: unknown): Promise<Response> {
	return SELF.fetch(`https://example.com${path}`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
}

describe("Health endpoint", () => {
	it("reports the Worker and D1 as available", async () => {
		const request = new IncomingRequest("http://example.com/api/health");
		const context = createExecutionContext();
		const response = await worker.fetch(request, env, context);

		await waitOnExecutionContext(context);

		expect(response.status).toBe(200);
		expect(response.headers.get("Cache-Control")).toBe("no-store");
		await expect(response.json()).resolves.toMatchObject({
			status: "ok",
			services: {
				worker: "ok",
				database: "ok",
			},
		});
	});

	it("works through the Cloudflare integration runtime", async () => {
		const response = await SELF.fetch("https://example.com/api/health");

		expect(response.status).toBe(200);
		await expect(response.json()).resolves.toMatchObject({
			status: "ok",
			services: {
				worker: "ok",
				database: "ok",
			},
		});
	});

	it("returns 503 when D1 cannot be queried", async () => {
		const brokenDatabase = {
			prepare: vi.fn(() => {
				throw new Error("Database connection failed");
			}),
		};
		const brokenEnv = {
			...env,
			luma_db: brokenDatabase,
		} as unknown as Env;
		const request = new IncomingRequest("http://example.com/api/health");
		const context = createExecutionContext();

		const response = await worker.fetch(request, brokenEnv, context);
		await waitOnExecutionContext(context);

		expect(response.status).toBe(503);
		await expect(response.json()).resolves.toMatchObject({
			status: "degraded",
			services: {
				worker: "ok",
				database: "unavailable",
			},
		});
	});

	it("rejects methods other than GET", async () => {
		const request = new IncomingRequest("http://example.com/api/health", {
			method: "POST",
		});
		const response = await worker.fetch(request, env, createExecutionContext());

		expect(response.status).toBe(405);
		expect(response.headers.get("Allow")).toBe("GET");
	});

	it("returns 404 for unknown API routes", async () => {
		const request = new IncomingRequest("http://example.com/api/unknown");
		const response = await worker.fetch(request, env, createExecutionContext());

		expect(response.status).toBe(404);
		await expect(response.json()).resolves.toEqual({ error: "Not found" });
	});
});

describe("Authentication", () => {
	beforeEach(async () => {
		await resetUsers();
	});

	it("registers the first account and issues an HttpOnly session cookie", async () => {
		const response = await postJson("/api/auth/register", {
			username: "ivan",
			password: "correct horse battery staple",
		});

		expect(response.status).toBe(200);
		expect(response.headers.get("Set-Cookie")).toContain("HttpOnly");
		expect(response.headers.get("Set-Cookie")).toContain("SameSite=Lax");
		expect(response.headers.get("Set-Cookie")).toContain("Max-Age=2592000");
		await expect(response.json()).resolves.toMatchObject({
			user: { username: "ivan" },
		});
	});

	it("allows up to five independent accounts and rejects the sixth", async () => {
		for (let index = 1; index <= 5; index++) {
			const response = await postJson("/api/auth/register", {
				username: `user${index}`,
				password: "correct horse battery staple",
			});
			expect(response.status).toBe(200);
			expect(response.headers.get("Set-Cookie")).toContain("HttpOnly");
		}

		const sixth = await postJson("/api/auth/register", {
			username: "user6",
			password: "correct horse battery staple",
		});
		expect(sixth.status).toBe(409);
		await expect(sixth.json()).resolves.toMatchObject({
			error: "Luma ha alcanzado el límite de 5 cuentas. No se pueden crear más usuarios.",
		});
		expect(await env.luma_db.prepare("SELECT COUNT(*) AS total FROM users").first<{ total: number }>()).toMatchObject({ total: 5 });
	});

	it("keeps authenticated review history isolated between accounts", async () => {
		const first = await postJson("/api/auth/register", {
			username: "ivan",
			password: "correct horse battery staple",
		});
		const second = await postJson("/api/auth/register", {
			username: "partner",
			password: "another secure password",
		});
		const firstCookie = first.headers.get("Set-Cookie")!.split(";")[0];
		const secondCookie = second.headers.get("Set-Cookie")!.split(";")[0];
		const firstUser = (await first.json() as { user: { id: string } }).user;
		const secondUser = (await second.json() as { user: { id: string } }).user;
		const reviewId = crypto.randomUUID();
		const analysisId = crypto.randomUUID();
		const now = new Date().toISOString();

		await env.luma_db.batch([
			env.luma_db.prepare(
				"INSERT INTO daily_reviews (id, user_id, review_date, status, started_at, completed_at, created_at, updated_at) VALUES (?, ?, ?, 'completed', ?, ?, ?, ?)",
			).bind(reviewId, firstUser.id, "2026-11-15", now, now, now, now),
			env.luma_db.prepare(
				"INSERT INTO daily_analyses (id, user_id, review_id, status, created_at, updated_at) VALUES (?, ?, ?, 'pending', ?, ?)",
			).bind(analysisId, firstUser.id, reviewId, now, now),
		]);

		const firstHistory = await SELF.fetch("https://example.com/api/reviews/history", {
			headers: { Cookie: firstCookie },
		});
		const secondHistory = await SELF.fetch("https://example.com/api/reviews/history", {
			headers: { Cookie: secondCookie },
		});

		expect(firstHistory.status).toBe(200);
		expect(secondHistory.status).toBe(200);
		expect(await firstHistory.json()).toMatchObject([{ reviewDate: "2026-11-15", analysisId }]);
		await expect(secondHistory.json()).resolves.toEqual([]);
		const users = await env.luma_db.prepare("SELECT COUNT(*) AS total FROM users").first<{ total: number }>();
		expect(users?.total).toBe(2);
		expect(secondUser.id).not.toBe(firstUser.id);
	});

	it("rejects weak passwords and invalid usernames", async () => {
		const weakPassword = await postJson("/api/auth/register", {
			username: "ivan",
			password: "short",
		});
		const invalidUsername = await postJson("/api/auth/register", {
			username: "i",
			password: "a sufficiently long password",
		});

		expect(weakPassword.status).toBe(400);
		expect(invalidUsername.status).toBe(400);
	});

	it("logs in, resolves the session and revokes it on logout", async () => {
		await postJson("/api/auth/register", {
			username: "ivan",
			password: "correct horse battery staple",
		});

		const login = await postJson("/api/auth/login", {
			username: "ivan",
			password: "correct horse battery staple",
		});
		expect(login.status).toBe(200);
		const cookie = login.headers.get("Set-Cookie");
		expect(cookie).toBeTruthy();
		const cookiePair = cookie!.split(";")[0];

		const session = await SELF.fetch("https://example.com/api/auth/me", {
			headers: { Cookie: cookiePair },
		});
		expect(session.status).toBe(200);
		expect(session.headers.get("Set-Cookie")).toContain("Max-Age=2592000");
		await expect(session.json()).resolves.toMatchObject({
			user: { username: "ivan" },
		});

		const logout = await SELF.fetch("https://example.com/api/auth/logout", {
			method: "POST",
			headers: { Cookie: cookiePair },
		});
		expect(logout.status).toBe(200);

		const afterLogout = await SELF.fetch("https://example.com/api/auth/me", {
			headers: { Cookie: cookiePair },
		});
		expect(afterLogout.status).toBe(401);
	});

	it("returns the same error for unknown users and incorrect passwords", async () => {
		await postJson("/api/auth/register", {
			username: "ivan",
			password: "correct horse battery staple",
		});
		const unknown = await postJson("/api/auth/login", {
			username: "nobody",
			password: "correct horse battery staple",
		});
		const incorrect = await postJson("/api/auth/login", {
			username: "ivan",
			password: "incorrect password value",
		});

		expect(unknown.status).toBe(401);
		expect(incorrect.status).toBe(401);
		await expect(unknown.json()).resolves.toEqual(await incorrect.json());
	});
});

describe("Manual push notification test", () => {
	beforeEach(async () => {
		await resetUsers();
	});

	it("requires an authenticated session", async () => {
		const response = await SELF.fetch("https://example.com/api/notifications/test", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: "{}",
		});

		expect(response.status).toBe(401);
		await expect(response.json()).resolves.toEqual({ error: "No hay una sesión activa." });
	});

	it("only accepts POST requests for an authenticated user", async () => {
		const registration = await postJson("/api/auth/register", {
			username: "pushuser",
			password: "correct horse battery staple",
		});
		const cookie = registration.headers.get("Set-Cookie")!.split(";")[0];

		const response = await SELF.fetch("https://example.com/api/notifications/test", {
			method: "GET",
			headers: { Cookie: cookie },
		});

		expect(response.status).toBe(405);
		expect(response.headers.get("Allow")).toBe("POST");
	});
});

describe("Weekly AI home summary", () => {
	beforeEach(async () => {
		await resetUsers();
	});

	it("recovers a stale weekly generation when the summary is requested again", async () => {
		const registration = await postJson("/api/auth/register", {
			username: "weekly_recovery",
			password: "correct horse battery staple",
		});
		const cookie = registration.headers.get("Set-Cookie")!.split(";")[0];
		const staleAt = new Date(Date.now() - 3 * 60 * 1000).toISOString();
		const now = new Date().toISOString();
		const user = await env.luma_db.prepare("SELECT id FROM users WHERE username = ?")
			.bind("weekly_recovery").first<{ id: string }>();
		expect(user).toBeTruthy();

		await env.luma_db.prepare(
			"INSERT INTO weekly_summaries (id, user_id, week_start, week_end, context_hash, prompt_version, status, content, generated_at, requested_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'generating', NULL, NULL, ?, ?)"
		).bind(crypto.randomUUID(), user!.id,
			"2026-11-09", "2026-11-15", "stale-context-hash", "weekly-home-summary-v3", now, staleAt).run();

		const request = new IncomingRequest("http://example.com/api/reviews/weekly-summary?date=2026-11-13", {
			headers: { Cookie: cookie },
		});
		const context = createExecutionContext();
		const response = await worker.fetch(request, env, context);
		const responseBody = await response.json() as {
			status: string;
			contextHash: string;
		};
		await waitOnExecutionContext(context);

		expect(response.status).toBe(200);
		expect(responseBody.status).toBe("generating");
		expect(responseBody.contextHash).toMatch(/^[a-f0-9]{64}$/);

		const status = await SELF.fetch(
			`https://example.com/api/reviews/weekly-summary/status?date=2026-11-13&contextHash=${responseBody.contextHash}`,
			{ headers: { Cookie: cookie } },
		);
		expect(status.status).toBe(200);
		await expect(status.json()).resolves.toMatchObject({
			status: "completed",
			isCurrent: true,
			content: expect.any(String),
		});
	});

	it("persists the first weekly summary and reuses it when the data has not changed", async () => {
		const registration = await postJson("/api/auth/register", {
			username: "weekly",
			password: "correct horse battery staple",
		});
		const cookie = registration.headers.get("Set-Cookie")!.split(";")[0];
		const request = new IncomingRequest("http://example.com/api/reviews/weekly-summary?date=2026-11-13", {
			headers: { Cookie: cookie },
		});
		const firstContext = createExecutionContext();
		const initial = await worker.fetch(request, env, firstContext);
		await waitOnExecutionContext(firstContext);
		expect(initial.status).toBe(200);

		// The initial response is returned before waitUntil finishes. Read the persisted result afterwards.
		const first = await SELF.fetch("https://example.com/api/reviews/weekly-summary?date=2026-11-13", {
			headers: { Cookie: cookie },
		});
		expect(first.status).toBe(200);
		const firstBody = await first.json() as {
			status: string; content: string | null; generatedAt: string | null; isCurrent: boolean; contextHash: string;
		};
		expect(firstBody).toMatchObject({
			status: "completed",
			content: expect.any(String),
			isCurrent: true,
		});

		const second = await SELF.fetch("https://example.com/api/reviews/weekly-summary?date=2026-11-13", {
			headers: { Cookie: cookie },
		});
		expect(second.status).toBe(200);
		const secondBody = await second.json() as {
			status: string; content: string | null; generatedAt: string | null; isCurrent: boolean;
		};
		expect(secondBody.content).toBe(firstBody.content);
		expect(secondBody.generatedAt).toBe(firstBody.generatedAt);

		const status = await SELF.fetch("https://example.com/api/reviews/weekly-summary/status?date=2026-11-13&contextHash=" + firstBody.contextHash, {
			headers: { Cookie: cookie },
		});
		expect(status.status).toBe(200);
		await expect(status.json()).resolves.toEqual({
			weekStart: "2026-11-09",
			weekEnd: "2026-11-15",
			status: "completed",
			content: firstBody.content,
			generatedAt: firstBody.generatedAt,
			isCurrent: true,
			contextHash: firstBody.contextHash,
		});
		expect(await env.luma_db.prepare("SELECT COUNT(*) AS total FROM weekly_summaries").first<{ total: number }>()).toMatchObject({ total: 1 });
	});
});
