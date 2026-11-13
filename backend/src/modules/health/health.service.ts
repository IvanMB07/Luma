import type { D1Database } from "@cloudflare/workers-types";

/**
 * Checks that the Worker can execute a lightweight query against D1.
 * No application data is read or modified.
 */
export async function isDatabaseAvailable(database: D1Database): Promise<boolean> {
	try {
		const result = await database
			.prepare("SELECT 1 AS connected")
			.first<{ connected: number }>();

		return result?.connected === 1;
	} catch {
		return false;
	}
}
