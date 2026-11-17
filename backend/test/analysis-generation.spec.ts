import { describe, expect, it, vi } from "vitest";
import { generateDailyAnalysis, type WorkersAiBinding } from "../src/modules/analysis/analysis.service";

type TestRow = {
  review_id: string;
  review_date: string;
  question_key: string;
  wording: string;
  value_json: string;
  detail: string | null;
};

class FakeStatement {
  private values: unknown[] = [];

  constructor(
    private readonly sql: string,
    private readonly state: {
      contextRows: TestRow[];
      insertedVersionBindings: unknown[] | null;
      targetReview: { review_id: string; review_date: string } | null;
    },
  ) {}

  bind(...values: unknown[]) {
    this.values = values;
    return this;
  }

  async first<T>() {
    if (this.sql.includes("FROM analysis_generations")) {
      return { id: "generation-1" } as T;
    }
    if (this.sql.includes("FROM daily_analyses") && this.sql.includes("INNER JOIN daily_reviews")) {
      return this.state.targetReview as T | null;
    }
    return null;
  }

  async all<T>() {
    if (this.sql.includes("FROM daily_reviews") && this.sql.includes("INNER JOIN answers")) {
      const [, fromDate, targetDate, targetReviewId, cutoffDate] = this.values as string[];
      const results = this.state.contextRows.filter((row) =>
        row.review_date >= fromDate &&
        row.review_date <= targetDate &&
        (row.review_id === targetReviewId || row.review_date < cutoffDate),
      );
      return { results: results as T[] };
    }
    return { results: [] as T[] };
  }

  async run() {
    if (this.sql.includes("INSERT INTO analysis_versions")) {
      this.state.insertedVersionBindings = this.values;
    }
    return { meta: { changes: 1 } };
  }
}

function createDatabaseFixture() {
  const state = {
    contextRows: [
      {
        review_id: "review-yesterday",
        review_date: "2026-11-16",
        question_key: "main-emotion",
        wording: "Estado emocional",
        value_json: JSON.stringify("agotado"),
        detail: "Ayer fue un día complicado",
      },
      {
        review_id: "review-target",
        review_date: "2026-11-17",
        question_key: "main-emotion",
        wording: "Estado emocional",
        value_json: JSON.stringify("tranquilo"),
        detail: null,
      },
      {
        review_id: "review-target",
        review_date: "2026-11-17",
        question_key: "learning",
        wording: "Aprendizaje",
        value_json: JSON.stringify("Terminé una práctica"),
        detail: null,
      },
      {
        review_id: "review-target",
        review_date: "2026-11-17",
        question_key: "memory",
        wording: "¿Qué momento te gustaría recordar?",
        value_json: JSON.stringify(null),
        detail: "El rato cuando intentamos cambiar la luz, lo conseguimos pero también estaba fundida.",
      },
      {
        review_id: "review-target",
        review_date: "2026-11-17",
        question_key: "tomorrow",
        wording: "¿Qué te gustaría hacer mañana?",
        value_json: JSON.stringify(null),
        detail: "Avanzar con ESIBuy y más trabajos.",
      },
      {
        review_id: "review-target",
        review_date: "2026-11-17",
        question_key: "improvement",
        wording: "¿Qué podrías haber hecho mejor?",
        value_json: JSON.stringify(null),
        detail: null,
      },
      {
        review_id: "other-review-same-date",
        review_date: "2026-11-17",
        question_key: "goals",
        wording: "Objetivo",
        value_json: JSON.stringify("No debe aparecer"),
        detail: null,
      },
      {
        review_id: "review-future",
        review_date: "2026-11-18",
        question_key: "important-event",
        wording: "Evento",
        value_json: JSON.stringify("Tampoco debe aparecer"),
        detail: null,
      },
    ] satisfies TestRow[],
    insertedVersionBindings: null as unknown[] | null,
    targetReview: { review_id: "review-target", review_date: "2026-11-17" } as
      | { review_id: string; review_date: string }
      | null,
  };

  const database = {
    prepare(sql: string) {
      return new FakeStatement(sql, state);
    },
    async batch(statements: FakeStatement[]) {
      for (const statement of statements) await statement.run();
      return [];
    },
  };

  return { database: database as unknown as D1Database, state };
}

describe("generateDailyAnalysis", () => {
  it("sends only the associated review as target_day and keeps earlier reviews separate", async () => {
    const { database, state } = createDatabaseFixture();
    const aiRun = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        headline: "Un día de pequeños avances",
        overview: "Entre las clases y las tareas, has encontrado un momento de calma y has podido avanzar en asuntos importantes.",
        best_moment: "Conseguir cambiar la luz juntos convirtió un pequeño contratiempo en un momento que merece la pena recordar.",
        reflection: "Has aprendido algo práctico resolviendo una situación cotidiana. Es un ejemplo de cómo también hay pequeños aprendizajes fuera de las tareas habituales.",
        improvement: "",
        intention: "Mañana quieres seguir avanzando con ESIBuy y dedicar tiempo al resto de trabajos."
      }),
    });
    const ai: WorkersAiBinding = { run: aiRun };

    await generateDailyAnalysis(database, ai, "user-1", "analysis-1");

    expect(aiRun).toHaveBeenCalledOnce();
    const request = aiRun.mock.calls[0][1] as {
      messages: Array<{ role: string; content: string }>;
    };
    const systemMessage = request.messages.find((message) => message.role === "system");
    expect(systemMessage?.content).toContain("No copies literalmente la respuesta");
    expect(systemMessage?.content).toContain("improvement solo debe contener una oportunidad de mejora");
    expect(systemMessage?.content).toContain("intention debe convertir la respuesta");
    const userMessage = request.messages.find((message) => message.role === "user");
    expect(userMessage).toBeDefined();

    const contextText = userMessage!.content.split("\n").slice(1).join("\n");
    const context = JSON.parse(contextText) as {
      target_date: string;
      target_review_id: string;
      target_day: Array<{ question_key: string; question: string; answer: unknown; detail?: string }>;
      previous_days: Array<{ date: string; answers: Array<{ answer: unknown; detail?: string }> }>;
    };

    expect(context.target_date).toBe("2026-11-17");
    expect(context.target_review_id).toBe("review-target");
    expect(context.target_day).toEqual([
      { question_key: "main-emotion", question: "Estado emocional", answer: "tranquilo" },
      { question_key: "learning", question: "Aprendizaje", answer: "Terminé una práctica" },
      {
        question_key: "memory",
        question: "¿Qué momento te gustaría recordar?",
        answer: null,
        detail: "El rato cuando intentamos cambiar la luz, lo conseguimos pero también estaba fundida.",
      },
      {
        question_key: "tomorrow",
        question: "¿Qué te gustaría hacer mañana?",
        answer: null,
        detail: "Avanzar con ESIBuy y más trabajos.",
      },
      { question_key: "improvement", question: "¿Qué podrías haber hecho mejor?", answer: null },
    ]);
    expect(context.previous_days).toEqual([
      {
        date: "2026-11-16",
        answers: [
          {
            question_key: "main-emotion",
            question: "Estado emocional",
            answer: "agotado",
            detail: "Ayer fue un día complicado",
          },
        ],
      },
    ]);
    expect(JSON.stringify(context.target_day)).not.toContain("agotado");
    expect(JSON.stringify(context)).not.toContain("No debe aparecer");
    expect(JSON.stringify(context)).not.toContain("Tampoco debe aparecer");

    expect(state.insertedVersionBindings).not.toBeNull();
    expect(state.insertedVersionBindings).toContain("daily-reflection-v5");
    expect(state.insertedVersionBindings).toContain(JSON.stringify([
      "review-yesterday",
      "review-target",
    ]));
    const storedContent = JSON.parse(state.insertedVersionBindings![3] as string) as {
      best_moment: string;
      improvement: string;
      intention: string;
    };
    expect(storedContent.best_moment).toContain("cambiar la luz juntos");
    expect(storedContent.best_moment).not.toBe("El rato cuando intentamos cambiar la luz, lo conseguimos pero también estaba fundida.");
    expect(storedContent.intention).toBe("Mañana quieres seguir avanzando con ESIBuy y dedicar tiempo al resto de trabajos.");
    expect(storedContent.intention).not.toBe("Avanzar con ESIBuy y más trabajos.");
    expect(storedContent.improvement).toBe("");
  });

  it("does not save raw fallback text when the model omits a section backed by an answer", async () => {
    const { database, state } = createDatabaseFixture();
    const ai: WorkersAiBinding = {
      run: vi.fn().mockResolvedValue({
        response: JSON.stringify({
          headline: "Un día de avances",
          overview: "Has tenido un día tranquilo.",
          best_moment: "Cambiar la luz juntos fue un momento significativo.",
          reflection: "Has aprendido algo práctico durante el día.",
          improvement: "",
          intention: "",
        }),
      }),
    };

    await generateDailyAnalysis(database, ai, "user-1", "analysis-1");

    expect(state.insertedVersionBindings).toBeNull();
  });

  it("does not call the model when the analysis has no associated review", async () => {
    const { database, state } = createDatabaseFixture();
    state.targetReview = null;
    const aiRun = vi.fn();
    const ai: WorkersAiBinding = { run: aiRun };

    await generateDailyAnalysis(database, ai, "user-1", "analysis-1");

    expect(aiRun).not.toHaveBeenCalled();
  });
});
