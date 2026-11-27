"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarRange,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FilterX,
  TrendingUp,
} from "lucide-react";
import { ended, type Data, type Session } from "./domain";
import {
  buildSessionsCsv,
  buildSubjectSummaryCsv,
  computeDistributionData,
  computeReportKpis,
  computeSubjectReportRows,
  computeTimelineSeries,
  filterReportSessions,
  resolvePeriodPreset,
  type PeriodPreset,
  type RiskLevel,
  type SubjectReportRow,
  type TimelineGranularity,
} from "./report-analytics";
import {
  AttendanceDistributionChart,
  AttendanceTimelineChart,
  SubjectComparisonChart,
} from "./reports-charts";

type HistoryFilter = "" | "PRESENT" | "ABSENT" | "CERTIFICATE" | "pending";
type SortField = "risk" | "name" | "frequency" | "absent";
type SortDir = "asc" | "desc";

const periodPresets: { value: PeriodPreset; label: string }[] = [
  { value: "semester", label: "Todo o semestre" },
  { value: "last30", label: "Últimos 30 dias" },
  { value: "month", label: "Este mês" },
  { value: "last7", label: "Últimos 7 dias" },
  { value: "custom", label: "Personalizado" },
];

const historyChips: { value: HistoryFilter; label: string }[] = [
  { value: "", label: "Todas" },
  { value: "PRESENT", label: "Presença" },
  { value: "ABSENT", label: "Falta" },
  { value: "CERTIFICATE", label: "Atestado" },
  { value: "pending", label: "Pendentes" },
];

const weekdayShort = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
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

function riskTone(risk: RiskLevel) {
  if (risk === "Em dia") return "success";
  if (risk === "Atenção") return "warning";
  return "danger";
}

function formatShortDate(dateStr: string) {
  const [year, month, day] = dateStr.split("-").map(Number);
  const parsed = new Date(year, month - 1, day, 12, 0, 0);
  return `${weekdayShort[parsed.getDay()]}, ${String(day).padStart(2, "0")} ${monthShort[month - 1]}`;
}

function sessionStatusBadge(session: Session) {
  if (session.cancelled) {
    return { label: "Cancelada", className: "badge badge-neutral" };
  }
  if (session.status === "PRESENT") {
    return { label: "Presença", className: "badge badge-success" };
  }
  if (session.status === "ABSENT") {
    return { label: "Falta", className: "badge badge-danger" };
  }
  if (session.status === "CERTIFICATE") {
    return { label: "Atestado", className: "badge badge-info" };
  }
  if (!ended(session)) {
    return { label: "Agendada", className: "badge badge-neutral" };
  }
  return { label: "Pendente", className: "badge badge-warning" };
}

function downloadCsv(filename: string, csvContent: string) {
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const INITIAL_HISTORY_LIMIT = 15;
const HISTORY_STEP = 20;

export function ReportsView({
  data,
  onOpenAgenda,
  onNavigateToSettings,
  onNavigateToDashboard,
}: {
  data: Data;
  onOpenAgenda: (preset: { subjectId?: string; onlyPending?: boolean }) => void;
  onNavigateToSettings: () => void;
  onNavigateToDashboard: () => void;
}) {
  const [subjectId, setSubjectId] = useState("");
  const [preset, setPreset] = useState<PeriodPreset>("semester");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [granularity, setGranularity] = useState<TimelineGranularity>("week");

  // Local history-only filters (never distort KPIs or charts)
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("");
  const [includeUpcoming, setIncludeUpcoming] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_HISTORY_LIMIT);

  // Table sort state
  const [sortField, setSortField] = useState<SortField>("risk");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const subjectsMap = useMemo(
    () => new Map(data.subjects.map((subject) => [subject.id, subject])),
    [data.subjects],
  );

  // All ended sessions within the selected date range (across all subjects for comparison chart)
  const periodEndedSessionsAllSubjects = useMemo(
    () => filterReportSessions(data.sessions, { from, to }),
    [data.sessions, from, to],
  );

  // Ended sessions filtered by both subject & date range
  const scopedEndedSessions = useMemo(
    () =>
      subjectId
        ? periodEndedSessionsAllSubjects.filter(
            (s) => s.subjectId === subjectId,
          )
        : periodEndedSessionsAllSubjects,
    [periodEndedSessionsAllSubjects, subjectId],
  );

  // Per-subject consolidated rows (all subjects, for comparison chart)
  const allSubjectRows = useMemo(
    () =>
      computeSubjectReportRows(
        data.subjects,
        periodEndedSessionsAllSubjects,
        data.sessions,
        data.threshold,
      ),
    [
      data.subjects,
      periodEndedSessionsAllSubjects,
      data.sessions,
      data.threshold,
    ],
  );

  // Per-subject rows narrowed to selected subject (for KPIs and summary table)
  const scopedSubjectRows = useMemo(
    () =>
      subjectId
        ? allSubjectRows.filter((row) => row.subject.id === subjectId)
        : allSubjectRows,
    [allSubjectRows, subjectId],
  );

  const sortedSubjectRows = useMemo(() => {
    const copy = [...scopedSubjectRows];
    const dir = sortDir === "asc" ? 1 : -1;

    copy.sort((a, b) => {
      if (sortField === "name") {
        return a.subject.name.localeCompare(b.subject.name) * dir;
      }
      if (sortField === "frequency") {
        const fa = a.frequency ?? (sortDir === "asc" ? 101 : -1);
        const fb = b.frequency ?? (sortDir === "asc" ? 101 : -1);
        return (fa - fb) * dir || a.subject.name.localeCompare(b.subject.name);
      }
      if (sortField === "absent") {
        return (
          (a.semesterAbsentHours - b.semesterAbsentHours) * dir ||
          a.subject.name.localeCompare(b.subject.name)
        );
      }
      // "risk"
      return (
        (a.riskRank - b.riskRank) * dir ||
        (a.usedLimitPercent - b.usedLimitPercent) * dir ||
        a.subject.name.localeCompare(b.subject.name)
      );
    });
    return copy;
  }, [scopedSubjectRows, sortField, sortDir]);

  const kpis = useMemo(
    () => computeReportKpis(scopedSubjectRows),
    [scopedSubjectRows],
  );

  const distributionSlices = useMemo(
    () => computeDistributionData(kpis),
    [kpis],
  );

  const timelineSeries = useMemo(
    () => computeTimelineSeries(scopedEndedSessions, subjectsMap, granularity),
    [scopedEndedSessions, subjectsMap, granularity],
  );

  // Detailed history sessions (respecting global scope + local status filter + upcoming toggle)
  const historySessions = useMemo(() => {
    const base = filterReportSessions(data.sessions, {
      subjectId,
      from,
      to,
      includeUpcoming,
    });

    const filtered = base.filter((session) => {
      if (!historyFilter) return true;
      if (historyFilter === "pending") {
        return !session.status && !session.cancelled && ended(session);
      }
      return session.status === historyFilter;
    });

    // Most recent first for easy inspection
    return filtered.reverse();
  }, [data.sessions, subjectId, from, to, includeUpcoming, historyFilter]);

  const displayedHistory = useMemo(
    () => historySessions.slice(0, visibleCount),
    [historySessions, visibleCount],
  );

  const hasDateFilter = Boolean(from || to);
  const hasGlobalFilter = Boolean(subjectId || hasDateFilter);
  const missingSetup =
    data.subjects.length === 0 ||
    (!data.semester.start && !data.semester.end && data.sessions.length === 0);

  function selectPreset(nextPreset: PeriodPreset) {
    setPreset(nextPreset);
    setVisibleCount(INITIAL_HISTORY_LIMIT);
    const resolved = resolvePeriodPreset(nextPreset);
    if (resolved) {
      setFrom(resolved.from);
      setTo(resolved.to);
    }
  }

  function clearGlobalFilters() {
    setSubjectId("");
    setPreset("semester");
    setFrom("");
    setTo("");
    setVisibleCount(INITIAL_HISTORY_LIMIT);
  }

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir(field === "name" ? "asc" : "desc");
    }
  }

  function renderSortIcon(field: SortField) {
    if (sortField !== field) {
      return <ArrowUpDown size={13} className="sort-icon sort-icon--idle" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp size={13} className="sort-icon" />
    ) : (
      <ArrowDown size={13} className="sort-icon" />
    );
  }

  function exportDetailedCsv() {
    const chronological = [...historySessions].reverse();
    const csv = buildSessionsCsv(chronological, subjectsMap);
    downloadCsv("presenca-ativa-aulas.csv", csv);
  }

  function exportSummaryCsv() {
    const csv = buildSubjectSummaryCsv(sortedSubjectRows);
    downloadCsv("presenca-ativa-resumo.csv", csv);
  }

  if (missingSetup) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon" aria-hidden="true">
          <TrendingUp size={24} />
        </div>
        <h2>Seus relatórios aparecerão aqui</h2>
        <p>
          {data.subjects.length === 0
            ? "Cadastre suas disciplinas e horários semanais para acompanhar gráficos de frequência, consumo de faltas e histórico exportável."
            : "Configure as datas de início e término do semestre para gerar sua agenda e acompanhar sua evolução."}
        </p>
        <div className="empty-state-actions">
          {data.subjects.length === 0 && (
            <button
              type="button"
              className="btn-primary"
              onClick={onNavigateToDashboard}
            >
              Ir para o Painel
            </button>
          )}
          <button
            type="button"
            className={
              data.subjects.length === 0 ? "btn-secondary" : "btn-primary"
            }
            onClick={onNavigateToSettings}
          >
            Configurar semestre
          </button>
        </div>
      </div>
    );
  }

  const freqTone =
    kpis.frequency === null
      ? ""
      : kpis.frequency >= 75
        ? "kpi-value--success"
        : "kpi-value--danger";

  return (
    <div className="stack">
      {/* Global Report Filters Bar */}
      <section
        className="panel report-filters"
        aria-label="Filtros do relatório"
      >
        <div className="report-filters-top">
          <label className="field report-filter-subject">
            Disciplina
            <select
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setVisibleCount(INITIAL_HISTORY_LIMIT);
              }}
            >
              <option value="">
                Todas as disciplinas ({data.subjects.length})
              </option>
              {data.subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
          </label>

          <div className="report-export-actions">
            {hasGlobalFilter && (
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={clearGlobalFilters}
              >
                <FilterX size={15} />
                Limpar
              </button>
            )}
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={sortedSubjectRows.length === 0}
              onClick={exportSummaryCsv}
              title="Exportar tabela consolidada por disciplina"
            >
              <FileSpreadsheet size={15} />
              Resumo CSV
            </button>
            <button
              type="button"
              className="btn-primary btn-sm"
              disabled={historySessions.length === 0}
              onClick={exportDetailedCsv}
              title="Exportar lista detalhada de aulas filtradas"
            >
              <Download size={15} />
              Exportar CSV
            </button>
          </div>
        </div>

        <div className="report-period-row">
          <span className="report-period-label">
            <CalendarRange size={14} aria-hidden="true" />
            Período
          </span>
          <div
            className="chips-row"
            role="group"
            aria-label="Atalhos de período"
          >
            {periodPresets.map((item) => (
              <button
                key={item.value}
                type="button"
                className="chip"
                aria-pressed={preset === item.value}
                onClick={() => selectPreset(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {preset === "custom" && (
          <div className="report-custom-dates">
            <label className="field">
              Data inicial
              <input
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setVisibleCount(INITIAL_HISTORY_LIMIT);
                }}
              />
            </label>
            <label className="field">
              Data final
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => {
                  setTo(e.target.value);
                  setVisibleCount(INITIAL_HISTORY_LIMIT);
                }}
              />
            </label>
          </div>
        )}
      </section>

      {/* Executive KPI Strip */}
      <section className="kpi-grid" aria-label="Indicadores do relatório">
        <article className="kpi-card report-kpi-card">
          <div className="report-kpi-head">
            <span className="kpi-label">Frequência no período</span>
            <span className="report-kpi-icon report-kpi-icon--primary">
              <TrendingUp size={15} aria-hidden="true" />
            </span>
          </div>
          <strong className={`kpi-value ${freqTone}`}>
            {kpis.frequency === null ? "—" : `${kpis.frequency}%`}
          </strong>
          <span className="kpi-sub tabular-nums">
            {kpis.countedHours > 0
              ? `${kpis.countedHours}h contabilizadas`
              : "sem horas contabilizadas"}
          </span>
        </article>

        <article className="kpi-card report-kpi-card">
          <div className="report-kpi-head">
            <span className="kpi-label">Presenças</span>
            <span className="report-kpi-icon report-kpi-icon--success">
              <CheckCircle2 size={15} aria-hidden="true" />
            </span>
          </div>
          <strong className="kpi-value kpi-value--success">
            {kpis.presentCount}
          </strong>
          <span className="kpi-sub tabular-nums">
            {kpis.presentHours}h
            {kpis.certificateCount > 0
              ? ` · ${kpis.certificateCount} atestado${kpis.certificateCount > 1 ? "s" : ""}`
              : " confirmadas"}
          </span>
        </article>

        <article className="kpi-card report-kpi-card">
          <div className="report-kpi-head">
            <span className="kpi-label">Faltas descontadas</span>
            <span
              className={`report-kpi-icon ${kpis.countedAbsentHours > 0 ? "report-kpi-icon--danger" : "report-kpi-icon--neutral"}`}
            >
              <AlertTriangle size={15} aria-hidden="true" />
            </span>
          </div>
          <strong
            className={`kpi-value ${kpis.countedAbsentHours > 0 ? "kpi-value--danger" : ""}`}
          >
            {kpis.countedAbsentHours}h
          </strong>
          <span className="kpi-sub tabular-nums">
            {kpis.absentCount === 1
              ? "1 falta registrada"
              : `${kpis.absentCount} faltas registradas`}
            {kpis.subjectsAtRisk > 0
              ? ` · ${kpis.subjectsAtRisk} em risco`
              : ""}
          </span>
        </article>

        <article className="kpi-card report-kpi-card">
          <div className="report-kpi-head">
            <span className="kpi-label">Aulas pendentes</span>
            <span
              className={`report-kpi-icon ${kpis.pendingCount > 0 ? "report-kpi-icon--warning" : "report-kpi-icon--neutral"}`}
            >
              <Clock size={15} aria-hidden="true" />
            </span>
          </div>
          <strong
            className={`kpi-value ${kpis.pendingCount > 0 ? "kpi-value--warning" : ""}`}
          >
            {kpis.pendingCount}
          </strong>
          {kpis.pendingCount > 0 ? (
            <button
              type="button"
              className="report-kpi-link"
              onClick={() =>
                onOpenAgenda({
                  subjectId: subjectId || undefined,
                  onlyPending: true,
                })
              }
            >
              Registrar na Agenda
              <ExternalLink size={12} aria-hidden="true" />
            </button>
          ) : (
            <span className="kpi-sub">tudo registrado no período</span>
          )}
        </article>
      </section>

      {/* Contextual Insight Banner */}
      {kpis.mostCriticalSubject &&
        (kpis.mostCriticalSubject.risk === "Ultrapassado" ||
          kpis.mostCriticalSubject.risk === "Esgotado") && (
          <div className="alert alert-danger" role="status">
            <div className="alert-body">
              <span className="alert-title">
                Limite de faltas{" "}
                {kpis.mostCriticalSubject.risk === "Ultrapassado"
                  ? "ultrapassado"
                  : "esgotado"}{" "}
                em {kpis.mostCriticalSubject.subject.name}
              </span>
              <span className="alert-desc">
                {kpis.mostCriticalSubject.remainingHours < 0
                  ? `Você excedeu o limite semestral em ${Math.abs(kpis.mostCriticalSubject.remainingHours)}h (${kpis.mostCriticalSubject.usedLimitPercent}% utilizado).`
                  : "Você atingiu 100% do limite de faltas permitido nesta disciplina."}
              </span>
            </div>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() =>
                onOpenAgenda({
                  subjectId: kpis.mostCriticalSubject!.subject.id,
                })
              }
            >
              Ver aulas
            </button>
          </div>
        )}

      {kpis.recordedCount === 0 && kpis.pendingCount > 0 && (
        <div className="alert alert-warning" role="status">
          <div className="alert-body">
            <span className="alert-title">
              Nenhuma aula registrada neste período ainda
            </span>
            <span className="alert-desc">
              Há{" "}
              {kpis.pendingCount === 1
                ? "1 aula encerrada"
                : `${kpis.pendingCount} aulas encerradas`}{" "}
              aguardando confirmação. Registre suas presenças para gerar os
              gráficos de frequência e evolução.
            </span>
          </div>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() =>
              onOpenAgenda({
                subjectId: subjectId || undefined,
                onlyPending: true,
              })
            }
          >
            Registrar agora
          </button>
        </div>
      )}

      {/* Charts Row 1: Comparison + Distribution */}
      <div className="charts-grid">
        <SubjectComparisonChart
          rows={allSubjectRows}
          threshold={data.threshold}
          selectedSubjectId={subjectId}
          onSelectSubject={(nextId) => {
            setSubjectId(nextId);
            setVisibleCount(INITIAL_HISTORY_LIMIT);
          }}
        />
        <AttendanceDistributionChart slices={distributionSlices} kpis={kpis} />
      </div>

      {/* Charts Row 2: Temporal Evolution */}
      <AttendanceTimelineChart
        series={timelineSeries}
        granularity={granularity}
        onGranularityChange={setGranularity}
      />

      {/* Consolidated Subject Breakdown */}
      <section
        className="panel report-section"
        aria-label="Consolidado por disciplina"
      >
        <div className="report-section-head">
          <div>
            <h2>Consolidado por disciplina</h2>
            <p className="chart-card-sub">
              {hasDateFilter
                ? "Frequência do período selecionado · Limite de faltas acumulado no semestre"
                : "Desempenho completo e margem restante por disciplina"}
            </p>
          </div>
          <span className="badge badge-neutral tabular-nums">
            {sortedSubjectRows.length}{" "}
            {sortedSubjectRows.length === 1 ? "disciplina" : "disciplinas"}
          </span>
        </div>

        {/* Desktop Table */}
        <div className="summary-table-wrap">
          <table className="summary-table">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort("name")}
                  >
                    Disciplina
                    {renderSortIcon("name")}
                  </button>
                </th>
                <th className="num-col">
                  <button
                    type="button"
                    className="sort-btn sort-btn--end"
                    onClick={() => handleSort("frequency")}
                  >
                    Frequência
                    {renderSortIcon("frequency")}
                  </button>
                </th>
                <th className="num-col">Presenças</th>
                <th className="num-col">
                  <button
                    type="button"
                    className="sort-btn sort-btn--end"
                    onClick={() => handleSort("absent")}
                  >
                    Faltas
                    {renderSortIcon("absent")}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    className="sort-btn"
                    onClick={() => handleSort("risk")}
                  >
                    Limite semestral
                    {renderSortIcon("risk")}
                  </button>
                </th>
                <th>Situação</th>
                <th className="action-col">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedSubjectRows.map((row: SubjectReportRow) => {
                const tone = riskTone(row.risk);
                const clampedPct = Math.min(
                  100,
                  Math.max(0, row.usedLimitPercent),
                );
                const isSelected = subjectId === row.subject.id;

                return (
                  <tr
                    key={row.subject.id}
                    className={isSelected ? "summary-row--selected" : undefined}
                  >
                    <td>
                      <button
                        type="button"
                        className="summary-subject-btn"
                        onClick={() =>
                          setSubjectId(isSelected ? "" : row.subject.id)
                        }
                        title={
                          isSelected
                            ? "Remover filtro desta disciplina"
                            : "Filtrar relatório por esta disciplina"
                        }
                      >
                        <span
                          className="summary-color-dot"
                          style={{ backgroundColor: row.subject.color }}
                          aria-hidden="true"
                        />
                        <span className="summary-subject-name">
                          {row.subject.name}
                        </span>
                      </button>
                    </td>
                    <td className="num-col tabular-nums">
                      <strong
                        className={
                          row.frequency !== null && row.frequency < 75
                            ? "text-danger"
                            : ""
                        }
                      >
                        {row.frequency === null ? "—" : `${row.frequency}%`}
                      </strong>
                    </td>
                    <td className="num-col tabular-nums">
                      {row.presentHours}h
                      {row.certificateHours > 0 && (
                        <span className="summary-muted">
                          {" "}
                          (+{row.certificateHours}h atest.)
                        </span>
                      )}
                    </td>
                    <td className="num-col tabular-nums">
                      <span
                        className={
                          row.absentHours > 0 ? "text-danger font-medium" : ""
                        }
                      >
                        {row.absentHours}h
                      </span>
                    </td>
                    <td>
                      <div className="summary-limit-cell">
                        <div className="progress-track progress-track--sm">
                          <div
                            className={`progress-fill progress-fill--${tone}`}
                            style={{ width: `${clampedPct}%` }}
                          />
                        </div>
                        <span className="summary-limit-text tabular-nums">
                          {row.semesterAbsentHours}h / {row.limit}h{" · "}
                          {row.remainingHours < 0
                            ? `-${Math.abs(row.remainingHours)}h`
                            : `${row.remainingHours}h rest.`}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={`badge badge-${tone}`}>{row.risk}</span>
                    </td>
                    <td className="action-col">
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        onClick={() =>
                          onOpenAgenda({ subjectId: row.subject.id })
                        }
                      >
                        Agenda
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Summary Cards */}
        <div className="summary-mobile-cards">
          {sortedSubjectRows.map((row) => {
            const tone = riskTone(row.risk);
            const clampedPct = Math.min(100, Math.max(0, row.usedLimitPercent));

            return (
              <article
                key={row.subject.id}
                className="summary-mobile-card"
                style={{ borderLeftColor: row.subject.color }}
              >
                <div className="summary-mobile-head">
                  <strong>{row.subject.name}</strong>
                  <span className={`badge badge-${tone}`}>{row.risk}</span>
                </div>
                <div className="summary-mobile-metrics tabular-nums">
                  <span>
                    Freq.:{" "}
                    <strong>
                      {row.frequency === null ? "—" : `${row.frequency}%`}
                    </strong>
                  </span>
                  <span>Pres.: {row.presentHours}h</span>
                  <span>Faltas: {row.absentHours}h</span>
                </div>
                <div className="summary-limit-cell">
                  <div className="progress-track progress-track--sm">
                    <div
                      className={`progress-fill progress-fill--${tone}`}
                      style={{ width: `${clampedPct}%` }}
                    />
                  </div>
                  <span className="summary-limit-text tabular-nums">
                    Limite: {row.semesterAbsentHours}h de {row.limit}h (
                    {row.remainingHours < 0
                      ? `excedido em ${Math.abs(row.remainingHours)}h`
                      : `restam ${row.remainingHours}h`}
                    )
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Detailed Session History */}
      <section
        className="panel report-section"
        aria-label="Histórico detalhado de aulas"
      >
        <div className="report-section-head">
          <div>
            <h2>Histórico de aulas</h2>
            <p className="chart-card-sub tabular-nums">
              {historySessions.length === 0
                ? "Nenhuma aula corresponde aos filtros"
                : `Exibindo ${displayedHistory.length} de ${historySessions.length} ${historySessions.length === 1 ? "aula" : "aulas"} (mais recentes primeiro)`}
            </p>
          </div>

          <label className="history-upcoming-toggle">
            <input
              type="checkbox"
              checked={includeUpcoming}
              onChange={(e) => {
                setIncludeUpcoming(e.target.checked);
                setVisibleCount(INITIAL_HISTORY_LIMIT);
              }}
            />
            <span>Incluir agendadas</span>
          </label>
        </div>

        <div
          className="chips-row"
          role="group"
          aria-label="Filtrar histórico por situação"
        >
          {historyChips.map((chip) => (
            <button
              key={chip.value || "all"}
              type="button"
              className="chip"
              aria-pressed={historyFilter === chip.value}
              onClick={() => {
                setHistoryFilter(chip.value);
                setVisibleCount(INITIAL_HISTORY_LIMIT);
              }}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {historySessions.length === 0 ? (
          <div className="history-empty">
            <p>
              Nenhuma aula encontrada com os filtros atuais.
              {!includeUpcoming &&
                " Ative 'Incluir agendadas' se quiser consultar aulas futuras."}
            </p>
            {(historyFilter || hasGlobalFilter) && (
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => {
                  setHistoryFilter("");
                  clearGlobalFilters();
                }}
              >
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <>
            <ul className="history-list" aria-label="Lista de aulas">
              {displayedHistory.map((session) => {
                const subject = subjectsMap.get(session.subjectId);
                const badge = sessionStatusBadge(session);

                return (
                  <li
                    key={session.id}
                    className="history-item"
                    style={{
                      borderLeftColor: subject?.color ?? "var(--primary)",
                    }}
                  >
                    <div className="history-item-main">
                      <span className="history-item-subject">
                        {subject?.name ?? "Disciplina"}
                      </span>
                      <span className="history-item-meta tabular-nums">
                        {formatShortDate(session.date)} · {session.start}–
                        {session.end} · {session.hours}h
                        {session.room ? ` · ${session.room}` : ""}
                      </span>
                    </div>
                    <span className={badge.className}>{badge.label}</span>
                  </li>
                );
              })}
            </ul>

            {historySessions.length > INITIAL_HISTORY_LIMIT && (
              <div className="history-footer">
                {visibleCount < historySessions.length ? (
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() =>
                      setVisibleCount((prev) => prev + HISTORY_STEP)
                    }
                  >
                    Mostrar mais (
                    {Math.min(
                      HISTORY_STEP,
                      historySessions.length - visibleCount,
                    )}
                    )
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => setVisibleCount(INITIAL_HISTORY_LIMIT)}
                  >
                    Mostrar menos
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
