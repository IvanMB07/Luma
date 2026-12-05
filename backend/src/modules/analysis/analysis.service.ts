const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const PROMPT_VERSION = "daily-reflection-v5-warm";

export interface WorkersAiBinding {
	run(model: string, inputs: Record<string, unknown>): Promise<unknown>;
}

export interface SubmittedAnswer {
	questionId: string;
	questionVersion: number;
	questionText: string;
	questionType: "scale" | "choice" | "yes-no" | "text";
	section: string;
	value: string | number | null;
	detail?: string;
}

interface AnalysisContent {
	headline: string;
	overview: string;
	best_moment: string;
	reflection: string;
	improvement: string;
	intention: string;
}

interface ContextAnswer {
	review_id: string;
	review_date: string;
	question_key: string;
	wording: string;
	value_json: string;
	detail: string | null;
}

export function buildDailyAnalysisContext(
	rows: ContextAnswer[],
	targetReviewId: string,
	targetDate: string,
) {
	const serializeAnswer = (row: ContextAnswer) => ({
		question_key: row.question_key,
		question: row.wording,
		answer: JSON.parse(row.value_json) as unknown,
		...(row.detail?.trim() ? { detail: row.detail.trim() } : {}),
	});
	const targetDay = rows.filter((row) => row.review_id === targetReviewId);
	const previousDays = new Map<string, ReturnType<typeof serializeAnswer>[]>();
	for (const row of rows) {
		if (row.review_id === targetReviewId || row.review_date >= targetDate) continue;
		const dayAnswers = previousDays.get(row.review_date) ?? [];
		dayAnswers.push(serializeAnswer(row));
		previousDays.set(row.review_date, dayAnswers);
	}
	return {
		target_date: targetDate,
		target_review_id: targetReviewId,
		target_day: targetDay.map(serializeAnswer),
		previous_days: [...previousDays.entries()].map(([date, answers]) => ({ date, answers })),
	};
}

function isValidDate(value: unknown): value is string {
	if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const date = new Date(value + "T00:00:00.000Z");
	return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isValidAnswer(value: unknown): value is SubmittedAnswer {
	if (!value || typeof value !== "object") return false;
	const answer = value as Record<string, unknown>;
	return (
		typeof answer.questionId === "string" &&
		/^[a-z0-9-]{1,64}$/.test(answer.questionId) &&
		Number.isInteger(answer.questionVersion) &&
		(answer.questionVersion as number) > 0 &&
		typeof answer.questionText === "string" &&
		answer.questionText.length > 0 &&
		answer.questionText.length <= 300 &&
		["scale", "choice", "yes-no", "text"].includes(String(answer.questionType)) &&
		typeof answer.section === "string" &&
		["daily", "reflection", "complementary"].includes(answer.section) &&
		(answer.value === null ||
			typeof answer.value === "string" ||
			(typeof answer.value === "number" && Number.isFinite(answer.value))) &&
		(answer.detail === undefined || (typeof answer.detail === "string" && answer.detail.length <= 1000))
	);
}

function dateMinusDays(date: string, days: number): string {
	const value = new Date(date + "T12:00:00.000Z");
	value.setUTCDate(value.getUTCDate() - days);
	return value.toISOString().slice(0, 10);
}

async function sha256(value: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function parseModelResponse(result: unknown): AnalysisContent {
	if (!result || typeof result !== "object") throw new Error("Empty model response");
	const payload = result as Record<string, unknown>;
	const candidate = payload.response ?? payload.result ?? payload;
	const parsed =
		typeof candidate === "string"
			? JSON.parse(candidate)
			: candidate && typeof candidate === "object"
				? candidate
				: null;
	if (!parsed || typeof parsed !== "object") throw new Error("Invalid model response");
	const value = parsed as Record<string, unknown>;
	const fields = ["headline", "overview", "best_moment", "reflection", "improvement", "intention"] as const;
	for (const field of fields) {
		if (typeof value[field] !== "string") throw new Error("Missing analysis field: " + field);
	}
	return {
		headline: (value.headline as string).trim(),
		overview: (value.overview as string).trim(),
		best_moment: (value.best_moment as string).trim(),
		reflection: (value.reflection as string).trim(),
		improvement: (value.improvement as string).trim(),
		intention: (value.intention as string).trim(),
	};
}

export async function createCompletedReview(
	database: D1Database,
	userId: string,
	date: unknown,
	answersInput: unknown,
): Promise<{ reviewId: string; analysisId: string; existing: boolean } | { error: string; status: number }> {
	if (!isValidDate(date)) return { error: "La fecha de la revisión no es válida.", status: 400 };
	if (!Array.isArray(answersInput) || answersInput.length < 1 || answersInput.length > 30) {
		return { error: "La revisión debe contener entre 1 y 30 respuestas.", status: 400 };
	}
	if (!answersInput.every(isValidAnswer)) return { error: "Una o varias respuestas no tienen un formato válido.", status: 400 };

	const answers = answersInput as SubmittedAnswer[];
	if (new Set(answers.map((answer) => answer.questionId)).size !== answers.length) {
		return { error: "La revisión contiene preguntas duplicadas.", status: 400 };
	}

	const existing = await database
		.prepare(
			`SELECT daily_reviews.id AS review_id, daily_analyses.id AS analysis_id
			 FROM daily_reviews
			 INNER JOIN daily_analyses ON daily_analyses.review_id = daily_reviews.id
			 WHERE daily_reviews.user_id = ? AND daily_reviews.review_date = ?
			 LIMIT 1`,
		)
		.bind(userId, date)
		.first<{ review_id: string; analysis_id: string }>();
	if (existing) {
		return {
			reviewId: existing.review_id,
			analysisId: existing.analysis_id,
			existing: true,
		};
	}

	const now = new Date().toISOString();
	const reviewId = crypto.randomUUID();
	const analysisId = crypto.randomUUID();

	for (const [position, answer] of answers.entries()) {
		await database
			.prepare(
				"INSERT OR IGNORE INTO questions (id, user_id, question_key, question_type, section, is_base, is_active, position, created_at, updated_at) VALUES (?, NULL, ?, ?, ?, ?, 1, ?, ?, ?)",
			)
			.bind(
				answer.questionId,
				answer.questionId,
				answer.questionType,
				answer.section,
				answer.section === "complementary" ? 0 : 1,
				position,
				now,
				now,
			)
			.run();
		await database
			.prepare(
				"INSERT OR IGNORE INTO question_versions (id, question_id, version, wording, config_json, created_at) VALUES (?, ?, ?, ?, NULL, ?)",
			)
			.bind(answer.questionId + ":v" + answer.questionVersion, answer.questionId, answer.questionVersion, answer.questionText, now)
			.run();
	}

	const statements: D1PreparedStatement[] = [
		database
			.prepare(
				"INSERT INTO daily_reviews (id, user_id, review_date, status, started_at, completed_at, created_at, updated_at) VALUES (?, ?, ?, 'completed', ?, ?, ?, ?)",
			)
			.bind(reviewId, userId, date, now, now, now, now),
		...answers.map((answer) =>
			database
				.prepare(
					"INSERT INTO answers (id, review_id, question_id, question_version_id, value_json, detail, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
				)
				.bind(
					crypto.randomUUID(),
					reviewId,
					answer.questionId,
					answer.questionId + ":v" + answer.questionVersion,
					JSON.stringify(answer.value),
					answer.detail?.trim() || null,
					now,
					now,
				),
		),
		database
			.prepare("INSERT INTO daily_analyses (id, user_id, review_id, status, created_at, updated_at) VALUES (?, ?, ?, 'pending', ?, ?)")
			.bind(analysisId, userId, reviewId, now, now),
		database
			.prepare("INSERT INTO analysis_generations (id, analysis_id, requested_by, status, created_at) VALUES (?, ?, 'system', 'pending', ?)")
			.bind(crypto.randomUUID(), analysisId, now),
	];

	await database.batch(statements);
	return { reviewId, analysisId, existing: false };
}

export type AnalysisRegenerationRequestResult = "queued" | "not_found" | "conflict";

/**
 * Queues a new generation only for a completed review owned by the caller.
 * The conditional INSERT makes concurrent regeneration requests mutually exclusive.
 */
export async function requestAnalysisRegeneration(
	database: D1Database,
	userId: string,
	analysisId: string,
): Promise<AnalysisRegenerationRequestResult> {
	const analysis = await database
		.prepare(
			`SELECT daily_analyses.status
			 FROM daily_analyses
			 INNER JOIN daily_reviews ON daily_reviews.id = daily_analyses.review_id
			 WHERE daily_analyses.id = ? AND daily_analyses.user_id = ?
			   AND daily_reviews.status = 'completed'
			 LIMIT 1`,
		)
		.bind(analysisId, userId)
		.first<{ status: string }>();

	if (!analysis) return "not_found";
	if (analysis.status !== "completed" && analysis.status !== "error") return "conflict";

	const generationId = crypto.randomUUID();
	const createdAt = new Date().toISOString();
	const result = await database
		.prepare(
			`INSERT INTO analysis_generations (id, analysis_id, requested_by, status, created_at)
			 SELECT ?, daily_analyses.id, 'user', 'pending', ?
			 FROM daily_analyses
			 INNER JOIN daily_reviews ON daily_reviews.id = daily_analyses.review_id
			 WHERE daily_analyses.id = ? AND daily_analyses.user_id = ?
			   AND daily_analyses.status IN ('completed', 'error')
			   AND daily_reviews.status = 'completed'
			   AND NOT EXISTS (
			     SELECT 1 FROM analysis_generations
			     WHERE analysis_generations.analysis_id = daily_analyses.id
			       AND analysis_generations.status IN ('pending', 'running')
			   )`,
		)
		.bind(generationId, createdAt, analysisId, userId)
		.run();

	return result.meta.changes === 1 ? "queued" : "conflict";
}

export async function generateDailyAnalysis(
	database: D1Database,
	ai: WorkersAiBinding,
	userId: string,
	analysisId: string,
): Promise<void> {
	const generation = await database
		.prepare("SELECT id FROM analysis_generations WHERE analysis_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1")
		.bind(analysisId)
		.first<{ id: string }>();
	if (!generation) return;

	const startedAt = new Date().toISOString();
	await database.batch([
		database.prepare("UPDATE daily_analyses SET status = 'generating', updated_at = ? WHERE id = ? AND user_id = ?")
			.bind(startedAt, analysisId, userId),
		database.prepare("UPDATE analysis_generations SET status = 'running', started_at = ? WHERE id = ?")
			.bind(startedAt, generation.id),
	]);

	try {
		// La fecha objetivo se obtiene de la relación persistida analysis -> review.
		// No confiamos en una fecha enviada por el cliente para construir el contexto.
		const targetReview = await database
			.prepare(
				`SELECT daily_reviews.id AS review_id, daily_reviews.review_date
				 FROM daily_analyses
				 INNER JOIN daily_reviews ON daily_reviews.id = daily_analyses.review_id
				 WHERE daily_analyses.id = ? AND daily_analyses.user_id = ?
				 LIMIT 1`,
			)
			.bind(analysisId, userId)
			.first<{ review_id: string; review_date: string }>();
		if (!targetReview) throw new Error("Analysis has no matching review");

		const reviewDate = targetReview.review_date;
		const fromDate = dateMinusDays(reviewDate, 6);
		const rows = await database
			.prepare(
				`SELECT daily_reviews.id AS review_id, daily_reviews.review_date,
				        questions.question_key, question_versions.wording,
				        answers.value_json, answers.detail
				 FROM daily_reviews
				 INNER JOIN answers ON answers.review_id = daily_reviews.id
				 INNER JOIN questions ON questions.id = answers.question_id
				 INNER JOIN question_versions ON question_versions.id = answers.question_version_id
				 WHERE daily_reviews.user_id = ?
				   AND daily_reviews.status = 'completed'
				   AND daily_reviews.review_date BETWEEN ? AND ?
				   AND (daily_reviews.id = ? OR daily_reviews.review_date < ?)
				 ORDER BY daily_reviews.review_date ASC, questions.position ASC`,
			)
			.bind(userId, fromDate, reviewDate, targetReview.review_id, reviewDate)
			.all<ContextAnswer>();

		const contextRows = rows.results ?? [];
		const contextReviewIds = [...new Set(contextRows.map((row) => row.review_id))];
		const currentAnswers = contextRows.filter((row) => row.review_id === targetReview.review_id);
		const meaningfulAnswers = currentAnswers.filter((row) => {
			const value = JSON.parse(row.value_json) as unknown;
			return (value !== null && value !== "") || Boolean(row.detail?.trim());
		});

		if (meaningfulAnswers.length < 2) {
			const finishedAt = new Date().toISOString();
			await database.batch([
				database.prepare("UPDATE daily_analyses SET status = 'insufficient_data', updated_at = ? WHERE id = ?")
					.bind(finishedAt, analysisId),
				database.prepare("UPDATE analysis_generations SET status = 'succeeded', finished_at = ? WHERE id = ?")
					.bind(finishedAt, generation.id),
			]);
			return;
		}

		const context = buildDailyAnalysisContext(contextRows, targetReview.review_id, reviewDate);
		const contextJson = JSON.stringify(context);
		const contextHash = await sha256(contextJson);
		const systemPrompt = [
			"Eres la voz reflexiva y editorial de Luma, un diario personal. Escribes como alguien que acompaña con sensibilidad y atención, no como un sistema que evalúa respuestas. Tu voz es cálida, cercana, íntima, serena y honesta; en español natural de España.",
			"El objetivo no es resumir un formulario, sino ayudar a la persona a volver a mirar su día, reconocer lo que ha vivido y encontrar sentido en los pequeños momentos. El texto debe sentirse escrito para una persona concreta, a partir de sus palabras, no como una plantilla intercambiable.",
			"Escribe con humanidad y sensibilidad emocional, sin sentimentalismo, dramatismo, frases grandilocuentes ni optimismo automático. Puedes transmitir afecto y reconocimiento con sencillez. Evita la voz clínica, distante, burocrática, de coach o de terapeuta.",
			"El campo headline es un título editorial de 3 a 9 palabras que condense la esencia emocional y concreta del día. Debe ser evocador, humano y personal; puede recoger un contraste, una emoción o un pequeño avance. No uses títulos administrativos, fechas ni fórmulas genéricas.",
			"El objeto JSON separa target_day de previous_days. target_date es la fecha persistida de la revisión que se analiza; respétala y no la confundas con la fecha de generación.",
			"Construye los hechos y el contenido del análisis exclusivamente a partir de target_day. previous_days sirve únicamente para comprender contexto temporal, continuidad o contraste cuando ayude a interpretar con prudencia; nunca atribuyas al día objetivo experiencias que solo aparecen en días anteriores.",
			"Lee target_day como un relato conjunto. Puedes relacionar respuestas de distintas preguntas cuando la conexión esté claramente respaldada por lo que la persona ha contado. No te limites a buscar una respuesta aislada para cada apartado: una emoción, un logro, una experiencia y su valoración pueden iluminarse entre sí.",
			"Asigna las respuestas por question_key: memory orienta best_moment, improvement orienta improvement y tomorrow orienta intention. Usa detail cuando answer sea null. Estas claves orientan la lectura, pero no impiden aprovechar otras respuestas relevantes del mismo día.",
			"Para overview, ofrece una mirada global del día que recoja su tono, sus contrastes y aquello que parece haber tenido importancia. No enumeres respuestas ni repitas el titular.",
			"Para best_moment, recupera aquello que la persona quiso recordar o el logro/momento significativo mejor respaldado por el conjunto de respuestas. Dale valor humano: explica brevemente por qué merece quedarse con la persona, sin inventar detalles ni convertir cualquier actividad en un gran acontecimiento.",
			"Para reflection, escribe la parte más personal y valiosa: una observación que ayude a la persona a mirar lo vivido desde otra perspectiva. Puedes señalar contrastes, esfuerzos, pequeños avances o necesidades que se desprendan de sus respuestas. Formula interpretaciones con prudencia, sin presentar suposiciones como certezas.",
			"Para improvement, menciona una dificultad, preocupación o cambio que la persona haya expresado y trátalo con comprensión, sin reproches ni consejos automáticos. Si no existe una dificultad expresada o una oportunidad clara respaldada por sus respuestas, deja el campo vacío.",
			"Para intention, reformula lo que la persona quiere hacer mañana con naturalidad y cercanía. Conserva su intención y su alcance: no añadas tareas, prioridades, plazos ni exigencias.",
			"No copies mecánicamente las respuestas ni las conviertas en una lista. Sintetiza con tus propias palabras, conservando expresiones personales cuando aporten emoción o significado.",
			"No inventes acontecimientos, emociones, motivos, relaciones, causas ni progresos. No diagnostiques ni hagas afirmaciones clínicas. Puedes interpretar, pero distingue con claridad lo que la persona ha contado de lo que solo podría ser una lectura posible.",
			"No fuerces que todos los apartados tengan contenido. Es mejor dejar vacío un campo que rellenarlo con generalidades; pero no confundas prudencia con frialdad: cuando las respuestas ofrecen señales suficientes, desarrolla una reflexión cálida y concreta en lugar de refugiarte en frases neutras.",
			"Evita expresiones impersonales como 'el día ha sido productivo' si puedes expresar de forma más cercana qué ha significado para la persona. Evita también elogios vacíos, moralejas, consejos genéricos y fórmulas repetidas.",
			"Redacta aproximadamente 150-210 palabras entre todos los campos, con espacio para desarrollar las ideas importantes sin repetirlas. Si hay poca información, sé más breve sin perder calidez.",
			"headline: título evocador; overview: mirada global y emocional; best_moment: momento que merece recordarse; reflection: interpretación personal, cálida y prudente; improvement: dificultad u oportunidad expresada; intention: intención para mañana.",
		].join(" ");
		const result = await ai.run(MODEL, {
			messages: [
				{ role: "system", content: systemPrompt },
				{ role: "user", content: "Analiza exclusivamente el día objetivo indicado en este contexto estructurado. Los días anteriores son solo referencia histórica y no deben mezclarse con el día objetivo.\n" + contextJson },
			],
			temperature: 0.55,
			max_tokens: 850,
			response_format: {
				type: "json_schema",
				json_schema: {
					type: "object",
					properties: {
						headline: { type: "string" },
						overview: { type: "string" },
						best_moment: { type: "string" },
						reflection: { type: "string" },
						improvement: { type: "string" },
						intention: { type: "string" },
					},
					required: ["headline", "overview", "best_moment", "reflection", "improvement", "intention"],
				},
			},
		});

		const analysis = parseModelResponse(result);
		const generatedAt = new Date().toISOString();
		const versionId = crypto.randomUUID();
		await database.batch([
			database.prepare(
				"INSERT INTO analysis_versions (id, analysis_id, version, content, provider, model, prompt_version, context_review_ids_json, context_hash, generated_at) VALUES (?, ?, COALESCE((SELECT MAX(version) + 1 FROM analysis_versions WHERE analysis_id = ?), 1), ?, 'cloudflare-workers-ai', ?, ?, ?, ?, ?)",
			).bind(
				versionId,
				analysisId,
				analysisId,
				JSON.stringify(analysis),
				MODEL,
				PROMPT_VERSION,
				JSON.stringify(contextReviewIds),
				contextHash,
				generatedAt,
			),
			database.prepare("UPDATE daily_analyses SET status = 'completed', updated_at = ? WHERE id = ?")
				.bind(generatedAt, analysisId),
			database.prepare("UPDATE analysis_generations SET status = 'succeeded', finished_at = ? WHERE id = ?")
				.bind(generatedAt, generation.id),
		]);
	} catch {
		const finishedAt = new Date().toISOString();
		await database.batch([
			database.prepare("UPDATE daily_analyses SET status = 'error', updated_at = ? WHERE id = ?")
				.bind(finishedAt, analysisId),
			database.prepare("UPDATE analysis_generations SET status = 'failed', finished_at = ?, error_code = 'generation_failed' WHERE id = ?")
				.bind(finishedAt, generation.id),
		]);
	}
}

export async function getAnalysis(
	database: D1Database,
	userId: string,
	analysisId: string,
): Promise<Record<string, unknown> | null> {
	return database
		.prepare(
			`SELECT daily_analyses.id, daily_analyses.status, daily_analyses.created_at,
			        daily_reviews.review_date, analysis_versions.content,
			        analysis_versions.generated_at
			 FROM daily_analyses
			 INNER JOIN daily_reviews ON daily_reviews.id = daily_analyses.review_id
			 LEFT JOIN analysis_versions ON analysis_versions.analysis_id = daily_analyses.id
			   AND analysis_versions.version = (
			     SELECT MAX(version) FROM analysis_versions WHERE analysis_id = daily_analyses.id
			   )
			 WHERE daily_analyses.id = ? AND daily_analyses.user_id = ?`,
		)
		.bind(analysisId, userId)
		.first<Record<string, unknown>>();
}


export async function getReviewForDate(
	database: D1Database,
	userId: string,
	date: string,
): Promise<{ reviewId: string; analysisId: string } | null> {
	return database
		.prepare(
			`SELECT daily_reviews.id AS reviewId, daily_analyses.id AS analysisId
			 FROM daily_reviews
			 INNER JOIN daily_analyses ON daily_analyses.review_id = daily_reviews.id
			 WHERE daily_reviews.user_id = ? AND daily_reviews.review_date = ?
			 LIMIT 1`,
		)
		.bind(userId, date)
		.first<{ reviewId: string; analysisId: string }>();
}


export interface ReviewSummaryAnswer {
  review_date: string;
  question_key: string;
  value_json: string;
}

export interface ReviewSummaryEntry {
  date: string;
  dayRating: number | null;
  energy: number | null;
  rest: number | null;
  socialTime: number | null;
  progress: number | null;
  selfCare: number | null;
  emotion: string | null;
  physicalActivity: string | null;
  learning: string | null;
  goals: string | null;
}

export async function getReviewSummary(database: D1Database, userId: string, fromDate: string, toDate: string) {
  const rows = await database.prepare(
    `SELECT daily_reviews.review_date AS review_date, questions.question_key, answers.value_json
     FROM daily_reviews
     INNER JOIN answers ON answers.review_id = daily_reviews.id
     INNER JOIN questions ON questions.id = answers.question_id
     WHERE daily_reviews.user_id = ? AND daily_reviews.status = 'completed'
       AND daily_reviews.review_date BETWEEN ? AND ?
       AND questions.question_key IN ('day-rating', 'energy', 'rest', 'social-time', 'progress', 'self-care', 'main-emotion', 'physical-activity', 'learning', 'goals')
     ORDER BY daily_reviews.review_date ASC`
  ).bind(userId, fromDate, toDate).all<ReviewSummaryAnswer>();
  const byDate = new Map<string, ReviewSummaryEntry>();
  for (const row of rows.results ?? []) {
    const entry = byDate.get(row.review_date) ?? {
      date: row.review_date, dayRating: null, energy: null, rest: null,
      socialTime: null, progress: null, selfCare: null, emotion: null,
      physicalActivity: null, learning: null, goals: null
    };
    const value = JSON.parse(row.value_json) as unknown;
    const numeric = typeof value === 'number' && Number.isFinite(value) ? value : null;
    switch (row.question_key) {
      case 'day-rating': entry.dayRating = numeric; break;
      case 'energy': entry.energy = numeric; break;
      case 'rest': entry.rest = numeric; break;
      case 'social-time': entry.socialTime = numeric; break;
      case 'progress': entry.progress = numeric; break;
      case 'self-care': entry.selfCare = numeric; break;
      case 'main-emotion': entry.emotion = typeof value === 'string' ? value : null; break;
      case 'physical-activity': entry.physicalActivity = typeof value === 'string' ? value : null; break;
      case 'learning': entry.learning = typeof value === 'string' ? value : null; break;
      case 'goals': entry.goals = typeof value === 'string' ? value : null; break;
    }
    byDate.set(row.review_date, entry);
  }
  return [...byDate.values()];
}

export interface ReviewHistoryEntry {
  reviewDate: string;
  analysisId: string;
  status: string;
  content: string | null;
}

export async function getReviewHistory(database: D1Database, userId: string, limit = 90): Promise<ReviewHistoryEntry[]> {
  const rows = await database.prepare(
    `SELECT daily_reviews.review_date AS reviewDate, daily_analyses.id AS analysisId,
            daily_analyses.status AS status, analysis_versions.content AS content
     FROM daily_reviews
     INNER JOIN daily_analyses ON daily_analyses.review_id = daily_reviews.id
     LEFT JOIN analysis_versions ON analysis_versions.analysis_id = daily_analyses.id
       AND analysis_versions.version = (
         SELECT MAX(version) FROM analysis_versions WHERE analysis_id = daily_analyses.id
       )
     WHERE daily_reviews.user_id = ? AND daily_reviews.status = 'completed'
     ORDER BY daily_reviews.review_date DESC
     LIMIT ?`
  ).bind(userId, limit).all<ReviewHistoryEntry>();
  return rows.results ?? [];
}


const WEEKLY_SUMMARY_PROMPT_VERSION = "weekly-home-summary-v2";

export interface WeeklyContextRow {
	review_id: string;
	review_date: string;
	question_key: string;
	wording: string;
	value_json: string;
	detail: string | null;
}

export function buildWeeklySummaryContext(
	rows: WeeklyContextRow[],
	weekStart: string,
	weekEnd: string,
) {
	const reviewIds = new Set(rows.map((row) => row.review_id));
	const reviews = rows.flatMap((row) => {
		const parsedAnswer = JSON.parse(row.value_json) as unknown;
		const answer = typeof parsedAnswer === "string" ? parsedAnswer.trim() : parsedAnswer;
		const detail = row.detail?.trim() || undefined;
		if ((answer === null || answer === "") && !detail) return [];
		return [{
			date: row.review_date,
			questionKey: row.question_key,
			question: row.wording,
			answer,
			...(detail ? { detail } : {}),
		}];
	});

	return {
		weekStart,
		weekEnd,
		daysRecorded: reviewIds.size,
		reviews,
	};
}

interface WeeklySummaryRecord {
	id: string;
	context_hash: string;
	prompt_version: string;
	status: "pending" | "generating" | "completed" | "error";
	content: string | null;
	generated_at: string | null;
	updated_at: string;
}

export interface WeeklySummaryResult {
	weekStart: string;
	weekEnd: string;
	status: "pending" | "generating" | "completed" | "error";
	content: string | null;
	generatedAt: string | null;
	isCurrent: boolean;
}

export async function requestWeeklySummary(
	database: D1Database,
	ai: WorkersAiBinding,
	userId: string,
	weekStart: string,
	weekEnd: string,
	context: ExecutionContext,
): Promise<WeeklySummaryResult> {
	const rowsResult = await database.prepare(
		`SELECT daily_reviews.id AS review_id, daily_reviews.review_date,
		        questions.question_key, question_versions.wording,
		        answers.value_json, answers.detail
		 FROM daily_reviews
		 INNER JOIN answers ON answers.review_id = daily_reviews.id
		 INNER JOIN questions ON questions.id = answers.question_id
		 INNER JOIN question_versions ON question_versions.id = answers.question_version_id
		 WHERE daily_reviews.user_id = ? AND daily_reviews.status = 'completed'
		   AND daily_reviews.review_date BETWEEN ? AND ?
		 ORDER BY daily_reviews.review_date ASC, questions.position ASC`
	).bind(userId, weekStart, weekEnd).all<WeeklyContextRow>();

	const rows = rowsResult.results ?? [];
	const weeklyContext = buildWeeklySummaryContext(rows, weekStart, weekEnd);
	const contextJson = JSON.stringify(weeklyContext);
	const contextHash = await sha256(WEEKLY_SUMMARY_PROMPT_VERSION + ":" + contextJson);
	const now = new Date().toISOString();

	let record = await database.prepare(
		"SELECT id, context_hash, prompt_version, status, content, generated_at, updated_at FROM weekly_summaries WHERE user_id = ? AND week_start = ?"
	).bind(userId, weekStart).first<WeeklySummaryRecord>();

	if (!record) {
		await database.prepare(
			"INSERT OR IGNORE INTO weekly_summaries (id, user_id, week_start, week_end, context_hash, prompt_version, status, content, generated_at, requested_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', NULL, NULL, ?, ?)"
		).bind(crypto.randomUUID(), userId, weekStart, weekEnd, contextHash, WEEKLY_SUMMARY_PROMPT_VERSION, now, now).run();
		record = await database.prepare(
			"SELECT id, context_hash, prompt_version, status, content, generated_at, updated_at FROM weekly_summaries WHERE user_id = ? AND week_start = ?"
		).bind(userId, weekStart).first<WeeklySummaryRecord>();
	} else if (record.context_hash !== contextHash && record.status !== "generating") {
		await database.prepare(
			"UPDATE weekly_summaries SET week_end = ?, context_hash = ?, prompt_version = ?, status = 'pending', requested_at = ?, updated_at = ? WHERE user_id = ? AND week_start = ? AND status != 'generating'"
		).bind(weekEnd, contextHash, WEEKLY_SUMMARY_PROMPT_VERSION, now, now, userId, weekStart).run();
		record = await database.prepare(
			"SELECT id, context_hash, prompt_version, status, content, generated_at, updated_at FROM weekly_summaries WHERE user_id = ? AND week_start = ?"
		).bind(userId, weekStart).first<WeeklySummaryRecord>();
	} else if (record.status === "error" && record.context_hash === contextHash) {
		const lastAttempt = Date.parse(record.updated_at);
		if (!Number.isFinite(lastAttempt) || Date.now() - lastAttempt >= 5 * 60 * 1000) {
			await database.prepare(
				"UPDATE weekly_summaries SET status = 'pending', requested_at = ?, updated_at = ? WHERE user_id = ? AND week_start = ? AND status = 'error' AND context_hash = ?"
			).bind(now, now, userId, weekStart, contextHash).run();
			record = await database.prepare(
				"SELECT id, context_hash, prompt_version, status, content, generated_at, updated_at FROM weekly_summaries WHERE user_id = ? AND week_start = ?"
			).bind(userId, weekStart).first<WeeklySummaryRecord>();
		}
	}

	if (record?.status === "pending" && record.context_hash === contextHash) {
		const claim = await database.prepare(
			"UPDATE weekly_summaries SET status = 'generating', updated_at = ? WHERE user_id = ? AND week_start = ? AND context_hash = ? AND status = 'pending'"
		).bind(now, userId, weekStart, contextHash).run();
		if (claim.meta.changes > 0) {
			context.waitUntil(generateWeeklySummary(database, ai, userId, weekStart, weekEnd, contextHash, contextJson));
			record = { ...record, status: "generating", updated_at: now };
		} else {
			record = await database.prepare(
				"SELECT id, context_hash, prompt_version, status, content, generated_at, updated_at FROM weekly_summaries WHERE user_id = ? AND week_start = ?"
			).bind(userId, weekStart).first<WeeklySummaryRecord>();
		}
	}

	return {
		weekStart,
		weekEnd,
		status: record?.status ?? "error",
		content: record?.content ?? null,
		generatedAt: record?.generated_at ?? null,
		isCurrent: record?.context_hash === contextHash && record?.status === "completed"
	};
}

async function generateWeeklySummary(
	database: D1Database,
	ai: WorkersAiBinding,
	userId: string,
	weekStart: string,
	weekEnd: string,
	contextHash: string,
	contextJson: string,
): Promise<void> {
	try {
		const parsedContext = JSON.parse(contextJson) as {
			daysRecorded: number;
			reviews: Array<{ date: string; questionKey: string; question: string; answer: unknown; detail?: string }>;
		};
		if (parsedContext.daysRecorded === 0) {
			await database.prepare(
				"UPDATE weekly_summaries SET status = 'completed', content = ?, generated_at = ?, updated_at = ? WHERE user_id = ? AND week_start = ? AND context_hash = ? AND status = 'generating'"
			).bind("Esta semana todavía no has registrado ningún día. Cuando quieras, aquí iremos recogiendo lo que vayas viviendo.", new Date().toISOString(), new Date().toISOString(), userId, weekStart, contextHash).run();
			return;
		}

		const systemPrompt = [
			"Eres la voz editorial de Luma, un diario personal cálido, sereno y honesto. Redactas un único texto breve para el inicio de la aplicación que ayude a la persona a entender cómo está transcurriendo su semana.",
			"Escribe en español natural de España, en segunda persona, con un tono humano, cercano y reflexivo. El resultado debe tener entre 70 y 120 palabras, en un solo párrafo, sin título, listas, viñetas, emojis ni recomendaciones genéricas.",
			"Utiliza exclusivamente los registros incluidos en el contexto. Integra de forma natural tanto las respuestas estructuradas como las narrativas: recuerdos (memory), mejoras expresadas (improvement), intenciones para mañana (tomorrow), notas adicionales (additional-notes), acontecimientos importantes (important-event), preocupaciones (worries) y cambios que la persona haría al repetir el día (repeat-day). Aprovecha también el detalle de respuestas como aprendizaje y objetivos cuando esté disponible.",
			"Empieza situando la semana según el número real de días registrados. Con un solo día, habla únicamente de ese día y deja claro que todavía es pronto para hablar de tendencias. Con dos o tres días, habla de primeras impresiones, nunca de patrones consolidados. Solo describe evolución o tendencias si hay suficientes registros que realmente las respalden.",
			"Cada respuesta narrativa pertenece a la fecha que aparece junto a ella: no mezcles acontecimientos, recuerdos, preocupaciones ni planes de días distintos. No atribuyas a una fecha algo registrado en otra. No inventes experiencias, motivos, relaciones, causas, estados emocionales ni progresos. No conviertas valores aislados en diagnósticos ni afirmes que una variable ha mejorado o empeorado sin comparación temporal válida.",
			"Da espacio a los recuerdos positivos y a los momentos que la persona ha querido conservar, sin convertirlos en elogios vacíos ni exagerar su importancia. Trata las preocupaciones y dificultades con tacto. Las intenciones y respuestas sobre repetir el día deben conservar su sentido original, sin transformarlas en compromisos ni reproches.",
			"Si faltan datos de un área, sencillamente no la menciones. Si hay pocos registros, prioriza una observación prudente sobre el momento actual y evita rellenar para alcanzar una extensión artificial.",
			"Devuelve exclusivamente un objeto JSON con una propiedad 'summary' de tipo string."
		].join(" ");

		const result = await ai.run(MODEL, {
			messages: [
				{ role: "system", content: systemPrompt },
				{ role: "user", content: "Semana del " + weekStart + " al " + weekEnd + ". Datos registrados en orden cronológico (JSON):\n" + contextJson }
			],
			temperature: 0.35,
			max_tokens: 260,
			response_format: {
				type: "json_schema",
				json_schema: {
					type: "object",
					properties: { summary: { type: "string" } },
					required: ["summary"]
				}
			}
		});

		const payload = result && typeof result === "object" ? result as Record<string, unknown> : {};
		const candidate = payload.response ?? payload.result ?? payload;
		const parsed = typeof candidate === "string" ? JSON.parse(candidate) : candidate;
		const summary = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>).summary : null;
		if (typeof summary !== "string" || summary.trim().length < 20 || summary.trim().length > 1200) {
			throw new Error("Invalid weekly summary response");
		}

		const generatedAt = new Date().toISOString();
		await database.prepare(
			"UPDATE weekly_summaries SET status = 'completed', content = ?, generated_at = ?, updated_at = ? WHERE user_id = ? AND week_start = ? AND context_hash = ? AND status = 'generating'"
		).bind(summary.trim(), generatedAt, generatedAt, userId, weekStart, contextHash).run();
	} catch {
		const failedAt = new Date().toISOString();
		await database.prepare(
			"UPDATE weekly_summaries SET status = 'error', updated_at = ? WHERE user_id = ? AND week_start = ? AND context_hash = ? AND status = 'generating'"
		).bind(failedAt, userId, weekStart, contextHash).run();
	}
}
