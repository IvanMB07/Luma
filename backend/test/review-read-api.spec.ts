import { env, SELF } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";

async function registerAccount(): Promise<string> {
  const response = await SELF.fetch("https://example.com/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "review_reads",
      password: "a sufficiently long test password",
    }),
  });
  expect(response.status).toBe(200);
  return response.headers.get("Set-Cookie")!.split(";")[0];
}

describe("Daily review read APIs", () => {
  beforeEach(async () => {
    await env.luma_db.prepare("DELETE FROM users").run();
  });

  it("exposes the saved review consistently through today, weekly summary and history", async () => {
    const cookie = await registerAccount();
    const submission = await SELF.fetch("https://example.com/api/reviews", {
      method: "POST",
      headers: {
        Cookie: cookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        date: "2026-12-01",
        answers: [
          {
            questionId: "day-rating",
            questionVersion: 1,
            questionText: "¿Cómo valorarías el día?",
            questionType: "scale",
            section: "daily",
            value: 4,
          },
          {
            questionId: "main-emotion",
            questionVersion: 1,
            questionText: "¿Cómo te has sentido?",
            questionType: "choice",
            section: "daily",
            value: "tranquilo, cansado",
          },
          {
            questionId: "memory",
            questionVersion: 1,
            questionText: "¿Qué momento te gustaría recordar?",
            questionType: "text",
            section: "reflection",
            value: "Una tarde en el parque",
          },
        ],
      }),
    });

    expect(submission.status).toBe(202);
    const created = await submission.json() as { reviewId: string; analysisId: string };

    const today = await SELF.fetch(
      "https://example.com/api/reviews/today?date=2026-12-01",
      { headers: { Cookie: cookie } },
    );
    expect(today.status).toBe(200);
    await expect(today.json()).resolves.toEqual({
      reviewId: created.reviewId,
      analysisId: created.analysisId,
    });

    const summary = await SELF.fetch(
      "https://example.com/api/reviews/summary?date=2026-12-03",
      { headers: { Cookie: cookie } },
    );
    expect(summary.status).toBe(200);
    await expect(summary.json()).resolves.toMatchObject({
      from: "2026-11-30",
      to: "2026-12-06",
      reviews: [
        {
          date: "2026-12-01",
          dayRating: 4,
          emotion: "tranquilo, cansado",
          memory: "Una tarde en el parque",
          energy: null,
          rest: null,
        },
      ],
    });

    const history = await SELF.fetch("https://example.com/api/reviews/history", {
      headers: { Cookie: cookie },
    });
    expect(history.status).toBe(200);
    const historyEntries = await history.json() as Array<Record<string, unknown>>;
    expect(historyEntries).toHaveLength(1);
    expect(historyEntries[0]).toMatchObject({
      reviewDate: "2026-12-01",
      analysisId: created.analysisId,
      status: expect.any(String),
    });
    expect(historyEntries[0]).toHaveProperty("content");
    expect(historyEntries[0]).toHaveProperty("headline");

    const calendar = await SELF.fetch(
      "https://example.com/api/reviews/history/calendar?month=2026-12",
      { headers: { Cookie: cookie } },
    );
    expect(calendar.status).toBe(200);
    const calendarEntries = await calendar.json() as Array<Record<string, unknown>>;
    expect(calendarEntries).toMatchObject([
      {
        reviewDate: "2026-12-01",
        analysisId: created.analysisId,
        status: expect.any(String),
      },
    ]);
    expect(calendarEntries[0]).toHaveProperty("headline");

    const emptyMonth = await SELF.fetch(
      "https://example.com/api/reviews/history/calendar?month=2026-11",
      { headers: { Cookie: cookie } },
    );
    expect(emptyMonth.status).toBe(200);
    await expect(emptyMonth.json()).resolves.toEqual([]);
  });

  it("validates the requested calendar month and requires authentication", async () => {
    const cookie = await registerAccount();

    const invalidMonth = await SELF.fetch(
      "https://example.com/api/reviews/history/calendar?month=2026-13",
      { headers: { Cookie: cookie } },
    );
    expect(invalidMonth.status).toBe(400);

    const wrongMethod = await SELF.fetch(
      "https://example.com/api/reviews/history/calendar?month=2026-12",
      { method: "POST", headers: { Cookie: cookie } },
    );
    expect(wrongMethod.status).toBe(405);
    expect(wrongMethod.headers.get("Allow")).toBe("GET");

    const unauthenticated = await SELF.fetch(
      "https://example.com/api/reviews/history/calendar?month=2026-12",
    );
    expect(unauthenticated.status).toBe(401);
  });

  it("returns null for a date without a saved review and an empty summary for a week without entries", async () => {
    const cookie = await registerAccount();

    const today = await SELF.fetch(
      "https://example.com/api/reviews/today?date=2026-12-10",
      { headers: { Cookie: cookie } },
    );
    expect(today.status).toBe(200);
    await expect(today.json()).resolves.toBeNull();

    const summary = await SELF.fetch(
      "https://example.com/api/reviews/summary?date=2026-12-10",
      { headers: { Cookie: cookie } },
    );
    expect(summary.status).toBe(200);
    await expect(summary.json()).resolves.toEqual({
      from: "2026-12-07",
      to: "2026-12-13",
      reviews: [],
    });
  });

  it("returns a bounded day range for trend summaries and rejects invalid ranges", async () => {
    const cookie = await registerAccount();

    const summary = await SELF.fetch(
      "https://example.com/api/reviews/summary?date=2026-12-06&days=56",
      { headers: { Cookie: cookie } },
    );
    expect(summary.status).toBe(200);
    await expect(summary.json()).resolves.toEqual({
      from: "2026-10-12",
      to: "2026-12-06",
      reviews: [],
    });

    for (const days of ["0", "3651", "abc"]) {
      const invalid = await SELF.fetch(
        `https://example.com/api/reviews/summary?date=2026-12-06&days=${days}`,
        { headers: { Cookie: cookie } },
      );
      expect(invalid.status, days).toBe(400);
    }
  });
});
