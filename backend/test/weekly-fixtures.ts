const QUESTION_META: Record<string, { wording: string; type: string }> = {
  energy: { wording: "Energía", type: "scale" },
  rest: { wording: "Descanso", type: "scale" },
  "main-emotion": { wording: "Emoción", type: "choice" },
  memory: { wording: "Momento a recordar", type: "text" },
  tomorrow: { wording: "Intención para mañana", type: "text" },
  "additional-notes": { wording: "Algo más", type: "text" },
};

export interface SeedDay {
  date: string;
  answers: Record<string, string | number>;
}

export async function seedWeeklyReviews(
  db: D1Database,
  userId: string,
  days: SeedDay[],
): Promise<void> {
  for (const day of days) {
    const now = new Date().toISOString();
    const reviewId = crypto.randomUUID();
    const entries = Object.entries(day.answers);
    const statements: D1PreparedStatement[] = [];

    entries.forEach(([key], index) => {
      const meta = QUESTION_META[key] ?? { wording: key, type: "text" };
      statements.push(
        db.prepare(
          "INSERT OR IGNORE INTO questions (id, user_id, question_key, question_type, section, is_base, is_active, position, created_at, updated_at) VALUES (?, NULL, ?, ?, 'daily', 1, 1, ?, ?, ?)",
        ).bind(key, key, meta.type, index, now, now),
        db.prepare(
          "INSERT OR IGNORE INTO question_versions (id, question_id, version, wording, config_json, created_at) VALUES (?, ?, 1, ?, NULL, ?)",
        ).bind(key + ":v1", key, meta.wording, now),
      );
    });
    statements.push(
      db.prepare(
        "INSERT INTO daily_reviews (id, user_id, review_date, status, started_at, completed_at, created_at, updated_at) VALUES (?, ?, ?, 'completed', ?, ?, ?, ?)",
      ).bind(reviewId, userId, day.date, now, now, now, now),
    );
    entries.forEach(([key, value]) => {
      statements.push(
        db.prepare(
          "INSERT INTO answers (id, review_id, question_id, question_version_id, value_json, detail, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)",
        ).bind(crypto.randomUUID(), reviewId, key, key + ":v1", JSON.stringify(value), now, now),
      );
    });
    await db.batch(statements);
  }
}

export function weeklyModelResponse(summary: string, recommendation = ""): { response: string } {
  return { response: JSON.stringify({ summary, recommendation }) };
}

export const GOOD_WEEKLY_SUMMARY =
  "El lunes y el miércoles llegaste con la energía baja y lo contaste sin dramatizarlo. El martes, en cambio, la cena con tu hermana ocupó otro lugar y es lo que quisiste guardar. La semana se queda en ese contraste, con días de tirar con lo justo y un rato compartido que pesó más.";

export const GOOD_WEEKLY_RECOMMENDATION =
  "Si el viernes vuelves a notar la energía baja, deja preparada la ropa del sábado antes de cenar para no tener que decidirlo cansado.";
