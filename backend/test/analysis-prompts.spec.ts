import { describe, expect, it } from "vitest";
import { DAILY_ANALYSIS_PROMPT_V6 } from "../src/modules/analysis/daily-analysis-prompt-v6";

describe("DAILY_ANALYSIS_PROMPT_V6", () => {
  const prompt = DAILY_ANALYSIS_PROMPT_V6;

  it("preserves the warm adult editorial voice", () => {
    expect(prompt).toContain("Eres la voz reflexiva y editorial de Luma, un diario personal.");
    expect(prompt).toContain("cálida, adulta, serena y honesta");
    expect(prompt).toContain("sin sentimentalismo, dramatismo");
  });

  it("defines the new single-look output contract and its length limits", () => {
    expect(prompt).toContain("exactamente tres campos: headline, notice y tomorrow");
    expect(prompt).toContain("headline: título breve de 2 a 5 palabras (máximo 60 caracteres)");
    expect(prompt).toContain("notice: «Lo que noto», 2 o 3 frases (máximo 600 caracteres)");
    expect(prompt).toContain("tomorrow: «Para mañana», como máximo 200 caracteres");
    expect(prompt).toContain("deja tomorrow como cadena vacía");
    expect(prompt).not.toContain("best_moment");
    expect(prompt).not.toContain("reflection");
    expect(prompt).not.toContain("overview");
    expect(prompt).not.toContain("intention:");
  });

  it("adds the anti-amplification and non-diagnostic rules", () => {
    expect(prompt).toContain("No amplifiques: conserva la intensidad que la persona ha expresado.");
    expect(prompt).toContain("Un mensaje pequeño pendiente no es un mensaje importante ni una inquietud");
    expect(prompt).toContain("un día normal se dice como un día normal");
    expect(prompt).toContain("No uses lenguaje clínico, de coach, de terapeuta ni diagnósticos.");
    expect(prompt).toContain("No diagnostiques.");
    expect(prompt).toContain("No fuerces una recomendación diaria.");
    expect(prompt).toContain("sin sentimentalismo, dramatismo, frases grandilocuentes, optimismo automático, culpa ni gamificación");
  });

  it("separates facts from interpretation and avoids repeating answers in order", () => {
    expect(prompt).toContain("no repitas las respuestas en orden");
    expect(prompt).toContain("Distingue con claridad lo que la persona ha contado (hecho) de lo que es una lectura posible (interpretación).");
    expect(prompt).toContain("Formula las interpretaciones con prudencia");
    expect(prompt).toContain("No inventes acontecimientos, emociones, motivos, relaciones, causas ni progresos.");
  });

  it("keeps the structured context rules and concrete detail guidance", () => {
    expect(prompt).toContain("Construye los hechos y el contenido del análisis exclusivamente a partir de target_day.");
    expect(prompt).toContain("nunca atribuyas al día objetivo experiencias que solo aparecen en días anteriores.");
    expect(prompt).toContain("Lee target_day como un relato conjunto");
    expect(prompt).toContain("utiliza detail como aclaración");
    expect(prompt).toContain("memory orienta aquello que la persona quiso recordar");
    expect(prompt).toContain("Si las respuestas son escasas o casi vacías");
  });
});
