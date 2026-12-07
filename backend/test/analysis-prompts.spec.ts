import { describe, expect, it } from "vitest";
import { DAILY_ANALYSIS_PROMPT_V5 } from "../src/modules/analysis/daily-analysis-prompt-v5";

describe("DAILY_ANALYSIS_PROMPT_V5", () => {
  const prompt = DAILY_ANALYSIS_PROMPT_V5;

  it("preserves the original warm editorial voice", () => {
    expect(prompt).toContain("Eres la voz reflexiva y editorial de Luma, un diario personal.");
    expect(prompt).toContain("cálida, cercana, íntima, serena y honesta");
    expect(prompt).toContain("no como una plantilla intercambiable");
  });

  it("keeps the original narrative guidance and output structure", () => {
    expect(prompt).toContain("Lee target_day como un relato conjunto.");
    expect(prompt).toContain("Para reflection, escribe la parte más personal y valiosa");
    expect(prompt).toContain("Redacta aproximadamente 150-210 palabras");
    for (const field of ["headline", "overview", "best_moment", "reflection", "improvement", "intention"]) {
      expect(prompt).toContain(field);
    }
  });

  it("keeps concrete details from every relevant answer without turning the reflection into a list", () => {
    expect(prompt).toContain("considera todas las respuestas de target_day");
    expect(prompt).toContain("Los campos detail aportan contexto aunque answer también tenga contenido");
    expect(prompt).toContain("No descartes un detalle concreto o una respuesta abierta");
    expect(prompt).toContain("Conserva nombres, actividades, obras o temas concretos");
    expect(prompt).toContain("No copies mecánicamente las respuestas ni las conviertas en una lista.");
  });

  describe("Static regression checks for headline editorial identity (prompt content only, not model behavior)", () => {
    it("defines the new editorial identity for headlines", () => {
      expect(prompt).toContain("título breve de 2 a 5 palabras");
      expect(prompt).toContain("lo más significativo y diferenciador del día");
      expect(prompt).toContain("Prioriza detalles concretos");
      expect(prompt).toContain("Evita fórmulas repetitivas como «Un día...»");
      expect(prompt).toContain("No inventes hechos, emociones ni experiencias");
      expect(prompt).toContain("No fuerces metáforas ni expresiones poéticas artificiales");
    });

    it("specifies fallback behavior for days with little narrative information", () => {
      expect(prompt).toContain("información narrativa es escasa");
      expect(prompt).toContain("título sencillo y natural basado únicamente en información respaldada por las respuestas");
      expect(prompt).toContain("valoración global");
      expect(prompt).toContain("emoción predominante");
      expect(prompt).toContain("actividades realmente mencionadas");
      expect(prompt).toContain("No intentes conseguir originalidad a costa de la fidelidad");
    });

    it("consolidates the headline definition in the JSON schema summary", () => {
      expect(prompt).toContain("headline: título breve (2-5 palabras) que capture lo más significativo y diferenciador del día, priorizando detalles concretos frente a lo genérico");
    });

    it("maintains consistency: no generic fallback formulas like 'Un día...' in the fallback guidance", () => {
      // The fallback guidance should not inadvertently suggest generic formulas
      const fallbackSection = prompt.slice(prompt.indexOf("información narrativa es escasa"));
      expect(fallbackSection).not.toContain("Un día");
    });
  });

  describe("Editorial intent documentation (not executable verification of model behavior)", () => {
    it("documents expected headline behavior: brevity preference", () => {
      // This test documents the editorial intent. It does NOT verify the model will comply.
      // Real verification requires integration tests with actual model outputs.
      expect(true).toBe(true); // Placeholder for intent documentation
    });

    it("documents expected headline behavior: concrete details over generic labels", () => {
      expect(true).toBe(true);
    });

    it("documents expected headline behavior: emotions as tone context, not literal requirement", () => {
      expect(true).toBe(true);
    });

    it("documents expected headline behavior: avoid repetitive formulas like 'Un día...'", () => {
      expect(true).toBe(true);
    });

    it("documents expected headline behavior: fidelity over forced originality on low-data days", () => {
      expect(true).toBe(true);
    });

    it("documents expected headline behavior: differentiation between similar days when details allow", () => {
      expect(true).toBe(true);
    });
  });
});
