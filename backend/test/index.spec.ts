import {
	env,
	createExecutionContext,
	waitOnExecutionContext,
	SELF,
} from "cloudflare:test";
import { describe, it, expect, vi } from "vitest";
import worker from "../src/index";

const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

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

	it("returns 404 for unknown routes", async () => {
		const request = new IncomingRequest("http://example.com/unknown");
		const response = await worker.fetch(request, env, createExecutionContext());

		expect(response.status).toBe(404);
		await expect(response.json()).resolves.toEqual({ error: "Not found" });
	});
});
