
import { describe, expect, it } from "vitest";
import { DAILY_ANALYSIS_PROMPT_V6 } from "../src/modules/analysis/analysis-prompts";

describe("DAILY_ANALYSIS_PROMPT_V6", () => {
    const prompt = DAILY_ANALYSIS_PROMPT_V6;

    it("exports a non-empty prompt", () => {
        expect(prompt).toBeTypeOf("string");
        expect(prompt.length).toBeGreaterThan(1000);
    });

    it("defines the target day as the exclusive source of daily events", () => {
        expect(prompt).toContain("target_date, target_day y previous_days");
        expect(prompt).toContain(
            "Construye el análisis a partir de target_day."
        );
        expect(prompt).toContain(
            "No atribuyas al día objetivo acontecimientos que aparecen únicamente en previous_days."
        );
        expect(prompt).toContain(
            "No mezcles acontecimientos de distintos días, aunque estén relacionados."
        );
    });

    it("preserves explicit temporal references", () => {
        expect(prompt).toContain(
            "Respeta las referencias temporales expresadas por la persona"
        );
        expect(prompt).toContain(
            "no lo presentes como un acontecimiento de ese día."
        );
        expect(prompt).toContain(
            "No inventes una fecha ni deduzcas cuándo ocurrió."
        );
    });

    it("prohibits unsupported assumptions and invented emotions", () => {
        expect(prompt).toContain(
            "No inventes emociones, motivaciones, preocupaciones, aprendizajes, relaciones causales ni significados personales."
        );
        expect(prompt).toContain(
            "No completes información ausente mediante suposiciones."
        );
        expect(prompt).toContain(
            "Exprésalas con prudencia."
        );
    });

    it("maps memory, improvement and tomorrow to their intended fields", () => {
        expect(prompt).toContain(
            "memory orienta el contenido de best_moment."
        );
        expect(prompt).toContain(
            "improvement orienta el contenido de improvement."
        );
        expect(prompt).toContain(
            "tomorrow orienta el contenido de intention."
        );
    });

    it("allows empty fields when there is insufficient information", () => {
        expect(prompt).toContain(
            "devuelve improvement como una cadena vacía."
        );
        expect(prompt).toContain(
            "devuelve intention como una cadena vacía."
        );
        expect(prompt).toContain(
            "Puede ser una cadena vacía si no hay una reflexión suficientemente respaldada."
        );
        expect(prompt).toContain(
            "utiliza una cadena vacía en lugar de inventar contenido."
        );
    });

    it("defines all six output fields", () => {
        const fields = [
            "headline",
            "overview",
            "best_moment",
            "reflection",
            "improvement",
            "intention",
        ];

        for (const field of fields) {
            expect(prompt).toContain(field);
        }
    });

    it("requires a valid JSON response without additional text", () => {
        expect(prompt).toContain(
            "Devuelve exclusivamente un objeto JSON válido"
        );
        expect(prompt).toContain(
            "No incluyas Markdown, bloques de código, explicaciones ni texto fuera del JSON."
        );
    });

    it("prioritizes natural and concise writing", () => {
        expect(prompt).toContain(
            "No conviertas cada día en una lección, un logro o una oportunidad de crecimiento."
        );
        expect(prompt).toContain(
            "Evita repetir la misma información en overview, best_moment y reflection."
        );
        expect(prompt).toContain(
            "entre 90 y 150 palabras."
        );
    });

    it("explicitly rejects generic and exaggerated expressions", () => {
        expect(prompt).toContain(
            "No utilices elogios genéricos ni atribuyas cualidades personales a partir de un único acontecimiento."
        );
        expect(prompt).toContain(
            "No fuerces una reflexión profunda cuando las respuestas solo describen un día sencillo."
        );
    });
});
