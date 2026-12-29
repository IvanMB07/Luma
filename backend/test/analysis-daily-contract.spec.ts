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
      headline: "Comida con tu hermana",
      notice: "Hoy ha sido un día normal, con cansancio de fondo. Lo que te ha quedado es la comida con tu hermana; el mensaje pendiente lo mencionas de pasada, sin darle más peso.",
      tomorrow: "Mencionas que mañana quieres descansar un poco. ¿Te sirve guardar un rato sin planes?",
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
      headline: "El informe y el paseo",
      notice: "Has terminado el informe y te quedas con el paseo con tu amiga. Lo cuentas con contento; parece que ha sido un día que te ha sentado bien.",
      tomorrow: "Empiezas el curso mañana. ¿Cómo te apetece arrancarlo?",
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
      headline: "Discusión en el trabajo",
      notice: "Hoy ha pesado la discusión en el trabajo, con tristeza de fondo. No hace falta buscarle más vuelta: fue un día duro.",
      tomorrow: "Dices que mañana solo quieres descansar. ¿Cómo te gustaría que fuera ese descanso?",
    },
  },
  {
    name: "entrada casi vacía",
    rows: [
      caseRow("day-rating", "¿Qué tal hoy?", 5),
      caseRow("main-emotion", "Emoción principal", "cansado"),
    ],
    modelResponse: {
      headline: "Día normal y cansado",
      notice: "Hoy ha sido un día normal y has sentido cansancio. Con tan pocos detalles, prefiero no sacar más conclusiones.",
      tomorrow: "",
    },
  },
  {
    name: "entrada ficticia de Ivan (cansancio y momento tranquilo)",
    rows: [
      caseRow("day-rating", "¿Qué tal hoy?", 5),
      caseRow("main-emotion", "Emoción principal", "cansancio y tranquilidad"),
      caseRow("energy", "¿Cómo te has visto?", 4),
      caseRow("rest", "¿Cómo has descansado?", 5),
      caseRow("physical-activity", "Actividad física", "algo"),
      caseRow("social-time", "Tiempo social", 6),
      caseRow("additional-notes", "¿Algo más?", "Tengo un mensaje pendiente"),
      caseRow("memory", "¿Qué momento quieres recordar?", "El momento tranquilo al final del día"),
      caseRow("tomorrow", "¿Qué planes tienes para mañana?", "Descansar"),
    ],
    modelResponse: {
      headline: "El rato tranquilo del final",
      notice: "Hoy ha habido cansancio, pero te llevas ese rato tranquilo al final del día; es el momento que has querido guardar. El mensaje pendiente lo mencionas de pasada, sin darle más peso.",
      tomorrow: "Mañana quieres descansar. ¿Te apetece dejar un rato del día sin nada que hacer?",
    },
  },
] as const;

describe("nuevo contrato del análisis diario", () => {
  it("aplica los límites nuevos del análisis diario", () => {
    expect(DAILY_ANALYSIS_LIMITS).toEqual({
      headline: 60,
      notice: 700,
      tomorrow: 260,
    });
  });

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
