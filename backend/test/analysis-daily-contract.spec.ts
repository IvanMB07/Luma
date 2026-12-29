import { describe, expect, it } from "vitest";
import {
  buildDailyAnalysisContext,
  DAILY_ANALYSIS_LIMITS,
  parseDailyAnalysisResponse,
} from "../src/modules/analysis/analysis.service";

const caseRow = (
  question_key: string,
  wording: string,
  answer: string | number,
  detail: string | null = null,
) => ({
  review_id: "review-case",
  review_date: "2026-12-29",
  question_key,
  wording,
  value_json: JSON.stringify(answer),
  detail,
});

const FICTIONAL_CASES = [
  {
    name: "día normal cansado",
    rows: [
      caseRow("day-rating", "¿Qué tal hoy?", 5),
      caseRow("energy", "¿Cómo te has visto?", 4),
      caseRow("main-emotion", "Emoción principal", "cansado"),
      caseRow("additional-notes", "¿Algo más?", "Comí con mi hermana y tengo un mensaje pendiente"),
      caseRow("tomorrow", "¿Qué planes tienes para mañana?", "Descansar un poco"),
    ],
    modelResponse: {
      headline: "Normal y cansado",
      notice: "Hoy ha sido un día normal, con cansancio de fondo. Mencionas la comida con tu hermana y las ganas de descansar mañana; no hace falta sacar más conclusiones.",
      tomorrow: "¿Te vendría bien reservar un rato tranquilo para descansar?",
    },
  },
  {
    name: "día bueno",
    rows: [
      caseRow("day-rating", "¿Qué tal hoy?", 9),
      caseRow("energy", "¿Cómo te has visto?", 8),
      caseRow("main-emotion", "Emoción principal", "contento"),
      caseRow("memory", "¿Qué momento quieres recordar?", "El paseo con mi amiga"),
      caseRow("learning", "¿Has aprendido algo?", "Terminé el informe"),
      caseRow("tomorrow", "¿Qué planes tienes para mañana?", "Empiezo el curso"),
    ],
    modelResponse: {
      headline: "Informe y paseo",
      notice: "Hoy has terminado el informe y has paseado con tu amiga. Lo cuentas con contento y energía alta; da la sensación de que ha sido un día que te ha sentado bien.",
      tomorrow: "¿Te apetece empezar el curso mañana con calma?",
    },
  },
  {
    name: "día malo",
    rows: [
      caseRow("day-rating", "¿Qué tal hoy?", 2),
      caseRow("energy", "¿Cómo te has visto?", 2),
      caseRow("main-emotion", "Emoción principal", "triste"),
      caseRow("additional-notes", "¿Algo más?", "Discusión difícil en el trabajo"),
      caseRow("tomorrow", "¿Qué planes tienes para mañana?", "Solo quiero descansar"),
    ],
    modelResponse: {
      headline: "Discusión y cansancio",
      notice: "Hoy ha sido un día duro, con poca energía y tristeza. Has contado la discusión en el trabajo; solo con eso ya se entiende que el día te haya pesado.",
      tomorrow: "¿Te sirve reservar un rato de calma mañana?",
    },
  },
  {
    name: "entrada casi vacía",
    rows: [
      caseRow("day-rating", "¿Qué tal hoy?", 5),
      caseRow("main-emotion", "Emoción principal", "cansado"),
    ],
    modelResponse: {
      headline: "Normal y cansado",
      notice: "Hoy ha sido un día normal y te has sentido cansado. No hay muchos más detalles, y está bien dejarlo así.",
      tomorrow: "",
    },
  },
] as const;

describe("nuevo contrato del análisis diario", () => {
  it.each(FICTIONAL_CASES)("parsea la salida simulada para $name y mantiene compatibilidad", (testCase) => {
    const context = buildDailyAnalysisContext(testCase.rows, "review-case", "2026-12-29");
    expect(context.target_day).toHaveLength(testCase.rows.length);

    const parsed = parseDailyAnalysisResponse({ response: JSON.stringify(testCase.modelResponse) });

    expect(parsed).toEqual({
      ...testCase.modelResponse,
      overview: testCase.modelResponse.notice,
      best_moment: "",
      reflection: "",
      improvement: "",
      intention: testCase.modelResponse.tomorrow,
    });
    expect(parsed.headline.length).toBeLessThanOrEqual(DAILY_ANALYSIS_LIMITS.headline);
    expect(parsed.notice.length).toBeLessThanOrEqual(DAILY_ANALYSIS_LIMITS.notice);
    expect(parsed.tomorrow.length).toBeLessThanOrEqual(DAILY_ANALYSIS_LIMITS.tomorrow);
  });

  it("normaliza espacios y acepta el objeto ya parseado", () => {
    const parsed = parseDailyAnalysisResponse({
      response: {
        headline: "  Paseo   tranquilo  ",
        notice: "  Hoy\nhas paseado.   Te ha gustado.  ",
        tomorrow: "  ¿Salimos otra vez?  ",
      },
    });

    expect(parsed.headline).toBe("Paseo tranquilo");
    expect(parsed.notice).toBe("Hoy has paseado. Te ha gustado.");
    expect(parsed.tomorrow).toBe("¿Salimos otra vez?");
  });

  it("recorta cada campo a su límite y conserva los campos de compatibilidad", () => {
    const parsed = parseDailyAnalysisResponse({
      response: JSON.stringify({
        headline: "palabra ".repeat(30),
        notice: "frase larga ".repeat(100),
        tomorrow: "gesto pequeño ".repeat(40),
      }),
    });

    expect(parsed.headline.length).toBeLessThanOrEqual(DAILY_ANALYSIS_LIMITS.headline);
    expect(parsed.notice.length).toBeLessThanOrEqual(DAILY_ANALYSIS_LIMITS.notice);
    expect(parsed.tomorrow.length).toBeLessThanOrEqual(DAILY_ANALYSIS_LIMITS.tomorrow);
    expect(parsed.headline.endsWith("…")).toBe(true);
    expect(parsed.notice.endsWith("…")).toBe(true);
    expect(parsed.tomorrow.endsWith("…")).toBe(true);
    expect(parsed.overview).toBe(parsed.notice);
    expect(parsed.intention).toBe(parsed.tomorrow);
  });

  it("usa un fallback seguro si la respuesta no es JSON o no es un objeto", () => {
    for (const result of [null, undefined, "texto", { response: "no es json" }, { response: "[]" }]) {
      const parsed = parseDailyAnalysisResponse(result);
      expect(parsed.headline.length).toBeGreaterThan(0);
      expect(parsed.headline.length).toBeLessThanOrEqual(DAILY_ANALYSIS_LIMITS.headline);
      expect(parsed.notice.length).toBeGreaterThan(0);
      expect(parsed.notice.length).toBeLessThanOrEqual(DAILY_ANALYSIS_LIMITS.notice);
      expect(parsed.tomorrow).toBe("");
      expect(parsed.overview).toBe(parsed.notice);
      expect(parsed.intention).toBe("");
      expect(parsed.best_moment).toBe("");
      expect(parsed.reflection).toBe("");
      expect(parsed.improvement).toBe("");
    }
  });

  it("rellena con fallback solo los campos ausentes o inválidos", () => {
    const missingNotice = parseDailyAnalysisResponse({ response: JSON.stringify({ headline: "Día sencillo" }) });
    expect(missingNotice.headline).toBe("Día sencillo");
    expect(missingNotice.notice.length).toBeGreaterThan(0);
    expect(missingNotice.tomorrow).toBe("");

    const invalidTypes = parseDailyAnalysisResponse({
      response: JSON.stringify({ headline: 7, notice: null, tomorrow: ["mañana"] }),
    });
    expect(invalidTypes.headline.length).toBeGreaterThan(0);
    expect(invalidTypes.notice.length).toBeGreaterThan(0);
    expect(invalidTypes.tomorrow).toBe("");
  });
});
