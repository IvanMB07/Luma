import { describe, expect, it } from "vitest";
import { buildDailyAnalysisContext } from "../src/modules/analysis/analysis.service";

describe("buildDailyAnalysisContext", () => {
	const row = (
		review_id: string,
		review_date: string,
		wording: string,
		value: unknown,
		detail: string | null = null,
		question_key?: string,
	) => ({
		review_id,
		review_date,
		question_key: question_key ?? wording.toLowerCase().replace(/\s+/g, "-"),
		wording,
		value_json: JSON.stringify(value),
		detail,
	});

	it("separates the target review from historical reviews", () => {
		const context = buildDailyAnalysisContext(
			[
				row("review-yesterday", "2026-11-16", "Estado emocional", "cansado"),
				row("review-target", "2026-11-17", "Estado emocional", "tranquilo"),
				row("review-yesterday", "2026-11-16", "Logro", "Terminé una tarea"),
			],
			"review-target",
			"2026-11-17",
		);

		expect(context.target_date).toBe("2026-11-17");
		expect(context.target_review_id).toBe("review-target");
		expect(context.target_day).toEqual([
			{ question_key: "estado-emocional", question: "Estado emocional", answer: "tranquilo" },
		]);
		expect(context.previous_days).toEqual([
			{
				date: "2026-11-16",
				answers: [
					{ question_key: "estado-emocional", question: "Estado emocional", answer: "cansado" },
					{ question_key: "logro", question: "Logro", answer: "Terminé una tarea" },
				],
			},
		]);
	});

	it("uses the persisted review ID rather than the date to identify the target", () => {
		const context = buildDailyAnalysisContext(
			[
				row("target-review", "2026-11-17", "Respuesta principal", "objetivo"),
				row("other-review", "2026-11-17", "Respuesta del mismo día", "no debe entrar"),
				row("future-review", "2026-11-18", "Respuesta futura", "tampoco debe entrar"),
			],
			"target-review",
			"2026-11-17",
		);

		expect(context.target_day.map((answer) => answer.answer)).toEqual(["objetivo"]);
		expect(context.previous_days).toEqual([]);
	});

	it("preserves text details while omitting empty details", () => {
		const context = buildDailyAnalysisContext(
			[
				row("target-review", "2026-11-17", "Aprendizaje", null, "  He aprendido a descansar.  ", "memory"),
				row("target-review", "2026-11-17", "Energía", 4, "   "),
			],
			"target-review",
			"2026-11-17",
		);

		expect(context.target_day).toEqual([
			{ question_key: "memory", question: "Aprendizaje", answer: null, detail: "He aprendido a descansar." },
			{ question_key: "energía", question: "Energía", answer: 4 },
		]);
	});
	it("omits blank answers from the target and historical context but keeps details and numeric zero", () => {
		const context = buildDailyAnalysisContext(
			[
				row("target-review", "2026-11-17", "Texto vacío", "   "),
				row("target-review", "2026-11-17", "Respuesta con detalle", null, "  Algo importante  ", "important-event"),
				row("target-review", "2026-11-17", "Valor cero", 0),
				row("previous-review", "2026-11-16", "Nota vacía", ""),
				row("previous-review", "2026-11-16", "Preocupación", "   ", "  Me preocupa un examen  ", "worries"),
			],
			"target-review",
			"2026-11-17",
		);

		expect(context.target_day).toEqual([
			{ question_key: "important-event", question: "Respuesta con detalle", answer: null, detail: "Algo importante" },
			{ question_key: "valor-cero", question: "Valor cero", answer: 0 },
		]);
		expect(context.previous_days).toEqual([
			{
				date: "2026-11-16",
				answers: [
					{ question_key: "worries", question: "Preocupación", answer: "   ", detail: "Me preocupa un examen" },
				],
			},
		]);
	});

});
