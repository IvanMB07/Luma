import { changePassword, getSessionUser, loginUser, logoutUser, registerUser } from "./auth.service";

function json(body: unknown, status = 200, headers?: HeadersInit): Response {
	return Response.json(body, {
		status,
		headers: {
			"Cache-Control": "no-store",
			...headers,
		},
	});
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
	if (!request.headers.get("Content-Type")?.toLowerCase().includes("application/json")) return null;
	try {
		const body: unknown = await request.json();
		return body !== null && typeof body === "object" && !Array.isArray(body)
			? (body as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
}

export async function handleAuthRequest(request: Request, database: D1Database): Promise<Response> {
	const url = new URL(request.url);

	if (url.pathname === "/api/auth/register" || url.pathname === "/api/auth/login") {
		if (request.method !== "POST") {
			return json({ error: "Method not allowed" }, 405, { Allow: "POST" });
		}
		const body = await readJson(request);
		if (!body) return json({ error: "Se requiere un cuerpo JSON válido." }, 400);

		const result =
			url.pathname === "/api/auth/register"
				? await registerUser(database, body.username, body.password, url)
				: await loginUser(database, body.username, body.password, url);

		if (!result.ok) return json({ error: result.error }, result.status);
		return json({ user: result.user }, 200, result.responseHeaders);
	}

	if (url.pathname === "/api/auth/me") {
		if (request.method !== "GET") {
			return json({ error: "Method not allowed" }, 405, { Allow: "GET" });
		}
		const session = await getSessionUser(database, request, url);
		if (!session) return json({ error: "No hay una sesión activa." }, 401);
		return json({ user: session.user }, 200, session.responseHeaders);
	}

	if (url.pathname === "/api/auth/password") {
		if (request.method !== "POST") {
			return json({ error: "Method not allowed" }, 405, { Allow: "POST" });
		}
		const body = await readJson(request);
		if (!body) return json({ error: "Se requiere un cuerpo JSON válido." }, 400);
		const result = await changePassword(database, request, url, body.currentPassword, body.newPassword);
		if (!result.ok) return json({ error: result.error }, result.status);
		return json({ message: result.message }, 200, result.responseHeaders);
	}

	if (url.pathname === "/api/auth/logout") {
		if (request.method !== "POST") {
			return json({ error: "Method not allowed" }, 405, { Allow: "POST" });
		}
		const headers = await logoutUser(database, request, url);
		return json({ message: "Sesión cerrada." }, 200, headers);
	}

	return json({ error: "Not found" }, 404);
}
