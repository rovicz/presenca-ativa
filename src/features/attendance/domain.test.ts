import { describe, it, expect } from "vitest";
import { empty, metrics, generate, reconcile, type Subject } from "./domain";
const subject: Subject = {
  id: "1",
  name: "Teste",
  total: 80,
  limit: 20,
  certificateCounts: false,
  color: "#2952CC",
  slots: [
    { id: "a", day: 1, start: "19:00", end: "20:40", hours: 2, room: "" },
  ],
};
describe("frequência", () => {
  it("gera ocorrências determinísticas", () => {
    expect(
      generate(subject, { name: "x", start: "2026-08-03", end: "2026-08-10" }),
    ).toHaveLength(2);
  });
  it("não considera pendências ou atestado abonado", () => {
    const s = generate(subject, {
      name: "x",
      start: "2026-08-03",
      end: "2026-08-10",
    });
    s[0].status = "CERTIFICATE";
    expect(
      metrics(subject, s, 25, new Date("2026-09-01")).frequency,
    ).toBeNull();
  });
  it("consome horas-aula", () => {
    const s = generate(subject, {
      name: "x",
      start: "2026-08-03",
      end: "2026-08-10",
    });
    s[0].status = "ABSENT";
    expect(metrics(subject, s, 25, new Date("2026-09-01")).remaining).toBe(18);
  });
});
it("preserva registros ao regenerar ou remover um horário semanal", () => {
  const semester = { name: "Teste", start: "2026-08-03", end: "2026-08-10" };
  const sessions = generate(subject, semester);
  sessions[0].status = "PRESENT";
  sessions[0].history = ["ABSENT"];
  const data = { ...empty, semester, subjects: [subject], sessions };
  expect(reconcile(data).sessions[0]).toMatchObject(sessions[0]);
  expect(
    reconcile({ ...data, subjects: [{ ...subject, slots: [] }] }).sessions,
  ).toEqual([sessions[0]]);
});

it("não gera aulas para datas inválidas", () => {
  expect(
    generate(subject, { name: "", start: "inválida", end: "2026-08-10" }),
  ).toEqual([]);
});
