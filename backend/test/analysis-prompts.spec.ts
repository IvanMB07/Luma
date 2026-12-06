import { describe, expect, it } from "vitest";
import { DAILY_ANALYSIS_PROMPT_V7 } from "../src/modules/analysis/analysis-prompts";

describe("DAILY_ANALYSIS_PROMPT_V7", () => {
    const prompt = DAILY_ANALYSIS_PROMPT_V7;

    it("exports a non-empty prompt", () => {
        expect(prompt).toBeTypeOf("string");
        expect(prompt.length).toBeGreaterThan(3000);
    });

    it("reads the complete target day as a coherent narrative", () => {
        expect(prompt).toContain("Lee las respuestas como un conjunto coherente");
        expect(prompt).toContain("considera todas las respuestas de target_day");
        expect(prompt).toContain("No limites cada apartado a una única pregunta predeterminada.");
        expect(prompt).toContain("No omitas una respuesta relevante");
    });

    it("uses details even when an answer is not null", () => {
        expect(prompt).toContain("Los campos detail son información contextual relevante incluso cuando answer también contiene un valor.");
        expect(prompt).toContain("Integra ambos cuando se complementen");
        expect(prompt).toContain("Si answer es null y existe detail");
    });

    it("considers open text and complementary answers", () => {
        expect(prompt).toContain("respuestas complementarias y notas adicionales");
        expect(prompt).toContain("respuestas abiertas y notas");
    });

    it("preserves strict temporal separation", () => {
        expect(prompt).toContain("target_day contiene exclusivamente las respuestas del día");
        expect(prompt).toContain("No atribuyas al día objetivo acontecimientos que aparecen únicamente en previous_days.");
        expect(prompt).toContain("No mezcles acontecimientos de distintos días");
        expect(prompt).toContain("No inventes fechas ni deduzcas cuándo ocurrió.");
    });

    it("allows best moment to emerge from any supported answer without fabrication", () => {
        expect(prompt).toContain("memory orienta best_moment, pero no es su única fuente posible.");
        expect(prompt).toContain("puedes seleccionar el momento más significativo");
        expect(prompt).toContain("No inventes un momento para rellenar best_moment.");
    });

    it("retains grounded limits for improvement and intention", () => {
        expect(prompt).toContain("No deduzcas problemas a partir de puntuaciones aisladas.");
        expect(prompt).toContain("sin convertir posibilidades en compromisos");
        expect(prompt).toContain("devuelve improvement como una cadena vacía.");
        expect(prompt).toContain("devuelve intention como una cadena vacía.");
    });

    it("keeps a warm, specific editorial voice and useful length", () => {
        expect(prompt).toContain("cálida y humana");
        expect(prompt).toContain("conexiones que estén respaldadas");
        expect(prompt).toContain("entre 150 y 210 palabras");
        expect(prompt).toContain("La reflexión debe sentirse específica de ese día");
    });

    it("requires all six fields in valid JSON only", () => {
        for (const field of ["headline", "overview", "best_moment", "reflection", "improvement", "intention"]) {
            expect(prompt).toContain(field);
        }
        expect(prompt).toContain("objeto JSON válido");
        expect(prompt).toContain("No incluyas Markdown, bloques de código, explicaciones ni texto fuera del JSON.");
    });
});
