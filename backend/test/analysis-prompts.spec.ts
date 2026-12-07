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
});
