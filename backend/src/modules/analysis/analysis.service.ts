const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const PROMPT_VERSION = "daily-reflection-v1";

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

export async function generateDailyAnalysis(
	database: D1Database,
	ai: WorkersAiBinding,
	userId: string,
	analysisId: string,
	reviewDate: string,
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
				 ORDER BY daily_reviews.review_date ASC, questions.position ASC`,
			)
			.bind(userId, fromDate, reviewDate)
			.all<ContextAnswer>();

		const contextRows = rows.results ?? [];
		const contextReviewIds = [...new Set(contextRows.map((row) => row.review_id))];
		const currentAnswers = contextRows.filter((row) => row.review_date === reviewDate);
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

		const context = contextRows.map((row) => ({
			date: row.review_date,
			question: row.wording,
			answer: JSON.parse(row.value_json),
			detail: row.detail || undefined,
		}));
		const contextJson = JSON.stringify(context);
		const contextHash = await sha256(contextJson);
		const systemPrompt = [
			"Eres la voz reflexiva de Luma, un diario personal. Escribe en español natural de España, con cercanía, serenidad y honestidad.",
			"Analiza las respuestas del día y el contexto de los seis días anteriores si existe.",
			"No diagnostiques, no hagas afirmaciones clínicas, no inventes hechos ni atribuyas causas que las respuestas no demuestran.",
			"Distingue observaciones de hipótesis. No conviertas el diario en una lista de tareas ni uses tono de coach, terapeuta o chatbot.",
			"Evita frases genéricas, elogios vacíos, moralizar o repetir literalmente todas las respuestas.",
			"Devuelve un análisis breve de aproximadamente 120-180 palabras sumando todos los campos. Si un bloque no aporta valor o faltan datos, déjalo como cadena vacía.",
			"headline: titular breve. overview: mirada general. best_moment: lo mejor o momento significativo. reflection: reflexión basada en evidencias. improvement: oportunidad concreta y amable de mejora. intention: intención para mañana, solo si hay datos.",
		].join(" ");

		const result = await ai.run(MODEL, {
			messages: [
				{ role: "system", content: systemPrompt },
				{ role: "user", content: "Respuestas y contexto cronológico (JSON):\n" + contextJson },
			],
			temperature: 0.35,
			max_tokens: 700,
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
