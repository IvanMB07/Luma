import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";

const validAnswer = {
  questionId: "main-emotion",
  questionVersion: 1,
  questionText: "¿Cómo te has sentido hoy?",
  questionType: "choice",
  section: "daily",
  value: "tranquilo",
};

async function registerAccount(): Promise<string> {
  const response = await SELF.fetch("https://example.com/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "analysis_api",
      password: "a sufficiently long test password",
    }),
  });
  expect(response.status).toBe(200);
  return response.headers.get("Set-Cookie")!.split(";")[0];
}

async function postReview(cookie: string, body: unknown): Promise<Response> {
  return SELF.fetch("https://example.com/api/reviews", {
    method: "POST",
    headers: { Cookie: cookie, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function countReviews(): Promise<number> {
  const row = await env.luma_db.prepare(
    "SELECT COUNT(*) AS total FROM daily_reviews",
  ).first<{ total: number }>();
  return row?.total ?? 0;
}

describe("Daily review API validation", () => {
  beforeEach(async () => {
    await env.luma_db.prepare("DELETE FROM users").run();
  });

  it("requires an authenticated session for analysis and review endpoints", async () => {
    const paths = [
      "/api/reviews/history",
      "/api/reviews/summary?date=2026-01-15",
      "/api/reviews/today?date=2026-01-15",
      "/api/reviews/weekly-summary?date=2026-01-15",
      "/api/reviews/weekly-summary/status?date=2026-01-15",
      `/api/analyses/${crypto.randomUUID()}`,
      `/api/analyses/${crypto.randomUUID()}/regenerate`,
    ];

    for (const path of paths) {
      const response = await SELF.fetch(`https://example.com${path}`);
      expect(response.status, path).toBe(401);
      await expect(response.json()).resolves.toEqual({
        error: "No hay una sesión activa.",
      });
    }
  });

  it("rejects a request without a JSON content type", async () => {
    const cookie = await registerAccount();
    const response = await SELF.fetch("https://example.com/api/reviews", {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "text/plain" },
      body: "not-json",
    });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: expect.any(String),
    });
    expect(await countReviews()).toBe(0);
  });

  it.each(["2026-02-29", "2026-04-31", "not-a-date"])(
    "rejects an invalid review date (%s)",
    async (date) => {
      const cookie = await registerAccount();
      const response = await postReview(cookie, {
        date,
        answers: [validAnswer],
      });

      expect(response.status).toBe(400);
      expect(await countReviews()).toBe(0);
    },
  );

  it("rejects an empty answer collection", async () => {
    const cookie = await registerAccount();
    const response = await postReview(cookie, {
      date: "2026-01-15",
      answers: [],
    });

    expect(response.status).toBe(400);
    expect(await countReviews()).toBe(0);
  });

  it("rejects answers with unsupported question types or malformed values", async () => {
    const cookie = await registerAccount();
    const invalidAnswers = [
      { ...validAnswer, questionType: "unknown" },
      { ...validAnswer, questionId: "Invalid ID" },
      { ...validAnswer, value: true },
      { ...validAnswer, questionVersion: 0 },
      { ...validAnswer, detail: "x".repeat(1001) },
    ];

    for (const answer of invalidAnswers) {
      const response = await postReview(cookie, {
        date: "2026-01-15",
        answers: [answer],
      });
      expect(response.status).toBe(400);
    }
    expect(await countReviews()).toBe(0);
  });

  it("rejects duplicated question identifiers in one review", async () => {
    const cookie = await registerAccount();
    const response = await postReview(cookie, {
      date: "2026-01-15",
      answers: [
        validAnswer,
        { ...validAnswer, value: "contento" },
      ],
    });

    expect(response.status).toBe(400);
    expect(await countReviews()).toBe(0);
  });

  it("rejects more than thirty answers", async () => {
    const cookie = await registerAccount();
    const answers = Array.from({ length: 31 }, (_, index) => ({
      ...validAnswer,
      questionId: `question-${index}`,
    }));
    const response = await postReview(cookie, {
      date: "2026-01-15",
      answers,
    });

    expect(response.status).toBe(400);
    expect(await countReviews()).toBe(0);
  });

  it("rejects methods other than POST for review creation", async () => {
    const cookie = await registerAccount();
    const response = await SELF.fetch("https://example.com/api/reviews", {
      method: "GET",
      headers: { Cookie: cookie },
    });

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
    expect(await countReviews()).toBe(0);
  });
});
