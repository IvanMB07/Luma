import { describe, expect, it } from "vitest";
import { DAILY_ANALYSIS_PROMPT_V8 } from "../src/modules/analysis/daily-analysis-prompt-v8";

describe("DAILY_ANALYSIS_PROMPT_V8", () => {
  const prompt = DAILY_ANALYSIS_PROMPT_V8;

  it("preserves the warm adult editorial voice", () => {
    expect(prompt).toContain("Eres la voz reflexiva y editorial de Luma, un diario personal.");
    expect(prompt).toContain("cálida, adulta, serena y honesta");
    expect(prompt).toContain("sin sentimentalismo, dramatismo");
  });

  it("defines the single-look output contract and the tighter length limits", () => {
    expect(prompt).toContain("exactamente tres campos: headline, notice y tomorrow");
    expect(prompt).toContain("headline: título breve de 2 a 5 palabras (máximo 60 caracteres)");
    expect(prompt).toContain("notice: «Lo que noto», 3 o 4 frases con sustancia (entre 450 y 700 caracteres");
    expect(prompt).toContain("tomorrow: «Para mañana», una o dos frases completas (máximo 260 caracteres)");
    expect(prompt).toContain("deja tomorrow como cadena vacía");
    expect(prompt).not.toContain("best_moment");
    expect(prompt).not.toContain("reflection");
    expect(prompt).not.toContain("overview");
    expect(prompt).not.toContain("intention:");
  });

  it("bans scale figures, generic filler and form-like recitation", () => {
    expect(prompt).toContain("Prohibido recitar las cifras de las escalas");
    expect(prompt).toContain("los números son para Estadísticas");
    expect(prompt).toContain("nunca con la cifra");
    expect(prompt).toContain("conecta dos o tres cosas entre sí");
    expect(prompt).toContain("No recorras las respuestas en orden disfrazadas de prosa");
    expect(prompt).toContain("Una sola frase genérica no vale");
    expect(prompt).toContain("prohibidas «equilibrio», «bajar el ritmo», «darte un respiro»");
    expect(prompt).toContain("«sin grandes sobresaltos», «de esos que»");
    expect(prompt).toContain("Cada frase debe sostenerse solo con este día concreto");
  });

  it("keeps anti-amplification, non-diagnostic and fact/interpretation rules", () => {
    expect(prompt).toContain("No amplifiques: conserva la intensidad que la persona ha expresado.");
    expect(prompt).toContain("Un mensaje pequeño pendiente no es un mensaje importante ni una inquietud");
    expect(prompt).toContain("un día normal se dice como un día normal");
    expect(prompt).toContain("No uses lenguaje clínico, de coach, de terapeuta ni diagnósticos.");
    expect(prompt).toContain("No diagnostiques.");
    expect(prompt).toContain("Nada de consejo genérico de bienestar ni de recomendación diaria forzada.");
    expect(prompt).toContain("sin sentimentalismo, dramatismo, frases grandilocuentes, optimismo automático, culpa ni gamificación");
    expect(prompt).toContain("Distingue con claridad lo que la persona ha contado (hecho) de lo que es una lectura posible (interpretación).");
    expect(prompt).toContain("Formula las interpretaciones con prudencia");
    expect(prompt).toContain("No inventes acontecimientos, emociones, motivos, relaciones, causas ni progresos.");
    expect(prompt).toContain("una energía baja no equivale a cansancio");
  });

  it("keeps the structured context rules and concrete detail guidance", () => {
    expect(prompt).toContain("Construye los hechos y el contenido del análisis exclusivamente a partir de target_day.");
    expect(prompt).toContain("nunca atribuyas al día objetivo experiencias que solo aparecen en días anteriores.");
    expect(prompt).toContain("Lee target_day como un relato conjunto");
    expect(prompt).toContain("utiliza detail como aclaración");
    expect(prompt).toContain("memory orienta aquello que la persona quiso recordar");
    expect(prompt).toContain("Si las respuestas son escasas o casi vacías");
    expect(prompt).toContain("Nunca rellenes con generalidades ni consejos genéricos.");
  });
});
