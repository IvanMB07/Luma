import { getSessionUser } from "../auth/auth.service";
import {
	createCompletedReview,
	generateDailyAnalysis,
	getAnalysis,
	getReviewForDate,
	getReviewSummary,
	getReviewHistory,
	getReviewCalendar,
	getWeeklySummaryStatus,
	dismissWeeklyRecommendation,
	requestWeeklySummary,
	recoverStaleAnalysisGeneration,
	requestAnalysisRegeneration,
	type WorkersAiBinding,
} from "./analysis.service";

function json(body: unknown, status = 200, headers?: HeadersInit): Response {
	return Response.json(body, {
		status,
		headers: { "Cache-Control": "no-store", ...headers },
	});
}

function getWeekRange(date: string): { weekStart: string; weekEnd: string } {
	const monday = new Date(date + "T12:00:00.000Z");
	const day = monday.getUTCDay();
	monday.setUTCDate(monday.getUTCDate() - ((day + 6) % 7));
	const weekStart = monday.toISOString().slice(0, 10);
	const sunday = new Date(monday);
	sunday.setUTCDate(sunday.getUTCDate() + 6);
	return { weekStart, weekEnd: sunday.toISOString().slice(0, 10) };
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
	if (!request.headers.get("Content-Type")?.toLowerCase().includes("application/json")) return null;
	try {
		const body: unknown = await request.json();
		return body !== null && typeof body === "object" && !Array.isArray(body)
			? (body as Record<string, unknown>)
			: null;
	} catch {
		return null;
	}
}

export async function handleAnalysisRequest(
	request: Request,
	database: D1Database,
	ai: WorkersAiBinding,
	context: ExecutionContext,
): Promise<Response> {
	const url = new URL(request.url);
	const session = await getSessionUser(database, request, url);
	if (!session) return json({ error: "No hay una sesión activa." }, 401);

	if (url.pathname === "/api/settings/custom-emotions") {
		if (request.method === "GET") {
			const row = await database.prepare(
				"SELECT custom_emotions_json FROM user_settings WHERE user_id = ?",
			).bind(session.user.id).first<{ custom_emotions_json: string }>();
			let customEmotions: string[] = [];
			try {
				const parsed: unknown = JSON.parse(row?.custom_emotions_json ?? "[]");
				if (Array.isArray(parsed)) customEmotions = parsed.filter((item): item is string => typeof item === "string");
			} catch {
				customEmotions = [];
			}
			return json({ customEmotions }, 200, session.responseHeaders);
		}
		if (request.method !== "PUT") {
			return json({ error: "Method not allowed" }, 405, { Allow: "GET, PUT" });
		}
		const body = await readJson(request);
		if (!body || !Array.isArray(body.customEmotions) || body.customEmotions.length > 20 ||
			body.customEmotions.some((item) => typeof item !== "string" || !item.trim() || item.trim().length > 40)) {
			return json({ error: "La lista de emociones no es válida." }, 400, session.responseHeaders);
		}
		const customEmotions: string[] = [];
		const seen = new Set<string>();
		for (const item of body.customEmotions as string[]) {
			const emotion = item.trim();
			const key = emotion.toLocaleLowerCase("es-ES");
			if (!seen.has(key)) {
				seen.add(key);
				customEmotions.push(emotion);
			}
		}
		await database.prepare(
			"UPDATE user_settings SET custom_emotions_json = ?, updated_at = ? WHERE user_id = ?",
		).bind(JSON.stringify(customEmotions), new Date().toISOString(), session.user.id).run();
		return json({ customEmotions }, 200, session.responseHeaders);
	}

	if (url.pathname === "/api/reviews/weekly-summary/status") {
		if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, { Allow: "GET" });
		const date = url.searchParams.get("date");
		if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
			return json({ error: "La fecha del resumen no es válida." }, 400, session.responseHeaders);
		}
		const { weekStart, weekEnd } = getWeekRange(date);
		const expectedContextHash = url.searchParams.get("contextHash");
		if (expectedContextHash !== null && !/^[a-f0-9]{64}$/.test(expectedContextHash)) {
			return json({ error: "El contexto del resumen no es válido." }, 400, session.responseHeaders);
		}
		const weeklySummary = await getWeeklySummaryStatus(database, session.user.id, weekStart, weekEnd, expectedContextHash);
		return json(weeklySummary, 200, session.responseHeaders);
	}

	if (url.pathname === "/api/reviews/weekly-summary/dismiss") {
		if (request.method !== "POST") {
			return json({ error: "Method not allowed" }, 405, { Allow: "POST", ...session.responseHeaders });
		}
		const date = url.searchParams.get("date");
		if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
			return json({ error: "La fecha del resumen no es válida." }, 400, session.responseHeaders);
		}
		const { weekStart } = getWeekRange(date);
		const dismissed = await dismissWeeklyRecommendation(database, session.user.id, weekStart);
		return json({ dismissed }, 200, session.responseHeaders);
	}

	if (url.pathname === "/api/reviews/weekly-summary") {
		if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, { Allow: "GET" });
		const date = url.searchParams.get("date");
		if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
			return json({ error: "La fecha del resumen no es válida." }, 400, session.responseHeaders);
		}
		const { weekStart, weekEnd } = getWeekRange(date);
		const weeklySummary = await requestWeeklySummary(database, ai, session.user.id, weekStart, weekEnd, date, context);
		return json(weeklySummary, 200, session.responseHeaders);
	}

	if (url.pathname === "/api/reviews/summary") {
		if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, { Allow: "GET" });
		const date = url.searchParams.get("date");
		if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
			return json({ error: "La fecha del resumen no es válida." }, 400, session.responseHeaders);
		}
		const daysParam = url.searchParams.get("days");
		if (daysParam !== null) {
			const days = Number(daysParam);
			if (!/^\d+$/.test(daysParam) || days < 1 || days > 3650) {
				return json({ error: "El número de días del resumen no es válido." }, 400, session.responseHeaders);
			}
			const to = new Date(date + "T12:00:00.000Z");
			const from = new Date(to);
			from.setUTCDate(from.getUTCDate() - (days - 1));
			const fromDate = from.toISOString().slice(0, 10);
			const toDate = to.toISOString().slice(0, 10);
			const reviews = await getReviewSummary(database, session.user.id, fromDate, toDate);
			return json({ from: fromDate, to: toDate, reviews }, 200, session.responseHeaders);
		}
		const monday = new Date(date + "T12:00:00.000Z");
		const day = monday.getUTCDay();
		monday.setUTCDate(monday.getUTCDate() - ((day + 6) % 7));
		const fromDate = monday.toISOString().slice(0, 10);
		const sunday = new Date(monday);
		sunday.setUTCDate(sunday.getUTCDate() + 6);
		const toDate = sunday.toISOString().slice(0, 10);
		const reviews = await getReviewSummary(database, session.user.id, fromDate, toDate);
		return json({ from: fromDate, to: toDate, reviews }, 200, session.responseHeaders);
	}

	if (url.pathname === "/api/reviews/history/calendar") {
		if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, { Allow: "GET" });
		const month = url.searchParams.get("month");
		if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
			return json({ error: "El mes del historial no es válido." }, 400, session.responseHeaders);
		}
		const [yearText, monthText] = month.split("-");
		const year = Number(yearText);
		const monthNumber = Number(monthText);
		const nextYear = monthNumber === 12 ? year + 1 : year;
		const nextMonth = monthNumber === 12 ? 1 : monthNumber + 1;
		const fromDate = month + "-01";
		const toDateExclusive = String(nextYear).padStart(4, "0") + "-" + String(nextMonth).padStart(2, "0") + "-01";
		const entries = await getReviewCalendar(database, session.user.id, fromDate, toDateExclusive);
		return json(entries, 200, session.responseHeaders);
	}

	if (url.pathname === "/api/reviews/history") {
		if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, { Allow: "GET" });
		const entries = await getReviewHistory(database, session.user.id);
		return json(entries.map((entry) => {
			let content: unknown = null;
			if (typeof entry.content === "string") {
				try { content = JSON.parse(entry.content); } catch { content = null; }
			}
			return { ...entry, content, headline: content && typeof content === "object" && "headline" in content ? (content as { headline: string }).headline : null };
		}), 200, session.responseHeaders);
	}

	if (url.pathname === "/api/reviews/today") {
		if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, { Allow: "GET" });
		const date = url.searchParams.get("date");
		if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
			return json({ error: "La fecha de la revisión no es válida." }, 400, session.responseHeaders);
		}
		const review = await getReviewForDate(database, session.user.id, date);
		return json(review, 200, session.responseHeaders);
	}

	if (url.pathname === "/api/reviews") {
		if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, { Allow: "POST" });
		const body = await readJson(request);
		if (!body) return json({ error: "Se requiere un cuerpo JSON válido." }, 400);
		const result = await createCompletedReview(database, session.user.id, body.date, body.answers);
		if ("error" in result) return json({ error: result.error }, result.status, session.responseHeaders);

		if (!result.existing) {
			context.waitUntil(
				generateDailyAnalysis(database, ai, session.user.id, result.analysisId),
			);
		}
		return json(
			{
				reviewId: result.reviewId,
				analysisId: result.analysisId,
				status: result.existing ? "existing" : "pending",
			},
			result.existing ? 200 : 202,
			session.responseHeaders,
		);
	}

	const regenerateMatch = url.pathname.match(/^\/api\/analyses\/([a-f0-9-]{36})\/regenerate$/i);
	if (regenerateMatch) {
		if (request.method !== "POST") {
			return json({ error: "Method not allowed" }, 405, { Allow: "POST" });
		}
		const analysisId = regenerateMatch[1];
		const result = await requestAnalysisRegeneration(database, session.user.id, analysisId);
		if (result === "not_found") {
			return json({ error: "No se ha encontrado el análisis." }, 404, session.responseHeaders);
		}
		if (result === "conflict") {
			return json({ error: "El análisis no se puede regenerar en este momento o ya existe una generación en curso." }, 409, session.responseHeaders);
		}
		context.waitUntil(generateDailyAnalysis(database, ai, session.user.id, analysisId));
		return json({ analysisId, status: "pending" }, 202, session.responseHeaders);
	}

	const match = url.pathname.match(/^\/api\/analyses\/([a-f0-9-]{36})$/i);
	if (match) {
		if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, { Allow: "GET" });
		const recovered = await recoverStaleAnalysisGeneration(database, session.user.id, match[1]);
		if (recovered) {
			context.waitUntil(generateDailyAnalysis(database, ai, session.user.id, match[1]));
		}
		const analysis = await getAnalysis(database, session.user.id, match[1]);
		if (!analysis) return json({ error: "No se ha encontrado el análisis." }, 404, session.responseHeaders);
		let content: unknown = null;
		if (typeof analysis.content === "string") {
			try {
				content = JSON.parse(analysis.content);
			} catch {
				content = null;
			}
		}
		return json({ ...analysis, content }, 200, session.responseHeaders);
	}

	return json({ error: "Not found" }, 404);
}
