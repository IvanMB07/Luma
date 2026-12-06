import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";

type Account = { userId: string; cookie: string };

async function registerAccount(username: string): Promise<Account> {
  const response = await SELF.fetch("https://example.com/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username,
      password: "a sufficiently long test password",
    }),
  });

  expect(response.status).toBe(200);
  const body = await response.json() as { user: { id: string } };
  const cookie = response.headers.get("Set-Cookie");
  expect(cookie).toBeTruthy();

  return { userId: body.user.id, cookie: cookie!.split(";")[0] };
}

function answer(questionId: string, value: string | number | null, extra: Record<string, unknown> = {}) {
  return {
    questionId,
    questionVersion: 1,
    questionText: `Pregunta de prueba ${questionId}`,
    questionType: typeof value === "number" ? "scale" : "text",
    section: "daily",
    value,
    ...extra,
  };
}

async function submitReview(cookie: string, date: string, answers: unknown[]): Promise<Response> {
  return SELF.fetch("https://example.com/api/reviews", {
    method: "POST",
    headers: {
      Cookie: cookie,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ date, answers }),
  });
}

describe("Daily review creation and persistence", () => {
  beforeEach(async () => {
    await env.luma_db.prepare("DELETE FROM users").run();
  });

  it("persists a completed review, its answers and the associated analysis generation", async () => {
    const account = await registerAccount("review_create");
    const firstQuestion = `rating-${crypto.randomUUID()}`;
    const secondQuestion = `note-${crypto.randomUUID()}`;

    const response = await submitReview(account.cookie, "2026-12-01", [
      answer(firstQuestion, 4, { questionType: "scale" }),
      answer(secondQuestion, "Hoy he avanzado", {
        questionType: "text",
        detail: "  Un detalle adicional.  ",
      }),
    ]);

    expect(response.status).toBe(202);
    const result = await response.json() as {
      reviewId: string;
      analysisId: string;
      status: string;
    };
    expect(result).toMatchObject({
      reviewId: expect.any(String),
      analysisId: expect.any(String),
      status: "pending",
    });

    const review = await env.luma_db.prepare(
      "SELECT user_id, review_date, status FROM daily_reviews WHERE id = ?",
    ).bind(result.reviewId).first<{
      user_id: string;
      review_date: string;
      status: string;
    }>();
    expect(review).toEqual({
      user_id: account.userId,
      review_date: "2026-12-01",
      status: "completed",
    });

    const storedAnswers = await env.luma_db.prepare(
      "SELECT questions.question_key, answers.value_json, answers.detail FROM answers INNER JOIN questions ON questions.id = answers.question_id WHERE answers.review_id = ? ORDER BY questions.question_key",
    ).bind(result.reviewId).all<{
      question_key: string;
      value_json: string;
      detail: string | null;
    }>();
    expect(storedAnswers.results).toHaveLength(2);
    expect(storedAnswers.results).toEqual(expect.arrayContaining([
      { question_key: firstQuestion, value_json: "4", detail: null },
      { question_key: secondQuestion, value_json: '"Hoy he avanzado"', detail: "Un detalle adicional." },
    ]));

    const analysis = await env.luma_db.prepare(
      "SELECT id, status FROM daily_analyses WHERE id = ? AND review_id = ?",
    ).bind(result.analysisId, result.reviewId).first<{ id: string; status: string }>();
    expect(analysis?.id).toBe(result.analysisId);

    const generation = await env.luma_db.prepare(
      "SELECT requested_by, status FROM analysis_generations WHERE analysis_id = ?",
    ).bind(result.analysisId).first<{ requested_by: string; status: string }>();
    expect(generation?.requested_by).toBe("system");

    // SELF.fetch may run waitUntil work before the test reads D1. Validate
    // consistent lifecycle states instead of assuming generation is still pending.
    const validLifecyclePairs = [
      ["pending", "pending"],
      ["generating", "running"],
      ["insufficient_data", "succeeded"],
      ["completed", "succeeded"],
      ["error", "failed"],
    ];
    expect(validLifecyclePairs).toContainEqual([analysis?.status, generation?.status]);
  });

  it("returns the existing review for a repeated submission on the same date without duplicating data", async () => {
    const account = await registerAccount("review_idempotent");
    const questionId = `daily-${crypto.randomUUID()}`;

    const first = await submitReview(account.cookie, "2026-12-01", [
      answer(questionId, "Primera respuesta"),
    ]);
    expect(first.status).toBe(202);
    const firstResult = await first.json() as { reviewId: string; analysisId: string };

    const repeated = await submitReview(account.cookie, "2026-12-01", [
      answer(questionId, "Respuesta modificada"),
    ]);
    expect(repeated.status).toBe(200);
    await expect(repeated.json()).resolves.toEqual({
      reviewId: firstResult.reviewId,
      analysisId: firstResult.analysisId,
      status: "existing",
    });

    const reviewCount = await env.luma_db.prepare(
      "SELECT COUNT(*) AS total FROM daily_reviews WHERE user_id = ? AND review_date = ?",
    ).bind(account.userId, "2026-12-01").first<{ total: number }>();
    expect(reviewCount?.total).toBe(1);

    const storedAnswer = await env.luma_db.prepare(
      "SELECT value_json FROM answers WHERE review_id = ?",
    ).bind(firstResult.reviewId).first<{ value_json: string }>();
    expect(storedAnswer?.value_json).toBe('"Primera respuesta"');
  });


  it("returns the winning review when two submissions race for the same user and date", async () => {
    const account = await registerAccount("review_concurrent");
    const firstQuestion = `first-${crypto.randomUUID()}`;
    const secondQuestion = `second-${crypto.randomUUID()}`;

    const [first, second] = await Promise.all([
      submitReview(account.cookie, "2026-12-02", [answer(firstQuestion, "Primera solicitud")]),
      submitReview(account.cookie, "2026-12-02", [answer(secondQuestion, "Segunda solicitud")]),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 202]);
    const [firstBody, secondBody] = await Promise.all([
      first.json() as Promise<{ reviewId: string; analysisId: string }>,
      second.json() as Promise<{ reviewId: string; analysisId: string }>,
    ]);
    expect(firstBody.reviewId).toBe(secondBody.reviewId);
    expect(firstBody.analysisId).toBe(secondBody.analysisId);

    const counts = await env.luma_db.prepare(
      "SELECT (SELECT COUNT(*) FROM daily_reviews WHERE user_id = ? AND review_date = ?) AS reviews, (SELECT COUNT(*) FROM answers WHERE review_id = ?) AS answers",
    ).bind(account.userId, "2026-12-02", firstBody.reviewId).first<{ reviews: number; answers: number }>();
    expect(counts).toEqual({ reviews: 1, answers: 1 });

    const orphanQuestion = await env.luma_db.prepare(
      "SELECT id FROM questions WHERE id IN (?, ?)",
    ).bind(firstQuestion, secondQuestion).all<{ id: string }>();
    expect(orphanQuestion.results).toHaveLength(1);
  });

  it("keeps reviews on the same date independent between accounts", async () => {
    const firstAccount = await registerAccount("review_owner_one");
    const secondAccount = await registerAccount("review_owner_two");

    const first = await submitReview(firstAccount.cookie, "2026-12-01", [
      answer(`first-${crypto.randomUUID()}`, "Registro uno"),
    ]);
    const second = await submitReview(secondAccount.cookie, "2026-12-01", [
      answer(`second-${crypto.randomUUID()}`, "Registro dos"),
    ]);

    expect(first.status).toBe(202);
    expect(second.status).toBe(202);

    const records = await env.luma_db.prepare(
      "SELECT user_id, review_date FROM daily_reviews WHERE review_date = ? ORDER BY user_id",
    ).bind("2026-12-01").all<{ user_id: string; review_date: string }>();
    expect(records.results).toHaveLength(2);
    expect(records.results.map((record) => record.user_id).sort()).toEqual(
      [firstAccount.userId, secondAccount.userId].sort(),
    );
  });
});
