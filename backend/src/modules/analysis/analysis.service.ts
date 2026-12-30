import { DAILY_ANALYSIS_PROMPT_V8 } from "./daily-analysis-prompt-v8";
import { WEEKLY_SUMMARY_SYSTEM_PROMPT } from "./weekly-summary-prompt";

const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const PROMPT_VERSION = "daily-reflection-v8-mirada";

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

export const DAILY_ANALYSIS_LIMITS = {
	headline: 60,
	notice: 700,
	tomorrow: 260,
} as const;

export interface DailyAnalysisContent {
	headline: string;
	notice: string;
	tomorrow: string;
	// Compatibilidad con la UI y las entradas antiguas de cinco secciones.
	overview: string;
	best_moment: string;
	reflection: string;
	improvement: string;
	intention: string;
}

const DAILY_ANALYSIS_FALLBACK = {
	headline: "Notas de tu día",
	notice: "Hoy has dejado constancia de tu día. No he podido preparar una mirada fiable, así que prefiero no añadir conclusiones.",
	tomorrow: "",
} as const;

interface ContextAnswer {
	review_id: string;
	review_date: string;
	question_key: string;
	wording: string;
	value_json: string;
	detail: string | null;
}

function hasMeaningfulAnswer(row: ContextAnswer): boolean {
	const value = JSON.parse(row.value_json) as unknown;
	const hasValue = typeof value === "string" ? value.trim().length > 0 : value !== null;
	return hasValue || Boolean(row.detail?.trim());
}

export function buildDailyAnalysisContext(
	rows: ContextAnswer[],
	targetReviewId: string,
	targetDate: string,
) {
	const serializeAnswer = (row: ContextAnswer) => {
		const value = JSON.parse(row.value_json) as unknown;
		return {
			question_key: row.question_key,
			question: row.wording,
			answer: typeof value === "string" ? value.trim() || null : value,
			...(row.detail?.trim() ? { detail: row.detail.trim() } : {}),
		};
	};
	const meaningfulRows = rows.filter(hasMeaningfulAnswer);
	const targetDay = meaningfulRows.filter((row) => row.review_id === targetReviewId);
	const previousDays = new Map<string, ReturnType<typeof serializeAnswer>[]>();
	for (const row of meaningfulRows) {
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

function normalizeAnalysisField(value: unknown, maxLength: number): string {
	if (typeof value !== "string") return "";
	const normalized = value.replace(/\s+/g, " ").trim();
	if (normalized.length <= maxLength) return normalized;
	const cutoff = normalized.slice(0, maxLength - 1);
	const lastSpace = cutoff.lastIndexOf(" ");
	const clipped = (lastSpace > Math.floor(maxLength * 0.6) ? cutoff.slice(0, lastSpace) : cutoff).trimEnd();
	return clipped + "…";
}

function buildDailyAnalysisContent(headline: string, notice: string, tomorrow: string): DailyAnalysisContent {
	return {
		headline,
		notice,
		tomorrow,
		overview: notice,
		best_moment: "",
		reflection: "",
		improvement: "",
		intention: tomorrow,
	};
}

function fallbackDailyAnalysis(): DailyAnalysisContent {
	return buildDailyAnalysisContent(
		DAILY_ANALYSIS_FALLBACK.headline,
		DAILY_ANALYSIS_FALLBACK.notice,
		DAILY_ANALYSIS_FALLBACK.tomorrow,
	);
}

export function parseDailyAnalysisResponse(result: unknown): DailyAnalysisContent {
	if (!result || typeof result !== "object") return fallbackDailyAnalysis();
	const payload = result as Record<string, unknown>;
	const candidate = payload.response ?? payload.result ?? payload;
	let parsed: unknown;
	try {
		parsed = typeof candidate === "string" ? JSON.parse(candidate) : candidate;
	} catch {
		return fallbackDailyAnalysis();
	}
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fallbackDailyAnalysis();
	const value = parsed as Record<string, unknown>;
	const headline =
		normalizeAnalysisField(value.headline, DAILY_ANALYSIS_LIMITS.headline) || DAILY_ANALYSIS_FALLBACK.headline;
	const notice =
		normalizeAnalysisField(value.notice, DAILY_ANALYSIS_LIMITS.notice) || DAILY_ANALYSIS_FALLBACK.notice;
	const tomorrow = normalizeAnalysisField(value.tomorrow, DAILY_ANALYSIS_LIMITS.tomorrow);
	return buildDailyAnalysisContent(headline, notice, tomorrow);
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

	const statements: D1PreparedStatement[] = [
		...answers.flatMap((answer, position) => [
			database.prepare(
				"INSERT OR IGNORE INTO questions (id, user_id, question_key, question_type, section, is_base, is_active, position, created_at, updated_at) VALUES (?, NULL, ?, ?, ?, ?, 1, ?, ?, ?)",
			).bind(
				answer.questionId,
				answer.questionId,
				answer.questionType,
				answer.section,
				answer.section === "complementary" ? 0 : 1,
				position,
				now,
				now,
			),
			database.prepare(
				"INSERT OR IGNORE INTO question_versions (id, question_id, version, wording, config_json, created_at) VALUES (?, ?, ?, ?, NULL, ?)",
			).bind(answer.questionId + ":v" + answer.questionVersion, answer.questionId, answer.questionVersion, answer.questionText, now),
		]),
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

	try {
		await database.batch(statements);
		return { reviewId, analysisId, existing: false };
	} catch (error) {
		// A concurrent submission may win the unique (user_id, review_date) constraint.
		// The D1 batch rolls back all question/review/answer writes; return that saved review.
		const concurrentExisting = await database
			.prepare(
				`SELECT daily_reviews.id AS review_id, daily_analyses.id AS analysis_id
				 FROM daily_reviews
				 INNER JOIN daily_analyses ON daily_analyses.review_id = daily_reviews.id
				 WHERE daily_reviews.user_id = ? AND daily_reviews.review_date = ?
				 LIMIT 1`,
			)
			.bind(userId, date)
			.first<{ review_id: string; analysis_id: string }>();
		if (concurrentExisting) {
			return {
				reviewId: concurrentExisting.review_id,
				analysisId: concurrentExisting.analysis_id,
				existing: true,
			};
		}
		throw error;
	}
}

/**
 * Requeues a generation whose lease has been running for at least ten minutes.
 * The guarded UPDATE is the atomic recovery decision; started_at is also used
 * as a fencing token so the previous worker cannot commit a late result.
 */
export async function recoverStaleAnalysisGeneration(
	database: D1Database,
	userId: string,
	analysisId: string,
): Promise<boolean> {
	const staleCutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString();
	const recovered = await database
		.prepare(
			`UPDATE analysis_generations
			 SET status = 'pending', started_at = NULL
			 WHERE id = (
			   SELECT analysis_generations.id
			   FROM analysis_generations
			   INNER JOIN daily_analyses ON daily_analyses.id = analysis_generations.analysis_id
			   INNER JOIN daily_reviews ON daily_reviews.id = daily_analyses.review_id
			   WHERE analysis_generations.analysis_id = ?
			     AND daily_analyses.user_id = ?
			     AND daily_reviews.status = 'completed'
			     AND analysis_generations.status = 'running'
			     AND analysis_generations.started_at IS NOT NULL
			     AND analysis_generations.started_at <= ?
			   ORDER BY analysis_generations.started_at ASC
			   LIMIT 1
			 )
			 AND status = 'running'
			 AND started_at IS NOT NULL
			 AND started_at <= ?
			 RETURNING id`,
		)
		.bind(analysisId, userId, staleCutoff, staleCutoff)
		.first<{ id: string }>();

	if (recovered) {
		await database
			.prepare("UPDATE daily_analyses SET status = 'pending', updated_at = ? WHERE id = ? AND user_id = ? AND status = 'generating'")
			.bind(new Date().toISOString(), analysisId, userId)
			.run();
		return true;
	}

	return false;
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
	if (await recoverStaleAnalysisGeneration(database, userId, analysisId)) return "queued";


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
	const startedAt = new Date().toISOString();
	const generation = await database
		.prepare(
			`UPDATE analysis_generations
			 SET status = 'running', started_at = ?
			 WHERE id = (
			   SELECT id FROM analysis_generations
			   WHERE analysis_id = ? AND status = 'pending'
			   ORDER BY created_at DESC
			   LIMIT 1
			 )
			 AND status = 'pending'
			 RETURNING id`,
		)
		.bind(startedAt, analysisId)
		.first<{ id: string }>();
	if (!generation) return;

	await database
		.prepare("UPDATE daily_analyses SET status = 'generating', updated_at = ? WHERE id = ? AND user_id = ?")
		.bind(startedAt, analysisId, userId)
		.run();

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

		const contextRows = (rows.results ?? []).filter(hasMeaningfulAnswer);
		const contextReviewIds = [...new Set(contextRows.map((row) => row.review_id))];
		const meaningfulAnswers = contextRows.filter((row) => row.review_id === targetReview.review_id);

		if (meaningfulAnswers.length < 2) {
			const finishedAt = new Date().toISOString();
			await database.batch([
				database.prepare(
					"UPDATE daily_analyses SET status = 'insufficient_data', updated_at = ? WHERE id = ? AND EXISTS (SELECT 1 FROM analysis_generations WHERE id = ? AND status = 'running' AND started_at = ?)",
				).bind(finishedAt, analysisId, generation.id, startedAt),
				database.prepare("UPDATE analysis_generations SET status = 'succeeded', finished_at = ? WHERE id = ? AND status = 'running' AND started_at = ?")
					.bind(finishedAt, generation.id, startedAt),
			]);
			return;
		}

		const context = buildDailyAnalysisContext(contextRows, targetReview.review_id, reviewDate);
		const contextJson = JSON.stringify(context)
			.replace(/bajar el ritmo/gi, "ir más despacio por la noche")
			.replace(/sin (grandes )?sobresaltos/gi, "sin grandes cosas")
			.replace(/equilibrio/gi, "calma");
		const contextHash = await sha256(contextJson);
		const systemPrompt = DAILY_ANALYSIS_PROMPT_V8;
		const result = await ai.run(MODEL, {
			messages: [
				{ role: "system", content: systemPrompt },
				{ role: "user", content: "Analiza exclusivamente el día objetivo indicado en este contexto estructurado. Los días anteriores son solo referencia histórica y no deben mezclarse con el día objetivo.\n" + contextJson },
			],
			temperature: 0.6,
			max_tokens: 450,
			response_format: {
				type: "json_schema",
				json_schema: {
					type: "object",
					properties: {
						headline: { type: "string" },
						notice: { type: "string" },
						tomorrow: { type: "string" },
					},
					required: ["headline", "notice", "tomorrow"],
				},
			},
		});

		let analysis = parseDailyAnalysisResponse(result);
		const banned = ["equilibrio", "bajar el ritmo", "darte un respiro", "sin grandes sobresaltos", "ritmo estable", "sobresaltos"];
		const score = (candidate: typeof analysis) => {
			const text = `${candidate.headline} ${candidate.notice} ${candidate.tomorrow}`.toLowerCase();
			let value = Math.min(candidate.notice.length, 650);
			if (candidate.notice.length < 380) value -= 250;
			for (const phrase of banned) if (text.includes(phrase)) value -= 300;
			if (/d[ií]a normal/i.test(candidate.headline)) value -= 200;
			return value;
		};
		for (let attempt = 0; attempt < 2 && meaningfulAnswers.length >= 6 && score(analysis) < 380; attempt++) {
			const retry = await ai.run(MODEL, {
				messages: [
					{ role: "system", content: systemPrompt },
					{
						role: "user",
						content:
							"Tu respuesta anterior se quedó corta o genérica. Reescríbela con más sustancia: notice de 3 o 4 frases y 450-700 caracteres conectando dos o tres detalles concretos del día, titular con un detalle concreto (nada de «día normal»), prohibidas las expresiones «bajar el ritmo», «equilibrio» y «ritmo estable» aunque la persona las haya escrito, y tomorrow como frase completa en segunda persona. Contexto:\n" +
							contextJson,
					},
				],
				temperature: 0.65,
				max_tokens: 450,
				response_format: {
					type: "json_schema",
					json_schema: {
						type: "object",
						properties: {
							headline: { type: "string" },
							notice: { type: "string" },
							tomorrow: { type: "string" },
						},
						required: ["headline", "notice", "tomorrow"],
					},
				},
			});
			const retried = parseDailyAnalysisResponse(retry);
			if (score(retried) > score(analysis)) analysis = retried;
		}
		const generatedAt = new Date().toISOString();
		const versionId = crypto.randomUUID();
		await database.batch([
			database.prepare(
				`INSERT INTO analysis_versions (id, analysis_id, version, content, provider, model, prompt_version, context_review_ids_json, context_hash, generated_at)
				 SELECT ?, ?, COALESCE((SELECT MAX(version) + 1 FROM analysis_versions WHERE analysis_id = ?), 1), ?, 'cloudflare-workers-ai', ?, ?, ?, ?, ?
				 WHERE EXISTS (SELECT 1 FROM analysis_generations WHERE id = ? AND status = 'running' AND started_at = ?)`,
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
				generation.id,
				startedAt,
			),
			database.prepare(
				"UPDATE daily_analyses SET status = 'completed', updated_at = ? WHERE id = ? AND EXISTS (SELECT 1 FROM analysis_generations WHERE id = ? AND status = 'running' AND started_at = ?)",
			).bind(generatedAt, analysisId, generation.id, startedAt),
			database.prepare("UPDATE analysis_generations SET status = 'succeeded', finished_at = ? WHERE id = ? AND status = 'running' AND started_at = ?")
				.bind(generatedAt, generation.id, startedAt),
		]);
	} catch {
		const finishedAt = new Date().toISOString();
		await database.batch([
			database.prepare(
				"UPDATE daily_analyses SET status = 'error', updated_at = ? WHERE id = ? AND EXISTS (SELECT 1 FROM analysis_generations WHERE id = ? AND status = 'running' AND started_at = ?)",
			).bind(finishedAt, analysisId, generation.id, startedAt),
			database.prepare("UPDATE analysis_generations SET status = 'failed', finished_at = ?, error_code = 'generation_failed' WHERE id = ? AND status = 'running' AND started_at = ?")
				.bind(finishedAt, generation.id, startedAt),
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
  question_version: number;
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
  memory: string | null;
}

export async function getReviewSummary(database: D1Database, userId: string, fromDate: string, toDate: string) {
  const rows = await database.prepare(
    `SELECT daily_reviews.review_date AS review_date, questions.question_key, answers.value_json, question_versions.version AS question_version
     FROM daily_reviews
     INNER JOIN answers ON answers.review_id = daily_reviews.id
     INNER JOIN questions ON questions.id = answers.question_id
     INNER JOIN question_versions ON question_versions.id = answers.question_version_id
     WHERE daily_reviews.user_id = ? AND daily_reviews.status = 'completed'
       AND daily_reviews.review_date BETWEEN ? AND ?
       AND questions.question_key IN ('day-rating', 'energy', 'rest', 'social-time', 'progress', 'self-care', 'main-emotion', 'physical-activity', 'learning', 'goals', 'memory')
     ORDER BY daily_reviews.review_date ASC`
  ).bind(userId, fromDate, toDate).all<ReviewSummaryAnswer>();
  const byDate = new Map<string, ReviewSummaryEntry>();
  for (const row of rows.results ?? []) {
    const entry = byDate.get(row.review_date) ?? {
      date: row.review_date, dayRating: null, energy: null, rest: null,
      socialTime: null, progress: null, selfCare: null, emotion: null,
      physicalActivity: null, learning: null, goals: null, memory: null
    };
    const value = JSON.parse(row.value_json) as unknown;
    const numeric = typeof value === 'number' && Number.isFinite(value) ? value : null;
    switch (row.question_key) {
      case 'day-rating': entry.dayRating = numeric; break;
      case 'energy': entry.energy = numeric; break;
      case 'rest': entry.rest = numeric; break;
      case 'social-time': entry.socialTime = numeric; break;
      case 'progress': entry.progress = numeric === null ? null : row.question_version < 2 ? numeric * 2 : numeric; break;
      case 'self-care': entry.selfCare = numeric; break;
      case 'main-emotion': entry.emotion = typeof value === 'string' ? value : null; break;
      case 'physical-activity': entry.physicalActivity = typeof value === 'string' ? value : null; break;
      case 'learning': entry.learning = typeof value === 'string' ? value : null; break;
      case 'goals': entry.goals = typeof value === 'string' ? value : null; break;
      case 'memory': entry.memory = typeof value === 'string' ? value : null; break;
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

export interface ReviewCalendarEntry {
  reviewDate: string;
  analysisId: string;
  status: string;
  headline: string | null;
}

export async function getReviewCalendar(
  database: D1Database,
  userId: string,
  fromDate: string,
  toDateExclusive: string,
): Promise<ReviewCalendarEntry[]> {
  const rows = await database.prepare(
    `SELECT daily_reviews.review_date AS reviewDate,
            daily_analyses.id AS analysisId,
            daily_analyses.status AS status,
            analysis_versions.content AS content
     FROM daily_reviews
     INNER JOIN daily_analyses ON daily_analyses.review_id = daily_reviews.id
     LEFT JOIN analysis_versions ON analysis_versions.analysis_id = daily_analyses.id
       AND analysis_versions.version = (
         SELECT MAX(version) FROM analysis_versions WHERE analysis_id = daily_analyses.id
       )
     WHERE daily_reviews.user_id = ?
       AND daily_reviews.status = 'completed'
       AND daily_reviews.review_date >= ?
       AND daily_reviews.review_date < ?
     ORDER BY daily_reviews.review_date ASC`
  ).bind(userId, fromDate, toDateExclusive).all<{
    reviewDate: string;
    analysisId: string;
    status: string;
    content: string | null;
  }>();

  return (rows.results ?? []).map((row) => {
    let headline: string | null = null;
    if (typeof row.content === "string") {
      try {
        const content = JSON.parse(row.content) as { headline?: unknown };
        if (typeof content.headline === "string") headline = content.headline;
      } catch {
        headline = null;
      }
    }
    return {
      reviewDate: row.reviewDate,
      analysisId: row.analysisId,
      status: row.status,
      headline,
    };
  });
}

export async function getReviewHistory(database: D1Database, userId: string): Promise<ReviewHistoryEntry[]> {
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
     ORDER BY daily_reviews.review_date DESC`
  ).bind(userId).all<ReviewHistoryEntry>();
  return rows.results ?? [];
}


export const WEEKLY_SUMMARY_PROMPT_VERSION = "weekly-home-summary-v4";
export const WEEKLY_SUMMARY_MIN_DAYS = 3;
export const WEEKLY_SUMMARY_LIMITS = {
	summary: 700,
	recommendation: 220,
} as const;
export const WEEKLY_SUMMARY_MIN_SCORE = 250;
export const WEEKLY_SUMMARY_FALLBACK =
	"Esta semana no he podido preparar una mirada fiable. Prefiero no inventar patrones.";

const WEEKLY_BANNED_PHRASES = [
	"equilibrio",
	"bajar el ritmo",
	"darte un respiro",
	"sin grandes sobresaltos",
	"sin sobresaltos",
	"de esos que",
	"ritmo estable",
	"buena noche de sueño",
	"buenas noches de sueño",
	"has dormido bien",
	"buen descanso",
] as const;

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"] as const;

function weekdayLabel(date: string): string {
	return WEEKDAYS[new Date(date + "T12:00:00.000Z").getUTCDay()];
}

// Criterio F8: la recomendación solo se permite de jueves a domingo (índice de
// día desde el lunes >= 3), hacia mitad y final de semana; nunca de lunes a miércoles.
export function isWeeklyRecommendationWindow(referenceDate: string): boolean {
	const day = new Date(referenceDate + "T12:00:00.000Z").getUTCDay();
	return (day + 6) % 7 >= 3;
}

export interface WeeklyContextRow {
	review_id: string;
	review_date: string;
	question_key: string;
	wording: string;
	value_json: string;
	detail: string | null;
}

export interface WeeklySummaryContent {
	summary: string;
	recommendation: string | null;
}

interface StoredWeeklyContent extends WeeklySummaryContent {
	recommendationDismissed: boolean;
}

export function buildWeeklySummaryContext(
	rows: WeeklyContextRow[],
	weekStart: string,
	weekEnd: string,
	referenceDate: string = weekEnd,
) {
	const reviewIds = new Set(rows.map((row) => row.review_id));
	const reviews = rows.flatMap((row) => {
		const parsedAnswer = JSON.parse(row.value_json) as unknown;
		const answer = typeof parsedAnswer === "string" ? parsedAnswer.trim() : parsedAnswer;
		const detail = row.detail?.trim() || undefined;
		if ((answer === null || answer === "") && !detail) return [];
		return [{
			date: row.review_date,
			weekday: weekdayLabel(row.review_date),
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
		recommendationAllowed: isWeeklyRecommendationWindow(referenceDate),
		reviews,
	};
}

function parseStoredWeeklyContent(raw: string | null | undefined): StoredWeeklyContent | null {
	if (typeof raw !== "string" || !raw.trim()) return null;
	const trimmed = raw.trim();
	try {
		const parsed = JSON.parse(trimmed) as unknown;
		if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
			const value = parsed as Record<string, unknown>;
			if (typeof value.summary === "string" && value.summary.trim()) {
				const recommendation =
					typeof value.recommendation === "string" && value.recommendation.trim()
						? normalizeAnalysisField(value.recommendation, WEEKLY_SUMMARY_LIMITS.recommendation)
						: null;
				return {
					summary: normalizeAnalysisField(value.summary, WEEKLY_SUMMARY_LIMITS.summary),
					recommendation,
					recommendationDismissed: value.recommendationDismissed === true,
				};
			}
		}
	} catch {
		// Contenido legado en texto plano anterior al contrato JSON.
	}
	return { summary: trimmed, recommendation: null, recommendationDismissed: false };
}

function parseWeeklySummaryCandidate(result: unknown): WeeklySummaryContent | null {
	if (!result || typeof result !== "object") return null;
	const payload = result as Record<string, unknown>;
	const raw = payload.response ?? payload.result ?? payload;
	let parsed: unknown = raw;
	if (typeof raw === "string") {
		try {
			parsed = JSON.parse(raw);
		} catch {
			return null;
		}
	}
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
	const value = parsed as Record<string, unknown>;
	const summary = normalizeAnalysisField(value.summary, WEEKLY_SUMMARY_LIMITS.summary);
	if (!summary) return null;
	const recommendation =
		typeof value.recommendation === "string"
			? normalizeAnalysisField(value.recommendation, WEEKLY_SUMMARY_LIMITS.recommendation)
			: "";
	return { summary, recommendation: recommendation || null };
}

export function parseWeeklySummaryResponse(
	result: unknown,
	options: { recommendationAllowed?: boolean; recommendationDismissed?: boolean } = {},
): WeeklySummaryContent {
	const candidate = parseWeeklySummaryCandidate(result);
	if (!candidate) return { summary: WEEKLY_SUMMARY_FALLBACK, recommendation: null };
	const recommendation =
		options.recommendationAllowed === false || options.recommendationDismissed
			? null
			: candidate.recommendation;
	return { summary: candidate.summary, recommendation };
}

function weeklyTextHasBannedPhrase(text: string): boolean {
	const lower = text.toLowerCase();
	return WEEKLY_BANNED_PHRASES.some((phrase) => lower.includes(phrase));
}

function weeklySummaryCitesEvidence(summary: string): boolean {
	return /\b(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b|\b\d{4}-\d{2}-\d{2}\b/i.test(summary);
}

export function scoreWeeklySummaryCandidate(
	candidate: WeeklySummaryContent,
	recommendationAllowed: boolean,
): number {
	const fullText = `${candidate.summary} ${candidate.recommendation ?? ""}`;
	let score = Math.min(candidate.summary.length, 650);
	if (candidate.summary.length < 220) score -= 300;
	if (!weeklySummaryCitesEvidence(candidate.summary)) score -= 250;
	if (weeklyTextHasBannedPhrase(fullText)) score -= 450;
	if (candidate.recommendation && !recommendationAllowed) score -= 400;
	if (candidate.recommendation && candidate.recommendation.length < 25) score -= 80;
	return score;
}

function sanitizeWeeklyContextJson(contextJson: string): string {
	return contextJson
		.replace(/bajar el ritmo/gi, "ir más despacio")
		.replace(/sin (grandes )?sobresaltos/gi, "sin grandes cosas")
		.replace(/equilibrio/gi, "calma");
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
	status: "pending" | "generating" | "completed" | "error" | "insufficient_data";
	content: string | null;
	recommendation: string | null;
	generatedAt: string | null;
	isCurrent: boolean;
	contextHash: string | null;
	daysRecorded: number;
	minDays: number;
}

export type WeeklySummaryStatusResult = WeeklySummaryResult;

function insufficientWeeklyResult(weekStart: string, weekEnd: string, daysRecorded: number): WeeklySummaryResult {
	return {
		weekStart,
		weekEnd,
		status: "insufficient_data",
		content: null,
		recommendation: null,
		generatedAt: null,
		isCurrent: false,
		contextHash: null,
		daysRecorded,
		minDays: WEEKLY_SUMMARY_MIN_DAYS,
	};
}

function toWeeklySummaryResult(
	weekStart: string,
	weekEnd: string,
	record: { status: WeeklySummaryRecord["status"]; content: string | null; generated_at: string | null; context_hash: string } | null,
	contextHash: string | null,
	daysRecorded: number,
): WeeklySummaryResult {
	const stored = parseStoredWeeklyContent(record?.content);
	return {
		weekStart,
		weekEnd,
		status: record?.status ?? "pending",
		content: stored?.summary ?? null,
		recommendation: stored && !stored.recommendationDismissed ? stored.recommendation : null,
		generatedAt: record?.generated_at ?? null,
		isCurrent: Boolean(record && contextHash && record.context_hash === contextHash && record.status === "completed"),
		contextHash: record?.context_hash ?? null,
		daysRecorded,
		minDays: WEEKLY_SUMMARY_MIN_DAYS,
	};
}

async function countWeeklyRecordedDays(
	database: D1Database,
	userId: string,
	weekStart: string,
	weekEnd: string,
): Promise<number> {
	const row = await database.prepare(
		"SELECT COUNT(*) AS total FROM daily_reviews WHERE user_id = ? AND status = 'completed' AND review_date BETWEEN ? AND ?"
	).bind(userId, weekStart, weekEnd).first<{ total: number }>();
	return row?.total ?? 0;
}

export async function getWeeklySummaryStatus(
	database: D1Database,
	userId: string,
	weekStart: string,
	weekEnd: string,
	expectedContextHash: string | null,
): Promise<WeeklySummaryStatusResult> {
	const daysRecorded = await countWeeklyRecordedDays(database, userId, weekStart, weekEnd);
	if (daysRecorded < WEEKLY_SUMMARY_MIN_DAYS) {
		return insufficientWeeklyResult(weekStart, weekEnd, daysRecorded);
	}
	const record = await database.prepare(
		"SELECT status, content, generated_at, context_hash FROM weekly_summaries WHERE user_id = ? AND week_start = ?"
	).bind(userId, weekStart).first<Pick<WeeklySummaryRecord, "status" | "content" | "generated_at" | "context_hash">>();

	return toWeeklySummaryResult(weekStart, weekEnd, record ?? null, expectedContextHash, daysRecorded);
}

export async function dismissWeeklyRecommendation(
	database: D1Database,
	userId: string,
	weekStart: string,
): Promise<boolean> {
	const record = await database.prepare(
		"SELECT content FROM weekly_summaries WHERE user_id = ? AND week_start = ? AND status = 'completed'"
	).bind(userId, weekStart).first<{ content: string | null }>();
	const stored = parseStoredWeeklyContent(record?.content);
	if (!stored) return false;
	if (stored.recommendationDismissed) return true;
	if (!stored.recommendation) return false;
	const dismissed: StoredWeeklyContent = {
		summary: stored.summary,
		recommendation: null,
		recommendationDismissed: true,
	};
	await database.prepare(
		"UPDATE weekly_summaries SET content = ?, updated_at = ? WHERE user_id = ? AND week_start = ? AND status = 'completed'"
	).bind(JSON.stringify(dismissed), new Date().toISOString(), userId, weekStart).run();
	return true;
}

export async function requestWeeklySummary(
	database: D1Database,
	ai: WorkersAiBinding,
	userId: string,
	weekStart: string,
	weekEnd: string,
	referenceDate: string,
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
	const weeklyContext = buildWeeklySummaryContext(rows, weekStart, weekEnd, referenceDate);
	const daysRecorded = weeklyContext.daysRecorded;
	if (daysRecorded < WEEKLY_SUMMARY_MIN_DAYS) {
		return insufficientWeeklyResult(weekStart, weekEnd, daysRecorded);
	}
	const contextJson = sanitizeWeeklyContextJson(JSON.stringify(weeklyContext));
	const contextHash = await sha256(WEEKLY_SUMMARY_PROMPT_VERSION + ":" + contextJson);
	const now = new Date().toISOString();

	let record = await database.prepare(
		"SELECT id, context_hash, prompt_version, status, content, generated_at, updated_at FROM weekly_summaries WHERE user_id = ? AND week_start = ?"
	).bind(userId, weekStart).first<WeeklySummaryRecord>();

	// Recover a generation that likely exceeded waitUntil's execution window or was interrupted.
	// updated_at acts as a lease token so an older worker cannot overwrite a newer attempt.
	if (record?.status === "generating") {
		const lastStartedAt = Date.parse(record.updated_at);
		if (Number.isFinite(lastStartedAt) && Date.now() - lastStartedAt >= 2 * 60 * 1000) {
			await database.prepare(
				"UPDATE weekly_summaries SET status = 'pending', updated_at = ? WHERE user_id = ? AND week_start = ? AND status = 'generating' AND updated_at = ?"
			).bind(now, userId, weekStart, record.updated_at).run();
			record = await database.prepare(
				"SELECT id, context_hash, prompt_version, status, content, generated_at, updated_at FROM weekly_summaries WHERE user_id = ? AND week_start = ?"
			).bind(userId, weekStart).first<WeeklySummaryRecord>();
		}
	}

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
		const recommendationDismissed =
			parseStoredWeeklyContent(record.content)?.recommendationDismissed ?? false;
		const claim = await database.prepare(
			"UPDATE weekly_summaries SET status = 'generating', updated_at = ? WHERE user_id = ? AND week_start = ? AND context_hash = ? AND status = 'pending'"
		).bind(now, userId, weekStart, contextHash).run();
		if (claim.meta.changes > 0) {
			context.waitUntil(
				generateWeeklySummary(
					database,
					ai,
					userId,
					weekStart,
					weekEnd,
					contextHash,
					contextJson,
					now,
					recommendationDismissed,
				),
			);
			record = { ...record, status: "generating", updated_at: now };
		} else {
			record = await database.prepare(
				"SELECT id, context_hash, prompt_version, status, content, generated_at, updated_at FROM weekly_summaries WHERE user_id = ? AND week_start = ?"
			).bind(userId, weekStart).first<WeeklySummaryRecord>();
		}
	}

	const stored = parseStoredWeeklyContent(record?.content);
	return {
		weekStart,
		weekEnd,
		status: record?.status ?? "error",
		content: stored?.summary ?? null,
		recommendation: stored && !stored.recommendationDismissed ? stored.recommendation : null,
		generatedAt: record?.generated_at ?? null,
		isCurrent: Boolean(record && record.context_hash === contextHash && record.status === "completed"),
		contextHash: record?.context_hash ?? null,
		daysRecorded,
		minDays: WEEKLY_SUMMARY_MIN_DAYS,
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
	generationStartedAt: string,
	recommendationDismissed: boolean,
): Promise<void> {
	try {
		const parsedContext = JSON.parse(contextJson) as {
			daysRecorded: number;
			recommendationAllowed?: boolean;
			reviews: Array<{ date: string; weekday?: string; questionKey: string; question: string; answer: unknown; detail?: string }>;
		};
		const recommendationAllowed =
			parsedContext.recommendationAllowed === true && !recommendationDismissed;
		const modelContextJson = JSON.stringify({ ...parsedContext, recommendationAllowed });
		const systemPrompt = WEEKLY_SUMMARY_SYSTEM_PROMPT;
		const responseFormat = {
			type: "json_schema",
			json_schema: {
				type: "object",
				properties: {
					summary: { type: "string" },
					recommendation: { type: "string" },
				},
				required: ["summary", "recommendation"],
			},
		};

		let best: WeeklySummaryContent | null = null;
		let bestScore = Number.NEGATIVE_INFINITY;
		const consider = (raw: unknown) => {
			const candidate = parseWeeklySummaryCandidate(raw);
			if (!candidate) return;
			const normalized: WeeklySummaryContent = {
				summary: candidate.summary,
				recommendation:
					recommendationAllowed && !recommendationDismissed ? candidate.recommendation : null,
			};
			const candidateScore = scoreWeeklySummaryCandidate(
				normalized,
				recommendationAllowed && !recommendationDismissed,
			);
			if (candidateScore > bestScore) {
				best = normalized;
				bestScore = candidateScore;
			}
		};

		const result = await ai.run(MODEL, {
			messages: [
				{ role: "system", content: systemPrompt },
				{
					role: "user",
					content:
						"Semana del " + weekStart + " al " + weekEnd +
						". Datos registrados en orden cronológico (JSON). Respeta recommendationAllowed: si es false, recommendation debe ser cadena vacía.\n" +
						modelContextJson,
				},
			],
			temperature: 0.35,
			max_tokens: 500,
			response_format: responseFormat,
		});
		consider(result);

		for (let attempt = 0; attempt < 2 && (best === null || bestScore < WEEKLY_SUMMARY_MIN_SCORE); attempt++) {
			const retry = await ai.run(MODEL, {
				messages: [
					{ role: "system", content: systemPrompt },
					{
						role: "user",
						content:
							"Tu respuesta anterior se quedó corta, genérica o incluyó alguna expresión prohibida. Reescríbela con 3 o 5 frases (260-700 caracteres), citando días concretos y lo que se repite en ellos, sin afirmar causas, sin cifras de escalas y sin las expresiones «equilibrio», «bajar el ritmo», «darte un respiro» ni «sin sobresaltos». Mantén recommendation vacía si recommendationAllowed es false o si no encaja una recomendación concreta de bajo esfuerzo. Contexto:\n" +
							modelContextJson,
					},
				],
				temperature: 0.55,
				max_tokens: 500,
				response_format: responseFormat,
			});
			consider(retry);
		}

		const bestCandidate = best as WeeklySummaryContent | null;
		const validBest =
			bestCandidate &&
			!weeklyTextHasBannedPhrase(`${bestCandidate.summary} ${bestCandidate.recommendation ?? ""}`) &&
			weeklySummaryCitesEvidence(bestCandidate.summary)
				? bestCandidate
				: null;
		const selected: WeeklySummaryContent = validBest ?? {
			summary: WEEKLY_SUMMARY_FALLBACK,
			recommendation: null,
		};
		const stored: StoredWeeklyContent = {
			summary: selected.summary,
			recommendation: recommendationDismissed ? null : selected.recommendation,
			recommendationDismissed,
		};

		const generatedAt = new Date().toISOString();
		await database.prepare(
			"UPDATE weekly_summaries SET status = 'completed', content = ?, generated_at = ?, updated_at = ? WHERE user_id = ? AND week_start = ? AND context_hash = ? AND status = 'generating' AND updated_at = ?"
		).bind(JSON.stringify(stored), generatedAt, generatedAt, userId, weekStart, contextHash, generationStartedAt).run();
	} catch {
		const failedAt = new Date().toISOString();
		await database.prepare(
			"UPDATE weekly_summaries SET status = 'error', updated_at = ? WHERE user_id = ? AND week_start = ? AND context_hash = ? AND status = 'generating' AND updated_at = ?"
		).bind(failedAt, userId, weekStart, contextHash, generationStartedAt).run();
	}
}
