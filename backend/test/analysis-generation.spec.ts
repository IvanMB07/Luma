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
      generationAvailable: boolean;
      updates: Array<{ sql: string; values: unknown[] }>;
    },
  ) {}

  bind(...values: unknown[]) {
    this.values = values;
    return this;
  }

  async first<T>() {
    if (this.sql.includes("FROM analysis_generations")) {
      return this.state.generationAvailable ? ({ id: "generation-1" } as T) : null;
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
    if (this.sql.includes("UPDATE daily_analyses") || this.sql.includes("UPDATE analysis_generations")) {
      this.state.updates.push({ sql: this.sql, values: this.values });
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
        detail: "La práctica incluía una parte que me había costado y por fin la terminé.",
      },
      {
        review_id: "review-target",
        review_date: "2026-11-17",
        question_key: "additional-notes",
        wording: "¿Hay algo más que quieras contar?",
        value_json: JSON.stringify("Después salí a caminar con un amigo y hablamos de los planes del fin de semana."),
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
    generationAvailable: true,
    updates: [] as Array<{ sql: string; values: unknown[] }>,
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
        headline: "Práctica terminada",
        notice: "Hoy has terminado una práctica que te costaba y lo cuentas con calma.",
        tomorrow: "",
      }),
    });
    const ai: WorkersAiBinding = { run: aiRun };

    await generateDailyAnalysis(database, ai, "user-1", "analysis-1");

    expect(aiRun).toHaveBeenCalledOnce();
    const request = aiRun.mock.calls[0][1] as {
      messages: Array<{ role: string; content: string }>;
    };
    const userMessage = request.messages.find((message) => message.role === "user");
    expect(userMessage).toBeDefined();
    const systemMessage = request.messages.find((message) => message.role === "system");
    expect(systemMessage?.content).toContain("Eres la voz reflexiva y editorial de Luma, un diario personal.");
    expect(systemMessage?.content).toContain("memory orienta aquello que la persona quiso recordar");
    expect(systemMessage?.content).toContain("Construye los hechos y el contenido del análisis exclusivamente a partir de target_day.");
    expect(systemMessage?.content).toContain("nunca atribuyas al día objetivo experiencias que solo aparecen en días anteriores.");
    expect(systemMessage?.content).toContain("No inventes acontecimientos, emociones, motivos, relaciones, causas ni progresos.");
    expect(systemMessage?.content).toContain("notice: «Lo que noto»");
    expect(systemMessage?.content).toContain("tomorrow: «Para mañana»");
    expect(aiRun.mock.calls[0][0]).toBe("@cf/meta/llama-3.3-70b-instruct-fp8-fast");
    const aiOptions = aiRun.mock.calls[0][1] as { temperature: number; max_tokens: number };
    expect(systemMessage?.content).toContain("Prohibido recitar las cifras de las escalas");
    expect(systemMessage?.content).toContain("máximo 420 caracteres");
    expect(systemMessage?.content).toContain("máximo 160 caracteres");
    expect(aiOptions.temperature).toBe(0.55);
    expect(aiOptions.max_tokens).toBe(300);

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
      {
        question_key: "learning",
        question: "Aprendizaje",
        answer: "Terminé una práctica",
        detail: "La práctica incluía una parte que me había costado y por fin la terminé.",
      },
      {
        question_key: "additional-notes",
        question: "¿Hay algo más que quieras contar?",
        answer: "Después salí a caminar con un amigo y hablamos de los planes del fin de semana.",
      },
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
    expect(context.target_day.map(answer => answer.question_key)).toEqual(["main-emotion", "learning", "additional-notes"]);
    expect(context.target_day[1].detail).toContain("me había costado");
    expect(context.target_day[2].answer).toContain("salí a caminar");
    expect(JSON.stringify(context)).not.toContain("No debe aparecer");
    expect(JSON.stringify(context)).not.toContain("Tampoco debe aparecer");

    expect(state.insertedVersionBindings).not.toBeNull();
    expect(state.insertedVersionBindings).toContain("daily-reflection-v7-mirada");
    const storedContent = JSON.parse(
      state.insertedVersionBindings!.find((value) => typeof value === "string" && value.startsWith("{\"headline\"")) as string,
    );
    expect(storedContent).toEqual({
      headline: "Práctica terminada",
      notice: "Hoy has terminado una práctica que te costaba y lo cuentas con calma.",
      tomorrow: "",
      overview: "Hoy has terminado una práctica que te costaba y lo cuentas con calma.",
      best_moment: "",
      reflection: "",
      improvement: "",
      intention: "",
    });
    expect(state.insertedVersionBindings).toContain(JSON.stringify([
      "review-yesterday",
      "review-target",
    ]));
  });

  it("marks the analysis insufficient when fewer than two meaningful answers exist", async () => {
    const { database, state } = createDatabaseFixture();
    state.contextRows = state.contextRows.filter((row) =>
      row.review_id !== "review-target" || row.question_key === "main-emotion",
    );
    state.contextRows[1].value_json = JSON.stringify("");
    const aiRun = vi.fn();
    
    await generateDailyAnalysis(database, { run: aiRun }, "user-1", "analysis-1");

    expect(aiRun).not.toHaveBeenCalled();
    expect(state.updates.some(({ sql, values }) =>
      sql.includes("UPDATE daily_analyses SET status = 'insufficient_data'") &&
      values.includes("analysis-1"),
    )).toBe(true);
    expect(state.updates.some(({ sql }) =>
      sql.includes("UPDATE analysis_generations SET status = 'succeeded'"),
    )).toBe(true);
  });

  it("records a failed generation when the AI provider rejects the request", async () => {
    const { database, state } = createDatabaseFixture();
    const aiRun = vi.fn().mockRejectedValue(new Error("provider unavailable"));

    await generateDailyAnalysis(database, { run: aiRun }, "user-1", "analysis-1");

    expect(aiRun).toHaveBeenCalledOnce();
    expect(state.insertedVersionBindings).toBeNull();
    expect(state.updates.some(({ sql, values }) =>
      sql.includes("UPDATE daily_analyses SET status = 'error'") &&
      values.includes("analysis-1"),
    )).toBe(true);
    expect(state.updates.some(({ sql, values }) =>
      sql.includes("status = 'failed'") &&
      values.includes("generation-1"),
    )).toBe(true);
  });

  it("stores a safe fallback when the model response is malformed", async () => {
    const { database, state } = createDatabaseFixture();
    const aiRun = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        headline: "Un día",
        overview: "Una mirada antigua que ya no debe usarse.",
      }),
    });

    await generateDailyAnalysis(database, { run: aiRun }, "user-1", "analysis-1");

    expect(aiRun).toHaveBeenCalledOnce();
    expect(state.insertedVersionBindings).not.toBeNull();
    const storedContent = JSON.parse(
      state.insertedVersionBindings!.find((value) => typeof value === "string" && value.startsWith("{\"headline\"")) as string,
    );
    expect(storedContent.headline).toBe("Un día");
    expect(storedContent.notice.length).toBeGreaterThan(0);
    expect(storedContent.overview).toBe(storedContent.notice);
    expect(storedContent.tomorrow).toBe("");
    expect(storedContent.intention).toBe("");
    expect(state.updates.some(({ sql }) =>
      sql.includes("UPDATE daily_analyses SET status = 'completed'"),
    )).toBe(true);
    expect(state.updates.some(({ sql }) =>
      sql.includes("UPDATE daily_analyses SET status = 'error'"),
    )).toBe(false);
    expect(state.updates.some(({ sql }) =>
      sql.includes("status = 'failed'"),
    )).toBe(false);
  });

  it("does not change analysis state when there is no pending generation", async () => {
    const { database, state } = createDatabaseFixture();
    state.generationAvailable = false;
    const aiRun = vi.fn();

    await generateDailyAnalysis(database, { run: aiRun }, "user-1", "analysis-1");

    expect(aiRun).not.toHaveBeenCalled();
    expect(state.updates).toHaveLength(0);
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
