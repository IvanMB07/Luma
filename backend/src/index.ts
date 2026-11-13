import { getHealthResponse } from "./modules/health/health.controller";

function jsonError(message: string, status: number, headers?: HeadersInit): Response {
	return Response.json(
		{ error: message },
		{
			status,
			headers: {
				"Cache-Control": "no-store",
				...headers,
			},
		},
	);
}

export default {
	async fetch(request, env): Promise<Response> {
		const url = new URL(request.url);

		if (url.pathname === "/api/health") {
			if (request.method !== "GET") {
				return jsonError("Method not allowed", 405, { Allow: "GET" });
			}

			return getHealthResponse(env.luma_db);
		}

		return jsonError("Not found", 404);
	},
} satisfies ExportedHandler<Env>;
