import { describe, expect, it } from "vitest";
import { WEEKLY_SUMMARY_SYSTEM_PROMPT } from "../src/modules/analysis/weekly-summary-prompt";

describe("WEEKLY_SUMMARY_SYSTEM_PROMPT", () => {
  it("does not force repetitive introductions based on the number of recorded days", () => {
    expect(WEEKLY_SUMMARY_SYSTEM_PROMPT).toContain("no sigas una fórmula fija");
    expect(WEEKLY_SUMMARY_SYSTEM_PROMPT).toContain("ni empieces anunciando cuántos días se han registrado");
    expect(WEEKLY_SUMMARY_SYSTEM_PROMPT).toContain("Con solo un día...");
    expect(WEEKLY_SUMMARY_SYSTEM_PROMPT).toContain("Con solo dos días...");
  });

  it("keeps caution about trends without requiring a standard disclaimer", () => {
    expect(WEEKLY_SUMMARY_SYSTEM_PROMPT).toContain("no hables de tendencias, evolución o patrones consolidados");
    expect(WEEKLY_SUMMARY_SYSTEM_PROMPT).toContain("La prudencia debe reflejarse en lo que afirmas");
  });

  it("allows length and structure to adapt to the available information", () => {
    expect(WEEKLY_SUMMARY_SYSTEM_PROMPT).toContain("Ajusta la extensión a la cantidad y riqueza de la información");
    expect(WEEKLY_SUMMARY_SYSTEM_PROMPT).toContain("no intentes mencionar todos los campos ni enumerar respuestas");
    expect(WEEKLY_SUMMARY_SYSTEM_PROMPT).toContain("Evita repetir una misma información");
  });

  it("preserves date attribution and evidence-based writing", () => {
    expect(WEEKLY_SUMMARY_SYSTEM_PROMPT).toContain("Cada respuesta narrativa pertenece a la fecha");
    expect(WEEKLY_SUMMARY_SYSTEM_PROMPT).toContain("No inventes experiencias, motivos, relaciones, causas");
  });
});
