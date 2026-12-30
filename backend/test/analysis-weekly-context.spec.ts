import { describe, expect, it } from "vitest";
import {
  buildWeeklySummaryContext,
  type WeeklyContextRow,
} from "../src/modules/analysis/analysis.service";

function row(
  review_id: string,
  review_date: string,
  question_key: string,
  wording: string,
  value: unknown,
  detail: string | null = null,
): WeeklyContextRow {
  return {
    review_id,
    review_date,
    question_key,
    wording,
    value_json: JSON.stringify(value),
    detail,
  };
}

describe("buildWeeklySummaryContext", () => {
  it("includes narrative answers that were previously outside the weekly allowlist", () => {
    const context = buildWeeklySummaryContext(
      [
        row("review-1", "2026-12-01", "memory", "¿Qué momento quieres recordar?", "Una tarde tranquila con mi familia"),
        row("review-1", "2026-12-01", "improvement", "¿Qué podrías haber hecho mejor?", "Organizar mejor la mañana"),
        row("review-1", "2026-12-01", "tomorrow", "¿Qué quieres hacer mañana?", "Terminar el trabajo pendiente"),
        row("review-1", "2026-12-01", "additional-notes", "¿Algo que añadir?", "Me alegró recibir una llamada"),
        row("review-2", "2026-12-03", "important-event", "¿Ha ocurrido algo importante?", "Me confirmaron una noticia"),
        row("review-2", "2026-12-03", "worries", "¿Hay algo que te preocupe?", "Tengo dudas sobre una entrega"),
        row("review-2", "2026-12-03", "repeat-day", "¿Qué cambiarías al repetir el día?", "Habría descansado un poco más"),
      ],
      "2026-11-30",
      "2026-12-06",
    );

    expect(context.daysRecorded).toBe(2);
    expect(context.reviews).toHaveLength(7);
    expect(context.reviews.map((answer) => answer.questionKey)).toEqual([
      "memory",
      "improvement",
      "tomorrow",
      "additional-notes",
      "important-event",
      "worries",
      "repeat-day",
    ]);
    expect(context.reviews.slice(0, 4).every((answer) => answer.date === "2026-12-01")).toBe(true);
    expect(context.reviews.slice(4).every((answer) => answer.date === "2026-12-03")).toBe(true);
    expect(context.recommendationAllowed).toBe(true);
  });

  it("marks recommendations as disallowed before Thursday", () => {
    const context = buildWeeklySummaryContext([], "2026-11-30", "2026-12-06", "2026-12-02");
    expect(context.recommendationAllowed).toBe(false);
    expect(context.daysRecorded).toBe(0);
  });

  it("preserves answer details when the main answer is null", () => {
    const context = buildWeeklySummaryContext(
      [
        row("review-1", "2026-12-01", "learning", "¿Has aprendido algo?", null, "He aprendido a tomarme las cosas con más calma"),
      ],
      "2026-11-30",
      "2026-12-06",
    );

    expect(context.reviews).toEqual([
      {
        date: "2026-12-01",
        weekday: "martes",
        questionKey: "learning",
        question: "¿Has aprendido algo?",
        answer: null,
        detail: "He aprendido a tomarme las cosas con más calma",
      },
    ]);
  });

  it("omits unanswered fields but still counts the completed review day", () => {
    const context = buildWeeklySummaryContext(
      [
        row("review-1", "2026-12-01", "memory", "Recuerdo", null),
        row("review-1", "2026-12-01", "improvement", "Mejora", "   "),
        row("review-1", "2026-12-01", "main-emotion", "Emoción", "tranquilo"),
      ],
      "2026-11-30",
      "2026-12-06",
    );

    expect(context.daysRecorded).toBe(1);
    expect(context.reviews).toHaveLength(1);
    expect(context.reviews[0].questionKey).toBe("main-emotion");
  });

  it("keeps meaningful structured values such as zero and false", () => {
    const context = buildWeeklySummaryContext(
      [
        row("review-1", "2026-12-01", "numeric-value", "Valor numérico", 0),
        row("review-1", "2026-12-01", "boolean-value", "Valor booleano", false),
        row("review-1", "2026-12-01", "choice-value", "Opción", "no"),
      ],
      "2026-11-30",
      "2026-12-06",
    );

    expect(context.reviews.map((answer) => answer.answer)).toEqual([0, false, "no"]);
  });

  it("trims narrative text and omits blank details", () => {
    const context = buildWeeklySummaryContext(
      [
        row("review-1", "2026-12-01", "memory", "Recuerdo", "  Un momento importante  ", "   "),
      ],
      "2026-11-30",
      "2026-12-06",
    );

    expect(context.reviews).toEqual([
      {
        date: "2026-12-01",
        weekday: "martes",
        questionKey: "memory",
        question: "Recuerdo",
        answer: "Un momento importante",
      },
    ]);
  });
});
