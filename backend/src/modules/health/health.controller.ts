import { isDatabaseAvailable } from "./health.service";

export async function getHealthResponse(database: D1Database): Promise<Response> {
	const databaseAvailable = await isDatabaseAvailable(database);

	return Response.json(
		{
			status: databaseAvailable ? "ok" : "degraded",
			services: {
				worker: "ok",
				database: databaseAvailable ? "ok" : "unavailable",
			},
			timestamp: new Date().toISOString(),
		},
		{
			status: databaseAvailable ? 200 : 503,
			headers: {
				"Cache-Control": "no-store",
			},
		},
	);
}
