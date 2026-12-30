import { describe, expect, it } from "vitest";
import { WEEKLY_SUMMARY_SYSTEM_PROMPT } from "../src/modules/analysis/weekly-summary-prompt";

describe("WEEKLY_SUMMARY_SYSTEM_PROMPT", () => {
  const prompt = WEEKLY_SUMMARY_SYSTEM_PROMPT;

  it("keeps the warm adult editorial voice and the single-look JSON contract", () => {
    expect(prompt).toContain("Tu voz es cálida, adulta, serena y honesta");
    expect(prompt).toContain("No uses lenguaje clínico, de coach, de terapeuta ni diagnósticos.");
    expect(prompt).toContain("exactamente dos campos: summary y recommendation");
    expect(prompt).toContain("de 3 a 5 frases (entre 260 y 700 caracteres");
  });

  it("requires evidence by day and forbids causal claims and single-day patterns", () => {
    expect(prompt).toContain("Cada patrón que menciones debe citar su evidencia: qué días concretos");
    expect(prompt).toContain("qué se repite en ellos");
    expect(prompt).toContain("Un patrón sostenido por un solo día no se presenta como patrón.");
    expect(prompt).toContain("No afirmes causas ni relaciones causales");
  });

  it("bans scale figures, praises of averages and filler phrases", () => {
    expect(prompt).toContain("Prohibido recitar las cifras de las escalas");
    expect(prompt).toContain("los números son para Estadísticas");
    expect(prompt).toContain("un descanso medio no es «una buena noche de sueño»");
    expect(prompt).toContain("una energía baja no equivale a cansancio");
    expect(prompt).toContain("«equilibrio»");
    expect(prompt).toContain("«bajar el ritmo»");
    expect(prompt).toContain("«darte un respiro»");
    expect(prompt).toContain("«sin sobresaltos»");
    expect(prompt).toContain("«de esos que»");
    expect(prompt).toContain("«ritmo estable»");
  });

  it("keeps anti-amplification, fact/interpretation and date attribution rules", () => {
    expect(prompt).toContain("No amplifiques: conserva la intensidad que la persona ha expresado.");
    expect(prompt).toContain("Una mención de pasada no es un tema central ni una inquietud");
    expect(prompt).toContain("Distingue con claridad lo que la persona ha contado (hecho) de lo que es una lectura posible");
    expect(prompt).toContain("Formula las interpretaciones con prudencia");
    expect(prompt).toContain("No inventes acontecimientos, emociones, motivos, relaciones, causas ni progresos.");
    expect(prompt).toContain("Cada respuesta pertenece a la fecha que aparece junto a ella");
  });

  it("defines the single weekly recommendation with window, effort and linkage criteria", () => {
    expect(prompt).toContain("como máximo una recomendación, solo si el contexto indica recommendationAllowed: true");
    expect(prompt).toContain("de jueves a domingo, hacia mitad o final de semana");
    expect(prompt).toContain("si es false debe ser cadena vacía");
    expect(prompt).toContain("concreta y de bajo esfuerzo, ligada a la energía o a la intención");
    expect(prompt).toContain("Si no encaja ninguna, deja recommendation como cadena vacía: no se fuerza.");
    expect(prompt).toContain("No añadas recomendaciones dentro de summary.");
  });
});
