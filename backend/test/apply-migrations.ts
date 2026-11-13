import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeAll } from "vitest";

beforeAll(async () => {
	const migrations = (
		env as unknown as {
			TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1];
		}
	).TEST_MIGRATIONS;

	await applyD1Migrations(env.luma_db, migrations);
});
