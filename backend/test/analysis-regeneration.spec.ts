import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import worker from "../src/index";
import { generateDailyAnalysis, recoverStaleAnalysisGeneration } from "../src/modules/analysis/analysis.service";

async function resetUsers(): Promise<void> {
  await env.luma_db.prepare("DELETE FROM users").run();
}

async function register(username: string): Promise<{ cookie: string; userId: string }> {
  const response = await SELF.fetch("https://example.com/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password: "correct horse battery staple" }),
  });
  expect(response.status).toBe(200);
  const cookie = response.headers.get("Set-Cookie")!.split(";")[0];
  const body = await response.json() as { user: { id: string } };
  return { cookie, userId: body.user.id };
}

async function seedCompletedAnalysis(userId: string): Promise<string> {
  const reviewId = crypto.randomUUID();
  const analysisId = crypto.randomUUID();
  const now = new Date().toISOString();

  const questionIds = [crypto.randomUUID(), crypto.randomUUID()];
  const questionVersionIds = questionIds.map((id) => id + ":v1");

  await env.luma_db.batch([
    env.luma_db.prepare(
      "INSERT INTO daily_reviews (id, user_id, review_date, status, started_at, completed_at, created_at, updated_at) VALUES (?, ?, ?, 'completed', ?, ?, ?, ?)",
    ).bind(reviewId, userId, "2026-11-16", now, now, now, now),
    env.luma_db.prepare(
      "INSERT INTO daily_analyses (id, user_id, review_id, status, created_at, updated_at) VALUES (?, ?, ?, 'completed', ?, ?)",
    ).bind(analysisId, userId, reviewId, now, now),
    ...questionIds.map((questionId, index) =>
      env.luma_db.prepare(
        "INSERT INTO questions (id, user_id, question_key, question_type, section, is_base, is_active, position, created_at, updated_at) VALUES (?, NULL, ?, 'text', 'daily', 1, 1, ?, ?, ?)",
      ).bind(questionId, "test-question-" + questionId, index, now, now),
    ),
    ...questionIds.map((questionId, index) =>
      env.luma_db.prepare(
        "INSERT INTO question_versions (id, question_id, version, wording, config_json, created_at) VALUES (?, ?, 1, ?, NULL, ?)",
      ).bind(questionVersionIds[index], questionId, index === 0 ? "Estado emocional" : "Aprendizaje", now),
    ),
    ...questionIds.map((questionId, index) =>
      env.luma_db.prepare(
        "INSERT INTO answers (id, review_id, question_id, question_version_id, value_json, detail, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)",
      ).bind(crypto.randomUUID(), reviewId, questionId, questionVersionIds[index], JSON.stringify(index === 0 ? "tranquilo" : "Terminé una práctica"), now, now),
    ),
    env.luma_db.prepare(
      "INSERT INTO analysis_versions (id, analysis_id, version, content, provider, model, prompt_version, context_review_ids_json, context_hash, generated_at) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(
      crypto.randomUUID(),
      analysisId,
      JSON.stringify({
        headline: "Versión original",
        overview: "Contenido anterior",
        best_moment: "",
        reflection: "",
        improvement: "",
        intention: "",
      }),
      "cloudflare-workers-ai",
      "test-model",
      "daily-reflection-v2",
      JSON.stringify([reviewId]),
      "original-context-hash",
      now,
    ),
  ]);

  return analysisId;
}

async function requestRegeneration(cookie: string, analysisId: string, method = "POST") {
  const scheduled: Promise<unknown>[] = [];
  const context = {
    waitUntil(promise: Promise<unknown>) {
      scheduled.push(promise);
    },
  } as unknown as ExecutionContext;

  let signalAiStarted!: () => void;
  const aiStarted = new Promise<void>((resolve) => {
    signalAiStarted = resolve;
  });
  let releaseAi!: () => void;
  const aiGate = new Promise<void>((resolve) => {
    releaseAi = resolve;
  });

  const testEnv = {
    ...env,
    AI: {
      run: async () => {
        signalAiStarted();
        await aiGate;
        return {
          response: JSON.stringify({
            headline: "Práctica terminada",
            notice: "Hoy has terminado una práctica y te has sentido tranquilo.",
            tomorrow: "",
          }),
        };
      },
    },
  } as unknown as Env;

  const response = await worker.fetch(
    new Request(`https://example.com/api/analyses/${analysisId}/regenerate`, {
      method,
      headers: { Cookie: cookie },
    }),
    testEnv,
    context,
  );

  return { response, scheduled, aiStarted, releaseAi };
}

describe("POST /api/analyses/:id/regenerate", () => {
  beforeEach(async () => {
    await resetUsers();
  });

  it("only queues one regeneration for the owner and preserves the previous version", async () => {
    const owner = await register("analysis-owner");
    const other = await register("analysis-other");
    const analysisId = await seedCompletedAnalysis(owner.userId);

    const forbidden = await requestRegeneration(other.cookie, analysisId);
    expect(forbidden.response.status).toBe(404);

    const first = await requestRegeneration(owner.cookie, analysisId);
    expect(first.response.status).toBe(202);
    await expect(first.response.json()).resolves.toEqual({
      analysisId,
      status: "pending",
    });
    expect(first.scheduled).toHaveLength(1);
    await first.aiStarted;

    const duplicate = await requestRegeneration(owner.cookie, analysisId);
    expect(duplicate.response.status).toBe(409);

    const generations = await env.luma_db
      .prepare("SELECT requested_by, status FROM analysis_generations WHERE analysis_id = ?")
      .bind(analysisId)
      .all<{ requested_by: string; status: string }>();
    expect(generations.results).toHaveLength(1);
    expect(generations.results[0].requested_by).toBe("user");
    expect(generations.results[0].status).toBe("running");

    const originalVersions = await env.luma_db
      .prepare("SELECT version, prompt_version FROM analysis_versions WHERE analysis_id = ? ORDER BY version")
      .bind(analysisId)
      .all<{ version: number; prompt_version: string }>();
    expect(originalVersions.results).toEqual([{ version: 1, prompt_version: "daily-reflection-v2" }]);

    first.releaseAi();
    await first.scheduled[0];

    const versions = await env.luma_db
      .prepare("SELECT version, prompt_version FROM analysis_versions WHERE analysis_id = ? ORDER BY version")
      .bind(analysisId)
      .all<{ version: number; prompt_version: string }>();
    expect(versions.results).toEqual([
      { version: 1, prompt_version: "daily-reflection-v2" },
      { version: 2, prompt_version: "daily-reflection-v8-mirada" },
    ]);
  });


  it("recovers a generation left running for more than ten minutes", async () => {
    const owner = await register("analysis-stale-recovery");
    const analysisId = await seedCompletedAnalysis(owner.userId);
    const staleStartedAt = new Date(Date.now() - 11 * 60 * 1000).toISOString();

    await env.luma_db.batch([
      env.luma_db.prepare("UPDATE daily_analyses SET status = 'generating' WHERE id = ?").bind(analysisId),
      env.luma_db.prepare(
        "INSERT INTO analysis_generations (id, analysis_id, requested_by, status, started_at, created_at) VALUES (?, ?, 'user', 'running', ?, ?)",
      ).bind(crypto.randomUUID(), analysisId, staleStartedAt, staleStartedAt),
    ]);

    const recovery = await requestRegeneration(owner.cookie, analysisId);
    expect(recovery.response.status).toBe(202);
    await expect(recovery.response.json()).resolves.toEqual({ analysisId, status: "pending" });
    await recovery.aiStarted;

    const active = await env.luma_db.prepare(
      "SELECT status, started_at FROM analysis_generations WHERE analysis_id = ?",
    ).bind(analysisId).first<{ status: string; started_at: string }>();
    expect(active?.status).toBe("running");
    expect(active?.started_at).not.toBe(staleStartedAt);

    recovery.releaseAi();
    await recovery.scheduled[0];

    const completed = await env.luma_db.prepare(
      "SELECT status FROM daily_analyses WHERE id = ?",
    ).bind(analysisId).first<{ status: string }>();
    expect(completed?.status).toBe("completed");
  });



  it("recovers a stale generation automatically when the analysis is polled", async () => {
    const owner = await register("analysis-poll-recovery");
    const analysisId = await seedCompletedAnalysis(owner.userId);
    const staleStartedAt = new Date(Date.now() - 11 * 60 * 1000).toISOString();

    await env.luma_db.batch([
      env.luma_db.prepare("UPDATE daily_analyses SET status = 'generating' WHERE id = ?").bind(analysisId),
      env.luma_db.prepare(
        "INSERT INTO analysis_generations (id, analysis_id, requested_by, status, started_at, created_at) VALUES (?, ?, 'system', 'running', ?, ?)",
      ).bind(crypto.randomUUID(), analysisId, staleStartedAt, staleStartedAt),
    ]);

    const scheduled: Promise<unknown>[] = [];
    const context = {
      waitUntil(promise: Promise<unknown>) {
        scheduled.push(promise);
      },
    } as unknown as ExecutionContext;
    const testEnv = {
      ...env,
      AI: {
        run: async () => ({
          response: JSON.stringify({
            headline: "Práctica terminada",
            notice: "Has terminado una práctica y te has sentido tranquilo.",
            tomorrow: "",
          }),
        }),
      },
    } as unknown as Env;

    const response = await worker.fetch(
      new Request(`https://example.com/api/analyses/${analysisId}`, {
        method: "GET",
        headers: { Cookie: owner.cookie },
      }),
      testEnv,
      context,
    );

    expect(response.status).toBe(200);
    expect(scheduled).toHaveLength(1);
    await scheduled[0];

    const analysis = await env.luma_db.prepare(
      "SELECT status FROM daily_analyses WHERE id = ?",
    ).bind(analysisId).first<{ status: string }>();
    expect(analysis?.status).toBe("completed");
    const generation = await env.luma_db.prepare(
      "SELECT status FROM analysis_generations WHERE analysis_id = ?",
    ).bind(analysisId).first<{ status: string }>();
    expect(generation?.status).toBe("succeeded");
  });

  it("atomically allows only one worker to claim a pending generation", async () => {
    const owner = await register("analysis-atomic-claim");
    const analysisId = await seedCompletedAnalysis(owner.userId);
    await env.luma_db.prepare(
      "INSERT INTO analysis_generations (id, analysis_id, requested_by, status, created_at) VALUES (?, ?, 'user', 'pending', ?)",
    ).bind(crypto.randomUUID(), analysisId, new Date().toISOString()).run();

    let aiCalls = 0;
    const ai = {
      run: async () => {
        aiCalls += 1;
        return {
          response: JSON.stringify({
            headline: "Práctica terminada",
            notice: "Has terminado una práctica y te has sentido tranquilo.",
            tomorrow: "",
          }),
        };
      },
    };

    await Promise.all([
      generateDailyAnalysis(env.luma_db, ai, owner.userId, analysisId),
      generateDailyAnalysis(env.luma_db, ai, owner.userId, analysisId),
    ]);

    expect(aiCalls).toBe(1);
    const generation = await env.luma_db.prepare(
      "SELECT status FROM analysis_generations WHERE analysis_id = ?",
    ).bind(analysisId).first<{ status: string }>();
    expect(generation?.status).toBe("succeeded");
    const versions = await env.luma_db.prepare(
      "SELECT COUNT(*) AS total FROM analysis_versions WHERE analysis_id = ?",
    ).bind(analysisId).first<{ total: number }>();
    expect(versions?.total).toBe(2);
  });


  it("ignores a late result from a worker whose generation lease was reclaimed", async () => {
    const owner = await register("analysis-fenced-worker");
    const analysisId = await seedCompletedAnalysis(owner.userId);
    await env.luma_db.prepare(
      "INSERT INTO analysis_generations (id, analysis_id, requested_by, status, created_at) VALUES (?, ?, 'user', 'pending', ?)",
    ).bind(crypto.randomUUID(), analysisId, new Date().toISOString()).run();

    let releaseFirst!: () => void;
    let signalFirstStarted!: () => void;
    const firstStarted = new Promise<void>((resolve) => { signalFirstStarted = resolve; });
    const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve; });
    const firstWorker = generateDailyAnalysis(env.luma_db, {
      run: async () => {
        signalFirstStarted();
        await firstGate;
        return {
          response: JSON.stringify({
            headline: "Resultado antiguo",
            notice: "Este resultado pertenece al intento anterior y no debe persistirse.",
            tomorrow: "",
          }),
        };
      },
    }, owner.userId, analysisId);
    await firstStarted;

    const staleStartedAt = new Date(Date.now() - 11 * 60 * 1000).toISOString();
    await env.luma_db.prepare(
      "UPDATE analysis_generations SET started_at = ? WHERE analysis_id = ? AND status = 'running'",
    ).bind(staleStartedAt, analysisId).run();
    expect(await recoverStaleAnalysisGeneration(env.luma_db, owner.userId, analysisId)).toBe(true);

    await generateDailyAnalysis(env.luma_db, {
      run: async () => ({
        response: JSON.stringify({
          headline: "Resultado recuperado",
          notice: "Este es el resultado del intento recuperado y sí debe persistirse.",
          tomorrow: "",
        }),
      }),
    }, owner.userId, analysisId);

    releaseFirst();
    await firstWorker;

    const versions = await env.luma_db.prepare(
      "SELECT version, content FROM analysis_versions WHERE analysis_id = ? ORDER BY version",
    ).bind(analysisId).all<{ version: number; content: string }>();
    expect(versions.results).toHaveLength(2);
    expect(JSON.parse(versions.results[1].content).headline).toBe("Resultado recuperado");
    const generation = await env.luma_db.prepare(
      "SELECT status FROM analysis_generations WHERE analysis_id = ?",
    ).bind(analysisId).first<{ status: string }>();
    expect(generation?.status).toBe("succeeded");
  });

  it("serves legacy five-section content unchanged", async () => {
    const owner = await register("analysis-legacy");
    const analysisId = await seedCompletedAnalysis(owner.userId);

    const response = await SELF.fetch(`https://example.com/api/analyses/${analysisId}`, {
      headers: { Cookie: owner.cookie },
    });

    expect(response.status).toBe(200);
    const body = await response.json() as { status: string; content: Record<string, unknown> };
    expect(body.status).toBe("completed");
    expect(body.content).toEqual({
      headline: "Versión original",
      overview: "Contenido anterior",
      best_moment: "",
      reflection: "",
      improvement: "",
      intention: "",
    });
  });

  it("requires an authenticated session and accepts only POST", async () => {
    const unauthenticated = await requestRegeneration("", crypto.randomUUID());
    expect(unauthenticated.response.status).toBe(401);

    const owner = await register("analysis-method");
    const analysisId = await seedCompletedAnalysis(owner.userId);
    const wrongMethod = await requestRegeneration(owner.cookie, analysisId, "GET");
    expect(wrongMethod.response.status).toBe(405);
    expect(wrongMethod.response.headers.get("Allow")).toBe("POST");
  });
});
