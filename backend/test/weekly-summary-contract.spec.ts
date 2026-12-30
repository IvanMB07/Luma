import { describe, expect, it } from "vitest";
import {
  isWeeklyRecommendationWindow,
  parseWeeklySummaryResponse,
  scoreWeeklySummaryCandidate,
  WEEKLY_SUMMARY_FALLBACK,
  WEEKLY_SUMMARY_LIMITS,
  WEEKLY_SUMMARY_MIN_DAYS,
  WEEKLY_SUMMARY_MIN_SCORE,
  WEEKLY_SUMMARY_PROMPT_VERSION,
} from "../src/modules/analysis/analysis.service";
import { GOOD_WEEKLY_RECOMMENDATION, GOOD_WEEKLY_SUMMARY } from "./weekly-fixtures";

describe("Weekly summary contract", () => {
  it("bumps the prompt version and requires at least three days", () => {
    expect(WEEKLY_SUMMARY_PROMPT_VERSION).toBe("weekly-home-summary-v4");
    expect(WEEKLY_SUMMARY_MIN_DAYS).toBe(3);
    expect(WEEKLY_SUMMARY_LIMITS).toEqual({ summary: 700, recommendation: 220 });
  });

  it("allows recommendations only from Thursday to Sunday", () => {
    const dates = [
      ["2026-12-07", false],
      ["2026-12-08", false],
      ["2026-12-09", false],
      ["2026-12-10", true],
      ["2026-12-11", true],
      ["2026-12-12", true],
      ["2026-12-13", true],
    ] as const;
    for (const [date, expected] of dates) {
      expect(isWeeklyRecommendationWindow(date), date).toBe(expected);
    }
  });

  it("parses summary and recommendation, clamps lengths and normalizes whitespace", () => {
    const parsed = parseWeeklySummaryResponse({
      response: JSON.stringify({
        summary: "  " + GOOD_WEEKLY_SUMMARY + "  ",
        recommendation: "  " + GOOD_WEEKLY_RECOMMENDATION + "  ",
      }),
    });
    expect(parsed).toEqual({
      summary: GOOD_WEEKLY_SUMMARY,
      recommendation: GOOD_WEEKLY_RECOMMENDATION,
    });

    const long = parseWeeklySummaryResponse({
      response: {
        summary: "El lunes y el martes ".repeat(100),
        recommendation: "palabra ".repeat(80),
      },
    });
    expect(long.summary.length).toBeLessThanOrEqual(WEEKLY_SUMMARY_LIMITS.summary);
    expect(long.recommendation!.length).toBeLessThanOrEqual(WEEKLY_SUMMARY_LIMITS.recommendation);
    expect(long.summary.endsWith("…")).toBe(true);
  });

  it("strips the recommendation outside the mid/late week window or when dismissed", () => {
    const payload = {
      response: JSON.stringify({ summary: GOOD_WEEKLY_SUMMARY, recommendation: GOOD_WEEKLY_RECOMMENDATION }),
    };
    expect(parseWeeklySummaryResponse(payload, { recommendationAllowed: false }).recommendation).toBeNull();
    expect(parseWeeklySummaryResponse(payload, { recommendationDismissed: true }).recommendation).toBeNull();
    expect(parseWeeklySummaryResponse(payload, { recommendationAllowed: true }).recommendation)
      .toBe(GOOD_WEEKLY_RECOMMENDATION);
  });

  it("returns the safe fallback when the response is malformed", () => {
    for (const result of [null, undefined, "texto", { response: "no es json" }, { response: "[]" }, { response: "{}" }]) {
      expect(parseWeeklySummaryResponse(result)).toEqual({
        summary: WEEKLY_SUMMARY_FALLBACK,
        recommendation: null,
      });
    }
  });

  it("scores evidence, length and banned fillers so weak candidates are retried", () => {
    const good = scoreWeeklySummaryCandidate(
      { summary: GOOD_WEEKLY_SUMMARY, recommendation: GOOD_WEEKLY_RECOMMENDATION },
      true,
    );
    const shortAndGeneric = scoreWeeklySummaryCandidate(
      { summary: "Ha sido una buena semana en general.", recommendation: null },
      true,
    );
    const noEvidence = scoreWeeklySummaryCandidate(
      {
        summary:
          "Esta semana has tenido días de bastante calma y otros de más cansancio. Lo que más se repite es esa mezcla de querer parar y seguir con lo pendiente, sin que ninguna de las dos cosas termine de mandar.",
        recommendation: null,
      },
      true,
    );
    const withFiller = scoreWeeklySummaryCandidate(
      { summary: GOOD_WEEKLY_SUMMARY + " Todo con equilibrio y sin sobresaltos.", recommendation: null },
      true,
    );
    const praisedAverage = scoreWeeklySummaryCandidate(
      { summary: GOOD_WEEKLY_SUMMARY + " Has tenido una buena noche de sueño.", recommendation: null },
      true,
    );

    expect(good).toBeGreaterThanOrEqual(WEEKLY_SUMMARY_MIN_SCORE);
    expect(shortAndGeneric).toBeLessThan(WEEKLY_SUMMARY_MIN_SCORE);
    expect(noEvidence).toBeLessThan(good);
    expect(withFiller).toBeLessThan(WEEKLY_SUMMARY_MIN_SCORE);
    expect(praisedAverage).toBeLessThan(WEEKLY_SUMMARY_MIN_SCORE);
  });
});
