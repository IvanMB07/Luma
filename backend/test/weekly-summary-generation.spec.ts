import { createExecutionContext, env, SELF, waitOnExecutionContext } from "cloudflare:test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import {
  GOOD_WEEKLY_RECOMMENDATION,
  GOOD_WEEKLY_SUMMARY,
  seedWeeklyReviews,
  weeklyModelResponse,
  type SeedDay,
} from "./weekly-fixtures";

const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

const WEEK_DAYS: SeedDay[] = [
  {
    date: "2026-12-07",
    answers: { energy: 4, rest: 5, "main-emotion": "cansado", tomorrow: "Descansar un poco" },
  },
  {
    date: "2026-12-08",
    answers: { energy: 5, rest: 5, "main-emotion": "tranquilo", memory: "Cena con mi hermana" },
  },
  {
    date: "2026-12-09",
    answers: { energy: 3, rest: 5, "main-emotion": "cansado", "additional-notes": "Tengo un mensaje pendiente" },
  },
];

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

async function fetchWeeklySummary(
  cookie: string,
  date: string,
  aiRun?: ReturnType<typeof vi.fn>,
): Promise<Response> {
  const testEnv = aiRun ? ({ ...env, AI: { run: aiRun } } as unknown as Env) : env;
  const context = createExecutionContext();
  const response = await worker.fetch(
    new IncomingRequest(`http://example.com/api/reviews/weekly-summary?date=${date}`, {
      headers: { Cookie: cookie },
    }),
    testEnv,
    context,
  );
  await waitOnExecutionContext(context);
  return response;
}

async function readWeeklySummary(cookie: string, date: string) {
  const response = await SELF.fetch(
    `https://example.com/api/reviews/weekly-summary?date=${date}`,
    { headers: { Cookie: cookie } },
  );
  expect(response.status).toBe(200);
  return response.json() as Promise<{
    status: string;
    content: string | null;
    recommendation: string | null;
    daysRecorded: number;
    minDays: number;
    isCurrent: boolean;
    contextHash: string | null;
  }>;
}

describe("Weekly summary generation (F8)", () => {
  beforeEach(async () => {
    await env.luma_db.prepare("DELETE FROM users").run();
  });

  it.each([0, 1, 2])("returns honest insufficient_data without calling AI with %i recorded days", async (days) => {
    const { cookie, userId } = await register(`weekly_threshold_${days}`);
    await seedWeeklyReviews(env.luma_db, userId, WEEK_DAYS.slice(0, days));
    const aiRun = vi.fn();

    const response = await fetchWeeklySummary(cookie, "2026-12-09", aiRun);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      status: "insufficient_data",
      content: null,
      recommendation: null,
      daysRecorded: days,
      minDays: 3,
    });
    expect(aiRun).not.toHaveBeenCalled();
    const row = await env.luma_db.prepare("SELECT COUNT(*) AS total FROM weekly_summaries")
      .first<{ total: number }>();
    expect(row?.total).toBe(0);
  });

  it("retries weak or filler output and keeps the best candidate with cited evidence", async () => {
    const { cookie, userId } = await register("weekly_retry");
    await seedWeeklyReviews(env.luma_db, userId, WEEK_DAYS);
    const aiRun = vi.fn()
      .mockResolvedValueOnce(weeklyModelResponse(
        "El lunes y el miércoles llegaste con la energía baja y lo contaste sin dramatizarlo. El martes quedó la cena con tu hermana. La semana se sostiene con equilibrio y sin sobresaltos.",
      ))
      .mockResolvedValueOnce(weeklyModelResponse(GOOD_WEEKLY_SUMMARY));

    const initial = await fetchWeeklySummary(cookie, "2026-12-09", aiRun);
    expect(initial.status).toBe(200);
    const stored = await readWeeklySummary(cookie, "2026-12-09");

    expect(aiRun).toHaveBeenCalledTimes(2);
    expect(stored).toMatchObject({
      status: "completed",
      content: GOOD_WEEKLY_SUMMARY,
      recommendation: null,
      daysRecorded: 3,
      isCurrent: true,
    });

    const firstRequest = aiRun.mock.calls[0][1] as { messages: Array<{ role: string; content: string }> };
    const systemPrompt = firstRequest.messages.find((message) => message.role === "system")?.content ?? "";
    expect(systemPrompt).toContain("Cada patrón que menciones debe citar su evidencia");
    const firstUser = firstRequest.messages.find((message) => message.role === "user")?.content ?? "";
    expect(firstUser).toContain('"recommendationAllowed":false');
    const retryRequest = aiRun.mock.calls[1][1] as { messages: Array<{ role: string; content: string }> };
    expect(retryRequest.messages.find((message) => message.role === "user")?.content)
      .toContain("expresión prohibida");
  });

  it("stores the safe fallback when the model never returns a valid summary", async () => {
    const { cookie, userId } = await register("weekly_fallback");
    await seedWeeklyReviews(env.luma_db, userId, WEEK_DAYS);
    const aiRun = vi.fn().mockResolvedValue({ response: "no es json" });

    await fetchWeeklySummary(cookie, "2026-12-09", aiRun);
    const stored = await readWeeklySummary(cookie, "2026-12-09");

    expect(aiRun).toHaveBeenCalledTimes(3);
    expect(stored).toMatchObject({
      status: "completed",
      content: "Esta semana no he podido preparar una mirada fiable. Prefiero no inventar patrones.",
      recommendation: null,
    });
  });

  it("offers a recommendation only from Thursday onward and regenerates when the window opens", async () => {
    const { cookie, userId } = await register("weekly_window");
    await seedWeeklyReviews(env.luma_db, userId, WEEK_DAYS);
    const aiRun = vi.fn().mockResolvedValue(
      weeklyModelResponse(GOOD_WEEKLY_SUMMARY, GOOD_WEEKLY_RECOMMENDATION),
    );

    await fetchWeeklySummary(cookie, "2026-12-09", aiRun);
    const wednesday = await readWeeklySummary(cookie, "2026-12-09");
    expect(wednesday).toMatchObject({
      status: "completed",
      content: GOOD_WEEKLY_SUMMARY,
      recommendation: null,
    });
    const wednesdayUser = (aiRun.mock.calls[0][1] as { messages: Array<{ content: string }> })
      .messages[1].content;
    expect(wednesdayUser).toContain('"recommendationAllowed":false');

    await fetchWeeklySummary(cookie, "2026-12-10", aiRun);
    const thursday = await readWeeklySummary(cookie, "2026-12-10");
    expect(aiRun).toHaveBeenCalledTimes(2);
    expect(thursday).toMatchObject({
      status: "completed",
      content: GOOD_WEEKLY_SUMMARY,
      recommendation: GOOD_WEEKLY_RECOMMENDATION,
    });
    const thursdayUser = (aiRun.mock.calls[1][1] as { messages: Array<{ content: string }> })
      .messages[1].content;
    expect(thursdayUser).toContain('"recommendationAllowed":true');
  });

  it("dismisses the recommendation for the week and does not show it again after regenerating", async () => {
    const { cookie, userId } = await register("weekly_dismiss");
    await seedWeeklyReviews(env.luma_db, userId, WEEK_DAYS);
    const aiRun = vi.fn().mockResolvedValue(
      weeklyModelResponse(GOOD_WEEKLY_SUMMARY, GOOD_WEEKLY_RECOMMENDATION),
    );

    await fetchWeeklySummary(cookie, "2026-12-11", aiRun);
    const beforeDismiss = await readWeeklySummary(cookie, "2026-12-11");
    expect(beforeDismiss.recommendation).toBe(GOOD_WEEKLY_RECOMMENDATION);
    expect(aiRun).toHaveBeenCalledOnce();

    const dismiss = await SELF.fetch(
      "https://example.com/api/reviews/weekly-summary/dismiss?date=2026-12-11",
      { method: "POST", headers: { Cookie: cookie } },
    );
    expect(dismiss.status).toBe(200);
    await expect(dismiss.json()).resolves.toEqual({ dismissed: true });

    const afterDismiss = await readWeeklySummary(cookie, "2026-12-11");
    expect(afterDismiss.content).toBe(GOOD_WEEKLY_SUMMARY);
    expect(afterDismiss.recommendation).toBeNull();
    expect(aiRun).toHaveBeenCalledOnce();

    await seedWeeklyReviews(env.luma_db, userId, [{
      date: "2026-12-10",
      answers: { energy: 6, rest: 5, "main-emotion": "tranquilo", memory: "Paseo al salir del trabajo" },
    }]);
    aiRun.mockResolvedValueOnce(weeklyModelResponse(
      "El lunes y el miércoles llegaste con la energía baja, y el jueves el paseo al salir del trabajo cambió el tono. El martes y el jueves quedaron como los momentos que quisiste guardar. La semana se sostiene en ese contraste, sin forzar una lectura más allá de lo registrado.",
      GOOD_WEEKLY_RECOMMENDATION,
    ));
    await fetchWeeklySummary(cookie, "2026-12-11", aiRun);
    const regenerated = await readWeeklySummary(cookie, "2026-12-11");
    expect(regenerated.content).toContain("el jueves el paseo");
    expect(regenerated.recommendation).toBeNull();
    expect(aiRun).toHaveBeenCalledTimes(2);
    const secondUser = (aiRun.mock.calls[1][1] as { messages: Array<{ content: string }> })
      .messages[1].content;
    expect(secondUser).toContain('"recommendationAllowed":false');
    const row = await env.luma_db.prepare("SELECT content FROM weekly_summaries WHERE user_id = ?")
      .bind(userId).first<{ content: string }>();
    expect(JSON.parse(row!.content)).toMatchObject({
      recommendation: null,
      recommendationDismissed: true,
    });
  });

  it("keeps legacy plain-text summaries readable and regenerates them with the new prompt", async () => {
    const { cookie, userId } = await register("weekly_legacy");
    await seedWeeklyReviews(env.luma_db, userId, WEEK_DAYS);
    const legacyHash = "a".repeat(64);
    const now = new Date().toISOString();
    await env.luma_db.prepare(
      "INSERT INTO weekly_summaries (id, user_id, week_start, week_end, context_hash, prompt_version, status, content, generated_at, requested_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?)",
    ).bind(
      crypto.randomUUID(), userId, "2026-12-07", "2026-12-13", legacyHash,
      "weekly-home-summary-v3", "Texto legado del resumen semanal.", now, now, now,
    ).run();

    const status = await SELF.fetch(
      `https://example.com/api/reviews/weekly-summary/status?date=2026-12-09&contextHash=${legacyHash}`,
      { headers: { Cookie: cookie } },
    );
    expect(status.status).toBe(200);
    await expect(status.json()).resolves.toMatchObject({
      status: "completed",
      content: "Texto legado del resumen semanal.",
      recommendation: null,
      daysRecorded: 3,
      isCurrent: true,
    });

    const aiRun = vi.fn().mockResolvedValue(weeklyModelResponse(GOOD_WEEKLY_SUMMARY));
    await fetchWeeklySummary(cookie, "2026-12-09", aiRun);
    const regenerated = await readWeeklySummary(cookie, "2026-12-09");
    expect(aiRun).toHaveBeenCalledOnce();
    expect(regenerated).toMatchObject({
      status: "completed",
      content: GOOD_WEEKLY_SUMMARY,
      recommendation: null,
      isCurrent: true,
    });
    const row = await env.luma_db.prepare(
      "SELECT prompt_version, content FROM weekly_summaries WHERE user_id = ?",
    ).bind(userId).first<{ prompt_version: string; content: string }>();
    expect(row?.prompt_version).toBe("weekly-home-summary-v4");
    expect(JSON.parse(row!.content)).toMatchObject({ summary: GOOD_WEEKLY_SUMMARY, recommendation: null });
  });
});
