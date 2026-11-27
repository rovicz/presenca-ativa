import {
  ended,
  labels,
  localDate,
  metrics,
  type Session,
  type Subject,
} from "./domain";

export type PeriodPreset = "semester" | "last7" | "last30" | "month" | "custom";

export type RiskLevel = "Em dia" | "Atenção" | "Esgotado" | "Ultrapassado";

export type TimelineGranularity = "week" | "month";

export type ReportKpis = {
  frequency: number | null;
  countedHours: number;
  countedAbsentHours: number;
  presentCount: number;
  presentHours: number;
  absentCount: number;
  absentHours: number;
  certificateCount: number;
  certificateHours: number;
  pendingCount: number;
  pendingHours: number;
  recordedCount: number;
  totalEndedCount: number;
  subjectsAtRisk: number;
  mostCriticalSubject: {
    subject: Subject;
    risk: RiskLevel;
    usedLimitPercent: number;
    remainingHours: number;
  } | null;
};

export type SubjectReportRow = {
  subject: Subject;
  presentCount: number;
  presentHours: number;
  absentCount: number;
  absentHours: number;
  certificateCount: number;
  certificateHours: number;
  pendingCount: number;
  pendingHours: number;
  recordedCount: number;
  countedHours: number;
  countedAbsentHours: number;
  frequency: number | null;
  semesterAbsentHours: number;
  limit: number;
  remainingHours: number;
  usedLimitPercent: number;
  risk: RiskLevel;
  riskRank: number;
};

export type DistributionSlice = {
  key: "PRESENT" | "ABSENT" | "CERTIFICATE" | "PENDING";
  label: string;
  count: number;
  hours: number;
  percent: number;
  color: string;
};

export type TimelinePoint = {
  key: string;
  label: string;
  rangeLabel: string;
  presentHours: number;
  absentHours: number;
  certificateHours: number;
  countedHours: number;
  countedAbsentHours: number;
  sessionCount: number;
  periodFrequency: number | null;
  cumulativeFrequency: number | null;
};

const monthShort = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

const monthShortCap = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

const monthFull = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const riskRankMap: Record<RiskLevel, number> = {
  "Em dia": 0,
  Atenção: 1,
  Esgotado: 2,
  Ultrapassado: 3,
};

function parseLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, month - 1, day, 12, 0, 0);
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function resolvePeriodPreset(
  preset: PeriodPreset,
  now = new Date(),
): { from: string; to: string } | null {
  if (preset === "custom") return null;
  if (preset === "semester") return { from: "", to: "" };

  const todayStr = localDate(now);
  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    12,
    0,
    0,
  );

  if (preset === "last7") {
    start.setDate(start.getDate() - 6);
    return { from: localDate(start), to: todayStr };
  }

  if (preset === "last30") {
    start.setDate(start.getDate() - 29);
    return { from: localDate(start), to: todayStr };
  }

  // "month"
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 12, 0, 0);
  return { from: localDate(monthStart), to: todayStr };
}

export function filterReportSessions(
  sessions: Session[],
  options: {
    subjectId?: string;
    from?: string;
    to?: string;
    includeUpcoming?: boolean;
    includeCancelled?: boolean;
    now?: Date;
  } = {},
): Session[] {
  const {
    subjectId = "",
    from = "",
    to = "",
    includeUpcoming = false,
    includeCancelled = false,
    now = new Date(),
  } = options;

  return sessions
    .filter((session) => {
      if (subjectId && session.subjectId !== subjectId) return false;
      if (!includeCancelled && session.cancelled) return false;
      if (!includeUpcoming && !ended(session, now)) return false;
      if (from && session.date < from) return false;
      if (to && session.date > to) return false;
      return true;
    })
    .sort(
      (a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start),
    );
}

export function computeSubjectReportRows(
  subjects: Subject[],
  periodEndedSessions: Session[],
  allSessions: Session[],
  threshold = 25,
  now = new Date(),
): SubjectReportRow[] {
  const bySubject = new Map<string, Session[]>();
  for (const session of periodEndedSessions) {
    if (session.cancelled || !ended(session, now)) continue;
    const list = bySubject.get(session.subjectId);
    if (list) list.push(session);
    else bySubject.set(session.subjectId, [session]);
  }

  return subjects.map((subject) => {
    const list = bySubject.get(subject.id) ?? [];
    let presentCount = 0;
    let presentHours = 0;
    let absentCount = 0;
    let absentHours = 0;
    let certificateCount = 0;
    let certificateHours = 0;
    let pendingCount = 0;
    let pendingHours = 0;
    let countedHours = 0;
    let countedAbsentHours = 0;

    for (const s of list) {
      if (!s.status) {
        pendingCount += 1;
        pendingHours += s.hours;
        continue;
      }

      if (s.status === "PRESENT") {
        presentCount += 1;
        presentHours += s.hours;
      } else if (s.status === "ABSENT") {
        absentCount += 1;
        absentHours += s.hours;
      } else if (s.status === "CERTIFICATE") {
        certificateCount += 1;
        certificateHours += s.hours;
      }

      if (s.status !== "CERTIFICATE" || subject.certificateCounts) {
        countedHours += s.hours;
        if (s.status !== "PRESENT") {
          countedAbsentHours += s.hours;
        }
      }
    }

    const frequency =
      countedHours > 0
        ? roundOneDecimal(
            (100 * (countedHours - countedAbsentHours)) / countedHours,
          )
        : null;

    const semesterMetrics = metrics(subject, allSessions, threshold, now);
    const risk = semesterMetrics.risk as RiskLevel;
    const usedLimitPercent =
      subject.limit > 0
        ? roundOneDecimal((semesterMetrics.absent / subject.limit) * 100)
        : semesterMetrics.absent > 0
          ? 100
          : 0;

    return {
      subject,
      presentCount,
      presentHours,
      absentCount,
      absentHours,
      certificateCount,
      certificateHours,
      pendingCount,
      pendingHours,
      recordedCount: presentCount + absentCount + certificateCount,
      countedHours,
      countedAbsentHours,
      frequency,
      semesterAbsentHours: semesterMetrics.absent,
      limit: subject.limit,
      remainingHours: semesterMetrics.remaining,
      usedLimitPercent,
      risk,
      riskRank: riskRankMap[risk],
    };
  });
}

export function computeReportKpis(scopedRows: SubjectReportRow[]): ReportKpis {
  let countedHours = 0;
  let countedAbsentHours = 0;
  let presentCount = 0;
  let presentHours = 0;
  let absentCount = 0;
  let absentHours = 0;
  let certificateCount = 0;
  let certificateHours = 0;
  let pendingCount = 0;
  let pendingHours = 0;
  let subjectsAtRisk = 0;
  let mostCritical: ReportKpis["mostCriticalSubject"] = null;

  for (const row of scopedRows) {
    countedHours += row.countedHours;
    countedAbsentHours += row.countedAbsentHours;
    presentCount += row.presentCount;
    presentHours += row.presentHours;
    absentCount += row.absentCount;
    absentHours += row.absentHours;
    certificateCount += row.certificateCount;
    certificateHours += row.certificateHours;
    pendingCount += row.pendingCount;
    pendingHours += row.pendingHours;

    if (row.risk !== "Em dia") {
      subjectsAtRisk += 1;
      if (
        !mostCritical ||
        row.riskRank > riskRankMap[mostCritical.risk] ||
        (row.riskRank === riskRankMap[mostCritical.risk] &&
          row.usedLimitPercent > mostCritical.usedLimitPercent)
      ) {
        mostCritical = {
          subject: row.subject,
          risk: row.risk,
          usedLimitPercent: row.usedLimitPercent,
          remainingHours: row.remainingHours,
        };
      }
    }
  }

  const recordedCount = presentCount + absentCount + certificateCount;
  const totalEndedCount = recordedCount + pendingCount;
  const frequency =
    countedHours > 0
      ? roundOneDecimal(
          (100 * (countedHours - countedAbsentHours)) / countedHours,
        )
      : null;

  return {
    frequency,
    countedHours,
    countedAbsentHours,
    presentCount,
    presentHours,
    absentCount,
    absentHours,
    certificateCount,
    certificateHours,
    pendingCount,
    pendingHours,
    recordedCount,
    totalEndedCount,
    subjectsAtRisk,
    mostCriticalSubject: mostCritical,
  };
}

export function computeDistributionData(kpis: ReportKpis): DistributionSlice[] {
  const totalHours =
    kpis.presentHours +
    kpis.absentHours +
    kpis.certificateHours +
    kpis.pendingHours;

  if (totalHours === 0) return [];

  const raw: Omit<DistributionSlice, "percent">[] = [
    {
      key: "PRESENT",
      label: "Presenças",
      count: kpis.presentCount,
      hours: kpis.presentHours,
      color: "#15803d",
    },
    {
      key: "ABSENT",
      label: "Faltas",
      count: kpis.absentCount,
      hours: kpis.absentHours,
      color: "#b91c1c",
    },
    {
      key: "CERTIFICATE",
      label: "Atestados",
      count: kpis.certificateCount,
      hours: kpis.certificateHours,
      color: "#0369a1",
    },
    {
      key: "PENDING",
      label: "Pendentes",
      count: kpis.pendingCount,
      hours: kpis.pendingHours,
      color: "#d97706",
    },
  ];

  return raw
    .filter((item) => item.count > 0)
    .map((item) => ({
      ...item,
      percent: roundOneDecimal((item.hours / totalHours) * 100),
    }));
}

function weekStartMonday(dateStr: string): Date {
  const d = parseLocalDate(dateStr);
  const day = d.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function formatWeekLabels(monday: Date): { label: string; rangeLabel: string } {
  const sunday = new Date(monday);
  sunday.setDate(sunday.getDate() + 6);

  const mDay = String(monday.getDate()).padStart(2, "0");
  const mMonthNum = String(monday.getMonth() + 1).padStart(2, "0");
  const sDay = String(sunday.getDate()).padStart(2, "0");

  const label = `${mDay}/${mMonthNum}`;
  const rangeLabel = `${mDay} ${monthShort[monday.getMonth()]} – ${sDay} ${monthShort[sunday.getMonth()]}`;
  return { label, rangeLabel };
}

function formatMonthLabels(key: string): { label: string; rangeLabel: string } {
  const [yearStr, monthStr] = key.split("-");
  const monthIdx = Number(monthStr) - 1;
  const shortYear = yearStr.slice(2);
  return {
    label: `${monthShortCap[monthIdx]}/${shortYear}`,
    rangeLabel: `${monthFull[monthIdx]} ${yearStr}`,
  };
}

export function computeTimelineSeries(
  scopedEndedSessions: Session[],
  subjectsMap: Map<string, Subject>,
  granularity: TimelineGranularity,
  now = new Date(),
): TimelinePoint[] {
  const buckets = new Map<
    string,
    {
      label: string;
      rangeLabel: string;
      presentHours: number;
      absentHours: number;
      certificateHours: number;
      countedHours: number;
      countedAbsentHours: number;
      sessionCount: number;
    }
  >();

  for (const session of scopedEndedSessions) {
    if (session.cancelled || !session.status || !ended(session, now)) continue;

    let key: string;
    let labelInfo: { label: string; rangeLabel: string };

    if (granularity === "week") {
      const monday = weekStartMonday(session.date);
      key = localDate(monday);
      labelInfo = formatWeekLabels(monday);
    } else {
      key = session.date.slice(0, 7);
      labelInfo = formatMonthLabels(key);
    }

    const bucket = buckets.get(key) ?? {
      label: labelInfo.label,
      rangeLabel: labelInfo.rangeLabel,
      presentHours: 0,
      absentHours: 0,
      certificateHours: 0,
      countedHours: 0,
      countedAbsentHours: 0,
      sessionCount: 0,
    };

    bucket.sessionCount += 1;
    if (session.status === "PRESENT") bucket.presentHours += session.hours;
    if (session.status === "ABSENT") bucket.absentHours += session.hours;
    if (session.status === "CERTIFICATE") {
      bucket.certificateHours += session.hours;
    }

    const subject = subjectsMap.get(session.subjectId);
    const certCounts = subject?.certificateCounts ?? false;
    if (session.status !== "CERTIFICATE" || certCounts) {
      bucket.countedHours += session.hours;
      if (session.status !== "PRESENT") {
        bucket.countedAbsentHours += session.hours;
      }
    }

    buckets.set(key, bucket);
  }

  const sortedKeys = Array.from(buckets.keys()).sort((a, b) =>
    a.localeCompare(b),
  );

  let runningCounted = 0;
  let runningAbsent = 0;

  return sortedKeys.map((key) => {
    const b = buckets.get(key)!;
    runningCounted += b.countedHours;
    runningAbsent += b.countedAbsentHours;

    const periodFrequency =
      b.countedHours > 0
        ? roundOneDecimal(
            (100 * (b.countedHours - b.countedAbsentHours)) / b.countedHours,
          )
        : null;

    const cumulativeFrequency =
      runningCounted > 0
        ? roundOneDecimal(
            (100 * (runningCounted - runningAbsent)) / runningCounted,
          )
        : null;

    return {
      key,
      label: b.label,
      rangeLabel: b.rangeLabel,
      presentHours: b.presentHours,
      absentHours: b.absentHours,
      certificateHours: b.certificateHours,
      countedHours: b.countedHours,
      countedAbsentHours: b.countedAbsentHours,
      sessionCount: b.sessionCount,
      periodFrequency,
      cumulativeFrequency,
    };
  });
}

export function escapeCsvCell(value: string | number): string {
  const text = String(value);
  const safe = /^[=+@\-\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function buildSessionsCsv(
  sessions: Session[],
  subjectsMap: Map<string, Subject>,
  now = new Date(),
): string {
  const rows = sessions.map((s) => [
    s.date,
    subjectsMap.get(s.subjectId)?.name ?? "",
    s.start,
    s.end,
    s.hours,
    s.room || "",
    s.cancelled
      ? "Cancelada"
      : s.status
        ? labels[s.status]
        : ended(s, now)
          ? "Pendente"
          : "Agendada",
  ]);

  return [
    "Data,Disciplina,Início,Fim,Horas-aula,Sala,Situação",
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ].join("\r\n");
}

export function buildSubjectSummaryCsv(rows: SubjectReportRow[]): string {
  const lines = rows.map((row) => [
    row.subject.name,
    row.frequency === null ? "—" : `${row.frequency}%`,
    row.countedHours,
    row.presentHours,
    row.absentHours,
    row.certificateHours,
    row.pendingCount,
    row.semesterAbsentHours,
    row.limit,
    row.remainingHours,
    row.risk,
  ]);

  return [
    "Disciplina,Frequência no período,Horas contabilizadas,Presenças (h),Faltas no período (h),Atestados (h),Pendentes (aulas),Faltas no semestre (h),Limite de faltas (h),Margem restante (h),Situação",
    ...lines.map((line) => line.map(escapeCsvCell).join(",")),
  ].join("\r\n");
}
