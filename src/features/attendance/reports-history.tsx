"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCheck2,
  XCircle,
} from "lucide-react";
import { ended, type Session, type Subject } from "./domain";

export type HistoryFilter =
  "" | "PRESENT" | "ABSENT" | "CERTIFICATE" | "pending";

const PAGE_SIZE = 8;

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

function parseDateParts(dateStr: string) {
  const [year, month, day] = dateStr.split("-").map(Number);
  const parsed = new Date(year, month - 1, day, 12, 0, 0);
  return {
    dayStr: `${String(day).padStart(2, "0")} ${monthShort[month - 1]}`,
    weekday: weekdayShort[parsed.getDay()],
    monthKey: `${year}-${String(month).padStart(2, "0")}`,
    monthLabel: `${monthFull[month - 1]} ${year}`,
  };
}

function renderStatusCell(session: Session) {
  if (session.cancelled) {
    return (
      <span className="hstatus hstatus--muted">
        <XCircle size={14} aria-hidden="true" />
        Cancelada
      </span>
    );
  }
  if (session.status === "PRESENT") {
    return (
      <span className="hstatus hstatus--present">
        <Check size={14} strokeWidth={2.4} aria-hidden="true" />
        Presença
      </span>
    );
  }
  if (session.status === "ABSENT") {
    return (
      <span className="hstatus hstatus--absent">
        <AlertCircle size={13} aria-hidden="true" />
        Falta
      </span>
    );
  }
  if (session.status === "CERTIFICATE") {
    return (
      <span className="hstatus hstatus--cert">
        <FileCheck2 size={13} aria-hidden="true" />
        Atestado
      </span>
    );
  }
  if (!ended(session)) {
    return (
      <span className="hstatus hstatus--muted">
        <CalendarClock size={13} aria-hidden="true" />
        Agendada
      </span>
    );
  }
  return (
    <span className="hstatus hstatus--pending">
      <Clock size={13} aria-hidden="true" />
      Pendente
    </span>
  );
}

export function ReportsHistory({
  baseSessions,
  filteredSessions,
  subjectsMap,
  historyFilter,
  onHistoryFilterChange,
  includeUpcoming,
  onIncludeUpcomingChange,
  hasGlobalFilter,
  onClearAllFilters,
  onOpenAgenda,
}: {
  baseSessions: Session[];
  filteredSessions: Session[];
  subjectsMap: Map<string, Subject>;
  historyFilter: HistoryFilter;
  onHistoryFilterChange: (next: HistoryFilter) => void;
  includeUpcoming: boolean;
  onIncludeUpcomingChange: (next: boolean) => void;
  hasGlobalFilter: boolean;
  onClearAllFilters: () => void;
  onOpenAgenda: (preset: { subjectId?: string; onlyPending?: boolean }) => void;
}) {
  const [page, setPage] = useState(1);

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let certificate = 0;
    let pending = 0;

    for (const s of baseSessions) {
      if (s.status === "PRESENT") present += 1;
      else if (s.status === "ABSENT") absent += 1;
      else if (s.status === "CERTIFICATE") certificate += 1;
      else if (!s.cancelled && ended(s)) pending += 1;
    }

    return {
      all: baseSessions.length,
      PRESENT: present,
      ABSENT: absent,
      CERTIFICATE: certificate,
      pending,
    };
  }, [baseSessions]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredSessions.length / PAGE_SIZE),
  );
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [historyFilter, includeUpcoming, baseSessions.length]);

  const pageSlice = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredSessions.slice(start, start + PAGE_SIZE);
  }, [filteredSessions, safePage]);

  const groupedByMonth = useMemo(() => {
    const map = new Map<string, { label: string; items: Session[] }>();
    for (const session of pageSlice) {
      const { monthKey, monthLabel } = parseDateParts(session.date);
      const group = map.get(monthKey);
      if (group) group.items.push(session);
      else map.set(monthKey, { label: monthLabel, items: [session] });
    }
    return Array.from(map.entries());
  }, [pageSlice]);

  const rangeStart =
    filteredSessions.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(safePage * PAGE_SIZE, filteredSessions.length);

  const filterTabs: { value: HistoryFilter; label: string; count: number }[] = [
    { value: "", label: "Todas", count: counts.all },
    { value: "PRESENT", label: "Presenças", count: counts.PRESENT },
    { value: "ABSENT", label: "Faltas", count: counts.ABSENT },
    { value: "CERTIFICATE", label: "Atestados", count: counts.CERTIFICATE },
    { value: "pending", label: "Pendentes", count: counts.pending },
  ];

  return (
    <section
      className="panel history-panel"
      aria-label="Histórico detalhado de aulas"
    >
      {/* Top Bar: Title + Quiet Controls */}
      <div className="history-header">
        <div className="history-title-group">
          <h2>Histórico de aulas</h2>
          <span className="history-count-pill tabular-nums">
            {filteredSessions.length}
          </span>
        </div>

        <div className="history-controls">
          <div
            className="chart-toggle history-tabs"
            role="group"
            aria-label="Filtrar histórico por situação"
          >
            {filterTabs.map((tab) => (
              <button
                key={tab.value || "all"}
                type="button"
                className="chart-toggle-btn history-tab-btn"
                aria-pressed={historyFilter === tab.value}
                onClick={() => onHistoryFilterChange(tab.value)}
              >
                <span>{tab.label}</span>
                {tab.value !== "" && tab.count > 0 && (
                  <span className="history-tab-count tabular-nums">
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="history-upcoming-btn"
            aria-pressed={includeUpcoming}
            onClick={() => onIncludeUpcomingChange(!includeUpcoming)}
            title="Mostrar também aulas futuras agendadas"
          >
            <CalendarClock size={14} aria-hidden="true" />
            <span>Agendadas</span>
          </button>
        </div>
      </div>

      {/* Body: Clean Chronological Ledger */}
      {filteredSessions.length === 0 ? (
        <div className="history-empty">
          <p>
            Nenhuma aula encontrada com este filtro.
            {!includeUpcoming &&
              " Ative 'Agendadas' para consultar aulas futuras."}
          </p>
          {(historyFilter || hasGlobalFilter) && (
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={onClearAllFilters}
            >
              Limpar filtros
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="ledger">
            {groupedByMonth.map(([monthKey, group]) => (
              <div key={monthKey} className="ledger-month">
                <div className="ledger-month-label">{group.label}</div>

                <ul
                  className="ledger-rows"
                  aria-label={`Aulas de ${group.label}`}
                >
                  {group.items.map((session) => {
                    const subject = subjectsMap.get(session.subjectId);
                    const { dayStr, weekday } = parseDateParts(session.date);
                    const isPending =
                      !session.status && !session.cancelled && ended(session);

                    return (
                      <li key={session.id} className="ledger-row">
                        <div className="ledger-date tabular-nums">
                          <span className="ledger-date-day">{dayStr}</span>
                          <span className="ledger-date-wd">{weekday}</span>
                        </div>

                        <div className="ledger-subject">
                          <span
                            className="ledger-dot"
                            style={{
                              backgroundColor:
                                subject?.color ?? "var(--primary)",
                            }}
                            aria-hidden="true"
                          />
                          <div className="ledger-subject-copy">
                            <span className="ledger-subject-name">
                              {subject?.name ?? "Disciplina"}
                            </span>
                            <span className="ledger-meta tabular-nums">
                              <span className="ledger-meta-date">
                                {weekday}, {dayStr} ·{" "}
                              </span>
                              {session.start}–{session.end}
                              {session.room ? ` · ${session.room}` : ""}
                              <span className="ledger-meta-hours">
                                {" "}
                                · {session.hours}h
                              </span>
                            </span>
                          </div>
                        </div>

                        <span className="ledger-hours tabular-nums">
                          {session.hours}h
                        </span>

                        <div className="ledger-status">
                          {isPending ? (
                            <button
                              type="button"
                              className="hstatus hstatus--pending hstatus--action"
                              onClick={() =>
                                onOpenAgenda({
                                  subjectId: session.subjectId,
                                  onlyPending: true,
                                })
                              }
                              title="Abrir pendência na Agenda para registrar"
                            >
                              <Clock size={13} aria-hidden="true" />
                              Pendente
                            </button>
                          ) : (
                            renderStatusCell(session)
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>

          {/* Minimal Footer Pagination */}
          {totalPages > 1 && (
            <div className="ledger-footer">
              <span className="ledger-range tabular-nums">
                {rangeStart}–{rangeEnd} de {filteredSessions.length}
              </span>
              <div className="ledger-pager">
                <button
                  type="button"
                  className="btn-ghost btn-sm ledger-page-btn"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Página anterior"
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                  <span>Anterior</span>
                </button>
                <span className="ledger-page-indicator tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  className="btn-ghost btn-sm ledger-page-btn"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Próxima página"
                >
                  <span>Próxima</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
