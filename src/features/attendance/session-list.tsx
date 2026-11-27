"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ended,
  labels,
  localDate,
  type Data,
  type Session,
  type Status,
} from "./domain";

const statusChips: { value: string; label: string }[] = [
  { value: "", label: "Todas" },
  { value: "pending", label: "Pendentes" },
  { value: "PRESENT", label: "Presença" },
  { value: "ABSENT", label: "Falta" },
  { value: "CERTIFICATE", label: "Atestado" },
];

const segmentedOptions: {
  status: Status;
  label: string;
  variant: "present" | "absent" | "certificate";
}[] = [
  { status: "PRESENT", label: "Presente", variant: "present" },
  { status: "ABSENT", label: "Falta", variant: "absent" },
  { status: "CERTIFICATE", label: "Atestado", variant: "certificate" },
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

function formatDateHeading(
  dateStr: string,
  todayStr: string,
  yesterdayStr: string,
) {
  const [year, month, day] = dateStr.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  const currentYear = Number(todayStr.slice(0, 4));
  const dayMonth = `${String(day).padStart(2, "0")} ${monthShort[month - 1]}${year !== currentYear ? ` ${year}` : ""}`;

  if (dateStr === todayStr) {
    return { label: `Hoje · ${dayMonth}`, isToday: true };
  }
  if (dateStr === yesterdayStr) {
    return { label: `Ontem · ${dayMonth}`, isToday: false };
  }
  return {
    label: `${weekdayShort[parsed.getDay()]}, ${dayMonth}`,
    isToday: false,
  };
}

function statusBadgeInfo(session: Session) {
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

export function SessionList({
  data,
  report,
  save,
  initialSubjectId = "",
  initialKind = "",
  onNavigateToSettings,
  onNavigateToDashboard,
}: {
  data: Data;
  report: boolean;
  save: (next: Data) => Promise<void>;
  initialSubjectId?: string;
  initialKind?: string;
  onNavigateToSettings?: () => void;
  onNavigateToDashboard?: () => void;
}) {
  const subjects = useMemo(
    () => new Map(data.subjects.map((subject) => [subject.id, subject])),
    [data.subjects],
  );
  const [filter, setFilter] = useState(initialSubjectId);
  const [kind, setKind] = useState(initialKind);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [datesOpen, setDatesOpen] = useState(false);

  const groupRefs = useRef<Map<string, HTMLElement>>(new Map());

  useEffect(() => {
    setFilter(initialSubjectId);
  }, [initialSubjectId]);

  useEffect(() => {
    setKind(initialKind);
  }, [initialKind]);

  const today = localDate();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = localDate(yesterdayDate);

  const sessions = useMemo(
    () =>
      data.sessions
        .filter((session) => {
          if (filter && session.subjectId !== filter) return false;
          if (kind === "pending") {
            if (session.cancelled || session.status || !ended(session)) {
              return false;
            }
          } else if (kind && session.status !== kind) {
            return false;
          }
          if (from && session.date < from) return false;
          if (to && session.date > to) return false;
          return true;
        })
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) || a.start.localeCompare(b.start),
        ),
    [data.sessions, filter, kind, from, to],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, Session[]>();
    for (const session of sessions) {
      const list = map.get(session.date);
      if (list) list.push(session);
      else map.set(session.date, [session]);
    }
    return Array.from(map.entries());
  }, [sessions]);

  const reportSummary = useMemo(() => {
    if (!report) return null;
    let countedHours = 0;
    let absentHours = 0;
    let presentCount = 0;
    let absentCount = 0;
    let certCount = 0;

    for (const s of sessions) {
      if (s.cancelled || !ended(s) || !s.status) continue;
      if (s.status === "PRESENT") presentCount += 1;
      if (s.status === "ABSENT") absentCount += 1;
      if (s.status === "CERTIFICATE") certCount += 1;

      const subj = subjects.get(s.subjectId);
      const certCounts = subj?.certificateCounts ?? false;
      if (s.status !== "CERTIFICATE" || certCounts) {
        countedHours += s.hours;
        if (s.status !== "PRESENT") absentHours += s.hours;
      }
    }

    const frequency = countedHours
      ? (100 * (countedHours - absentHours)) / countedHours
      : null;

    return {
      countedHours,
      absentHours,
      presentCount,
      absentCount,
      certCount,
      frequency,
    };
  }, [report, sessions, subjects]);

  const activeFiltersCount =
    (filter ? 1 : 0) + (kind ? 1 : 0) + (from ? 1 : 0) + (to ? 1 : 0);
  const activeDatesCount = (from ? 1 : 0) + (to ? 1 : 0);

  function clearFilters() {
    setFilter("");
    setKind("");
    setFrom("");
    setTo("");
  }

  function jumpToToday() {
    const targetDate =
      grouped.find(([date]) => date >= today)?.[0] ??
      grouped[grouped.length - 1]?.[0];
    if (!targetDate) return;
    const node = groupRefs.current.get(targetDate);
    node?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function mark(session: Session, status?: Status) {
    if (session.cancelled || !ended(session)) return;
    const nextStatus = session.status === status ? undefined : status;
    if (session.status === nextStatus) return;
    void save({
      ...data,
      sessions: data.sessions.map((item) =>
        item.id === session.id
          ? {
              ...item,
              status: nextStatus,
              history: item.status
                ? [...(item.history ?? []), item.status]
                : item.history,
            }
          : item,
      ),
    });
  }

  function exportCsv() {
    const escape = (value: string | number) => {
      const text = String(value);
      const safe = /^[=+@\-\t\r\n]/.test(text) ? "'" + text : text;
      return '"' + safe.replaceAll('"', '""') + '"';
    };
    const rows = sessions.map((s) => [
      s.date,
      subjects.get(s.subjectId)?.name ?? "",
      s.start,
      s.end,
      s.hours,
      s.cancelled
        ? "Cancelada"
        : s.status
          ? labels[s.status]
          : ended(s)
            ? "Pendente"
            : "Agendada",
    ]);
    const csv = [
      "Data,Disciplina,Início,Fim,Horas-aula,Situação",
      ...rows.map((row) => row.map(escape).join(",")),
    ].join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "presenca-ativa.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const missingSetup =
    data.subjects.length === 0 || !data.semester.start || !data.semester.end;

  return (
    <div className="stack">
      {report && reportSummary && (
        <section className="kpi-grid" aria-label="Resumo do período filtrado">
          <div className="kpi-card">
            <span className="kpi-label">Frequência no período</span>
            <strong className="kpi-value">
              {reportSummary.frequency === null
                ? "—"
                : `${Math.round(reportSummary.frequency)}%`}
            </strong>
            <span className="kpi-sub tabular-nums">
              {reportSummary.countedHours}h contabilizadas
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Presenças</span>
            <strong className="kpi-value kpi-value--success">
              {reportSummary.presentCount}
            </strong>
            <span className="kpi-sub">aulas confirmadas</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Faltas</span>
            <strong
              className={`kpi-value ${reportSummary.absentCount > 0 ? "kpi-value--danger" : ""}`}
            >
              {reportSummary.absentCount}
            </strong>
            <span className="kpi-sub tabular-nums">
              {reportSummary.absentHours}h descontadas
            </span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Atestados</span>
            <strong className="kpi-value">{reportSummary.certCount}</strong>
            <span className="kpi-sub">registros justificados</span>
          </div>
        </section>
      )}

      <section className="panel filters-panel" aria-label="Filtros de aulas">
        <div className="filters-desktop-grid">
          <div className="filters-primary-row">
            <label className="field filters-subject">
              Disciplina
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">Todas as disciplinas</option>
                {data.subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              className="btn-secondary filters-toggle-btn"
              aria-expanded={datesOpen}
              onClick={() => setDatesOpen((prev) => !prev)}
            >
              Período{activeDatesCount > 0 ? ` (${activeDatesCount})` : ""}
            </button>
          </div>

          <div
            className={`filters-dates ${datesOpen ? "filters-dates--open" : ""}`}
          >
            <label className="field">
              De
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label className="field">
              Até
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
          </div>
        </div>

        <div
          className="chips-row"
          role="group"
          aria-label="Filtrar por situação"
        >
          {statusChips.map((chip) => (
            <button
              key={chip.value || "all"}
              type="button"
              className="chip"
              aria-pressed={kind === chip.value}
              onClick={() => setKind(chip.value)}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </section>

      <div className="list-toolbar">
        <span className="list-count">
          {sessions.length === 1
            ? "1 aula encontrada"
            : `${sessions.length} aulas encontradas`}
        </span>
        <div className="list-toolbar-actions">
          {!report && grouped.length > 1 && (
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={jumpToToday}
            >
              Ir para hoje
            </button>
          )}
          {activeFiltersCount > 0 && (
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={clearFilters}
            >
              Limpar filtros
            </button>
          )}
          {report && (
            <button
              type="button"
              className="btn-primary btn-sm"
              disabled={sessions.length === 0}
              onClick={exportCsv}
            >
              Exportar CSV
            </button>
          )}
        </div>
      </div>

      {sessions.length === 0 ? (
        <div className="empty-state">
          {missingSetup && data.sessions.length === 0 ? (
            <>
              <h2>Sua agenda ainda está vazia</h2>
              <p>
                {data.subjects.length === 0
                  ? "Cadastre suas disciplinas com os horários semanais e defina as datas do semestre para gerar as aulas."
                  : "Defina as datas de início e término do semestre em Configurações para gerar automaticamente o calendário de aulas."}
              </p>
              <div className="empty-state-actions">
                {data.subjects.length === 0 && onNavigateToDashboard && (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={onNavigateToDashboard}
                  >
                    Ir para o Painel
                  </button>
                )}
                {onNavigateToSettings && (
                  <button
                    type="button"
                    className={
                      data.subjects.length === 0
                        ? "btn-secondary"
                        : "btn-primary"
                    }
                    onClick={onNavigateToSettings}
                  >
                    Configurar semestre
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <h2>Nenhuma aula encontrada</h2>
              <p>
                Nenhuma aula corresponde aos filtros selecionados. Ajuste o
                período ou limpe os filtros para ver todo o semestre.
              </p>
              {activeFiltersCount > 0 && (
                <div className="empty-state-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={clearFilters}
                  >
                    Limpar filtros
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="date-groups">
          {grouped.map(([date, daySessions]) => {
            const heading = formatDateHeading(date, today, yesterday);
            return (
              <section
                key={date}
                className="date-group"
                ref={(node) => {
                  if (node) groupRefs.current.set(date, node);
                  else groupRefs.current.delete(date);
                }}
              >
                <h3
                  className={`date-heading ${heading.isToday ? "date-heading--today" : ""}`}
                >
                  <span>{heading.label}</span>
                  {heading.isToday && (
                    <span className="date-today-pill">Dia atual</span>
                  )}
                </h3>

                <ul
                  className="session-list"
                  aria-label={`Aulas de ${heading.label}`}
                >
                  {daySessions.map((session) => {
                    const subject = subjects.get(session.subjectId);
                    const subjectName = subject?.name ?? "Disciplina";
                    const canMark =
                      !report && !session.cancelled && ended(session);
                    const badge = statusBadgeInfo(session);

                    return (
                      <li
                        className="session-card"
                        key={session.id}
                        style={{
                          borderLeftColor: subject?.color ?? "var(--primary)",
                        }}
                      >
                        <div className="session-info">
                          <span className="session-title">{subjectName}</span>
                          <span className="session-meta">
                            {session.start}–{session.end} · {session.hours}h
                            {session.room ? ` · ${session.room}` : ""}
                          </span>
                        </div>

                        {canMark ? (
                          <div
                            className="segmented"
                            role="group"
                            aria-label={`Situação de ${subjectName} em ${session.date} às ${session.start}`}
                          >
                            {segmentedOptions.map((option) => (
                              <button
                                key={option.status}
                                type="button"
                                className={`segmented-btn segmented-btn--${option.variant}`}
                                aria-pressed={session.status === option.status}
                                onClick={() => mark(session, option.status)}
                              >
                                {option.label}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="session-status-end">
                            <span className={badge.className}>
                              {badge.label}
                            </span>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
