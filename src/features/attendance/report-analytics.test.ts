import { describe, expect, it } from "vitest";
import { type Session, type Subject } from "./domain";
import {
  buildSessionsCsv,
  buildSubjectSummaryCsv,
  computeDistributionData,
  computeReportKpis,
  computeSubjectReportRows,
  computeTimelineSeries,
  filterReportSessions,
  resolvePeriodPreset,
} from "./report-analytics";

const subjectA: Subject = {
  id: "sub-a",
  name: "Cálculo II",
  total: 80,
  limit: 20,
  certificateCounts: false,
  color: "#2952CC",
  slots: [],
};

const subjectB: Subject = {
  id: "sub-b",
  name: "Estrutura de Dados",
  total: 60,
  limit: 10,
  certificateCounts: true,
  color: "#0F766E",
  slots: [],
};

const now = new Date("2026-09-20T22:00:00");

const sampleSessions: Session[] = [
  {
    id: "1",
    subjectId: "sub-a",
    date: "2026-08-03",
    start: "19:00",
    end: "20:40",
    hours: 2,
    room: "A-101",
    status: "PRESENT",
  },
  {
    id: "2",
    subjectId: "sub-a",
    date: "2026-08-10",
    start: "19:00",
    end: "20:40",
    hours: 2,
    room: "A-101",
    status: "ABSENT",
  },
  {
    id: "3",
    subjectId: "sub-a",
    date: "2026-08-17",
    start: "19:00",
    end: "20:40",
    hours: 2,
    room: "A-101",
    status: "CERTIFICATE",
  },
  {
    id: "4",
    subjectId: "sub-a",
    date: "2026-09-14",
    start: "19:00",
    end: "20:40",
    hours: 2,
    room: "A-101",
  }, // pending ended
  {
    id: "5",
    subjectId: "sub-a",
    date: "2026-10-05",
    start: "19:00",
    end: "20:40",
    hours: 2,
    room: "A-101",
  }, // upcoming future
  {
    id: "6",
    subjectId: "sub-b",
    date: "2026-08-04",
    start: "19:00",
    end: "22:00",
    hours: 4,
    room: "Lab 2",
    status: "ABSENT",
  },
  {
    id: "7",
    subjectId: "sub-b",
    date: "2026-09-01",
    start: "19:00",
    end: "22:00",
    hours: 4,
    room: "Lab 2",
    status: "CERTIFICATE", // counts as absent because certificateCounts=true
  },
  {
    id: "8",
    subjectId: "sub-b",
    date: "2026-09-08",
    start: "19:00",
    end: "22:00",
    hours: 4,
    room: "Lab 2",
    status: "PRESENT",
  },
  {
    id: "9",
    subjectId: "sub-b",
    date: "2026-09-15",
    start: "19:00",
    end: "22:00",
    hours: 4,
    room: "Lab 2",
    cancelled: true,
    status: "ABSENT",
  },
];

describe("report-analytics", () => {
  it("resolve presets de período corretamente", () => {
    expect(resolvePeriodPreset("semester", now)).toEqual({ from: "", to: "" });
    expect(resolvePeriodPreset("last7", now)).toEqual({
      from: "2026-09-14",
      to: "2026-09-20",
    });
    expect(resolvePeriodPreset("last30", now)).toEqual({
      from: "2026-08-22",
      to: "2026-09-20",
    });
    expect(resolvePeriodPreset("month", now)).toEqual({
      from: "2026-09-01",
      to: "2026-09-20",
    });
    expect(resolvePeriodPreset("custom", now)).toBeNull();
  });

  it("filtra aulas futuras e canceladas por padrão", () => {
    const filtered = filterReportSessions(sampleSessions, { now });
    expect(filtered.map((s) => s.id)).toEqual([
      "1",
      "6",
      "2",
      "3",
      "7",
      "8",
      "4",
    ]);

    const withUpcoming = filterReportSessions(sampleSessions, {
      includeUpcoming: true,
      now,
    });
    expect(withUpcoming.map((s) => s.id)).toContain("5");
    expect(withUpcoming.map((s) => s.id)).not.toContain("9");
  });

  it("calcula consolidado por disciplina respeitando certificateCounts e limite semestral", () => {
    const endedSessions = filterReportSessions(sampleSessions, { now });
    const rows = computeSubjectReportRows(
      [subjectA, subjectB],
      endedSessions,
      sampleSessions,
      25,
      now,
    );

    const rowA = rows.find((r) => r.subject.id === "sub-a")!;
    // sub-a: 2h present, 2h absent, 2h certificate (ignored), 2h pending
    expect(rowA.countedHours).toBe(4);
    expect(rowA.countedAbsentHours).toBe(2);
    expect(rowA.frequency).toBe(50);
    expect(rowA.pendingCount).toBe(1);
    expect(rowA.semesterAbsentHours).toBe(2);
    expect(rowA.remainingHours).toBe(18);
    expect(rowA.usedLimitPercent).toBe(10);
    expect(rowA.risk).toBe("Em dia");

    const rowB = rows.find((r) => r.subject.id === "sub-b")!;
    // sub-b: 4h absent + 4h cert (counts!) + 4h present = 12h counted, 8h absent of 10h limit -> 20% left <= 25% -> Atenção
    expect(rowB.countedHours).toBe(12);
    expect(rowB.countedAbsentHours).toBe(8);
    expect(rowB.frequency).toBe(33.3);
    expect(rowB.semesterAbsentHours).toBe(8);
    expect(rowB.remainingHours).toBe(2);
    expect(rowB.usedLimitPercent).toBe(80);
    expect(rowB.risk).toBe("Atenção");
  });

  it("calcula KPIs agregados, disciplina mais crítica e distribuição", () => {
    const endedSessions = filterReportSessions(sampleSessions, { now });
    const rows = computeSubjectReportRows(
      [subjectA, subjectB],
      endedSessions,
      sampleSessions,
      25,
      now,
    );
    const kpis = computeReportKpis(rows);

    // Total counted: 4 + 12 = 16h; countedAbsent: 2 + 8 = 10h; present counted = 6h => 37.5%
    expect(kpis.countedHours).toBe(16);
    expect(kpis.countedAbsentHours).toBe(10);
    expect(kpis.frequency).toBe(37.5);
    expect(kpis.presentCount).toBe(2);
    expect(kpis.absentCount).toBe(2);
    expect(kpis.certificateCount).toBe(2);
    expect(kpis.pendingCount).toBe(1);
    expect(kpis.subjectsAtRisk).toBe(1);
    expect(kpis.mostCriticalSubject?.subject.id).toBe("sub-b");

    const dist = computeDistributionData(kpis);
    expect(dist.map((d) => d.key)).toEqual([
      "PRESENT",
      "ABSENT",
      "CERTIFICATE",
      "PENDING",
    ]);
    const totalPercent = dist.reduce((acc, item) => acc + item.percent, 0);
    expect(Math.round(totalPercent)).toBe(100);
  });

  it("gera série temporal mensal com frequência do período e acumulada", () => {
    const endedSessions = filterReportSessions(sampleSessions, { now });
    const map = new Map([
      [subjectA.id, subjectA],
      [subjectB.id, subjectB],
    ]);

    const monthly = computeTimelineSeries(endedSessions, map, "month", now);
    expect(monthly).toHaveLength(2);
    expect(monthly[0]).toMatchObject({
      key: "2026-08",
      label: "Ago/26",
      presentHours: 2,
      absentHours: 6,
      certificateHours: 2,
      countedHours: 8,
      countedAbsentHours: 6,
      periodFrequency: 25,
      cumulativeFrequency: 25,
    });
    expect(monthly[1]).toMatchObject({
      key: "2026-09",
      label: "Set/26",
      presentHours: 4,
      absentHours: 0,
      certificateHours: 4,
      countedHours: 8,
      countedAbsentHours: 4,
      periodFrequency: 50,
      cumulativeFrequency: 37.5,
    });
  });

  it("protege exportação CSV contra formula injection", () => {
    const malicious: Subject = {
      ...subjectA,
      name: "=SUM(A1:A2)",
    };
    const csv = buildSessionsCsv(
      [sampleSessions[0]],
      new Map([[malicious.id, malicious]]),
      now,
    );
    expect(csv).toContain(`"'=SUM(A1:A2)"`);

    const rows = computeSubjectReportRows(
      [malicious],
      [sampleSessions[0]],
      [sampleSessions[0]],
      25,
      now,
    );
    const summaryCsv = buildSubjectSummaryCsv(rows);
    expect(summaryCsv).toContain(`"'=SUM(A1:A2)"`);
  });
});
