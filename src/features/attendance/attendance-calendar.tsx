"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import type {
  DatesSetArg,
  DayHeaderContentArg,
  EventClickArg,
  EventContentArg,
  EventInput,
} from "@fullcalendar/core";
import ptBrLocale from "@fullcalendar/core/locales/pt-br";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import listPlugin from "@fullcalendar/list";
import timeGridPlugin from "@fullcalendar/timegrid";
import {
  ended,
  localDate,
  metrics,
  type Data,
  type Session,
  type Status,
  type Subject,
} from "./domain";
import { MiniCalendar } from "./mini-calendar";
import { Modal } from "./modal";
import "./calendar.css";

type CalendarView =
  | "timeGridDay"
  | "timeGridThreeDay"
  | "timeGridWeek"
  | "dayGridMonth"
  | "listWeek";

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

function sessionStatusMeta(session: Session) {
  if (session.cancelled) {
    return {
      key: "cancelled",
      label: "Cancelada",
      badgeClass: "badge badge-neutral",
    };
  }
  if (session.status === "PRESENT") {
    return {
      key: "present",
      label: "Presença",
      badgeClass: "badge badge-success",
    };
  }
  if (session.status === "ABSENT") {
    return {
      key: "absent",
      label: "Falta",
      badgeClass: "badge badge-danger",
    };
  }
  if (session.status === "CERTIFICATE") {
    return {
      key: "certificate",
      label: "Atestado",
      badgeClass: "badge badge-info",
    };
  }
  if (!ended(session)) {
    return {
      key: "upcoming",
      label: "Agendada",
      badgeClass: "badge badge-neutral",
    };
  }
  return {
    key: "pending",
    label: "Pendente",
    badgeClass: "badge badge-warning",
  };
}

function capitalizeFirst(text: string) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function formatFullDate(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return capitalizeFirst(
    new Intl.DateTimeFormat("pt-BR", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(date),
  );
}

function toHourNumber(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) + (m || 0) / 60;
}

function formatSlotTime(hour: number) {
  const clamped = Math.max(0, Math.min(24, Math.floor(hour)));
  return `${String(clamped).padStart(2, "0")}:00:00`;
}

function riskTone(risk: string) {
  if (risk === "Em dia") return "success";
  if (risk === "Atenção") return "warning";
  return "danger";
}

export function AttendanceCalendar({
  data,
  save,
  initialSubjectId = "",
  initialOnlyPending = false,
  onEditSubject,
  onNavigateToSettings,
  onNavigateToDashboard,
}: {
  data: Data;
  save: (next: Data) => Promise<void>;
  initialSubjectId?: string;
  initialOnlyPending?: boolean;
  onEditSubject?: (subject: Subject) => void;
  onNavigateToSettings?: () => void;
  onNavigateToDashboard?: () => void;
}) {
  const calendarRef = useRef<FullCalendar>(null);
  const [isMobile, setIsMobile] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 767px)").matches,
  );
  const [view, setView] = useState<CalendarView>(() =>
    typeof window !== "undefined" &&
    window.matchMedia("(max-width: 767px)").matches
      ? "timeGridThreeDay"
      : "timeGridWeek",
  );
  const [activeDate, setActiveDate] = useState(() => localDate());
  const [toolbarTitle, setToolbarTitle] = useState("");
  const [onlyPending, setOnlyPending] = useState(initialOnlyPending);
  const [hiddenSubjects, setHiddenSubjects] = useState<Set<string>>(() => {
    if (!initialSubjectId) return new Set();
    return new Set(
      data.subjects.filter((s) => s.id !== initialSubjectId).map((s) => s.id),
    );
  });
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null,
  );

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = (e: MediaQueryListEvent) => {
      setIsMobile(e.matches);
      const api = calendarRef.current?.getApi();
      if (!api) return;
      if (e.matches && api.view.type === "timeGridWeek") {
        api.changeView("timeGridThreeDay");
        setView("timeGridThreeDay");
      } else if (!e.matches && api.view.type === "timeGridThreeDay") {
        api.changeView("timeGridWeek");
        setView("timeGridWeek");
      }
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (initialSubjectId) {
      setHiddenSubjects(
        new Set(
          data.subjects
            .filter((s) => s.id !== initialSubjectId)
            .map((s) => s.id),
        ),
      );
    } else {
      setHiddenSubjects(new Set());
    }
  }, [initialSubjectId, data.subjects]);

  useEffect(() => {
    setOnlyPending(initialOnlyPending);
  }, [initialOnlyPending]);

  const subjectsMap = useMemo(
    () => new Map(data.subjects.map((subject) => [subject.id, subject])),
    [data.subjects],
  );

  const pendingSessions = useMemo(
    () =>
      data.sessions
        .filter(
          (session) =>
            !session.cancelled &&
            !session.status &&
            ended(session) &&
            !hiddenSubjects.has(session.subjectId),
        )
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) || a.start.localeCompare(b.start),
        ),
    [data.sessions, hiddenSubjects],
  );

  // Jump straight to the first pending session date when arriving from "Registrar agora"
  useEffect(() => {
    if (!initialOnlyPending || pendingSessions.length === 0) return;
    const target = pendingSessions[pendingSessions.length - 1]?.date;
    if (!target) return;
    const timer = window.setTimeout(() => {
      const api = calendarRef.current?.getApi();
      if (api) {
        api.gotoDate(target);
        setActiveDate(target);
      }
    }, 60);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOnlyPending]);

  const visibleSessions = useMemo(
    () =>
      data.sessions.filter((session) => {
        if (hiddenSubjects.has(session.subjectId)) return false;
        if (onlyPending) {
          return !session.cancelled && !session.status && ended(session);
        }
        return true;
      }),
    [data.sessions, hiddenSubjects, onlyPending],
  );

  const sessionDates = useMemo(
    () => new Set(visibleSessions.map((s) => s.date)),
    [visibleSessions],
  );

  const pendingDates = useMemo(
    () => new Set(pendingSessions.map((s) => s.date)),
    [pendingSessions],
  );

  const { slotMinTime, slotMaxTime, scrollTime } = useMemo(() => {
    if (data.sessions.length === 0) {
      return {
        slotMinTime: "07:00:00",
        slotMaxTime: "23:00:00",
        scrollTime: "08:00:00",
      };
    }
    let minH = 24;
    let maxH = 0;
    for (const s of data.sessions) {
      minH = Math.min(minH, toHourNumber(s.start));
      maxH = Math.max(maxH, toHourNumber(s.end));
    }
    const startH = Math.max(0, Math.floor(minH) - 1);
    const endH = Math.min(24, Math.ceil(maxH) + 1);
    // Ensure at least an 8-hour visual span for balanced timeGrid proportions
    const adjustedStart = endH - startH < 8 ? Math.max(0, endH - 8) : startH;
    const adjustedEnd =
      endH - adjustedStart < 8 ? Math.min(24, adjustedStart + 8) : endH;

    return {
      slotMinTime: formatSlotTime(adjustedStart),
      slotMaxTime: formatSlotTime(adjustedEnd),
      scrollTime: formatSlotTime(Math.max(adjustedStart, Math.floor(minH) - 1)),
    };
  }, [data.sessions]);

  const events: EventInput[] = useMemo(
    () =>
      visibleSessions.map((session) => {
        const subject = subjectsMap.get(session.subjectId);
        return {
          id: session.id,
          title: subject?.name ?? "Disciplina",
          start: `${session.date}T${session.start}:00`,
          end: `${session.date}T${session.end}:00`,
          extendedProps: {
            session,
            subject,
          },
        };
      }),
    [visibleSessions, subjectsMap],
  );

  const selectedSession = useMemo(
    () =>
      selectedSessionId
        ? (data.sessions.find((s) => s.id === selectedSessionId) ?? null)
        : null,
    [data.sessions, selectedSessionId],
  );

  const selectedSubject = selectedSession
    ? (subjectsMap.get(selectedSession.subjectId) ?? null)
    : null;

  const selectedSummary = useMemo(
    () =>
      selectedSubject
        ? metrics(selectedSubject, data.sessions, data.threshold)
        : null,
    [selectedSubject, data.sessions, data.threshold],
  );

  function markSession(session: Session, status?: Status) {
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

  function toggleSubject(subjectId: string) {
    setHiddenSubjects((prev) => {
      const next = new Set(prev);
      if (next.has(subjectId)) next.delete(subjectId);
      else next.add(subjectId);
      return next;
    });
  }

  function handleChangeView(nextView: CalendarView) {
    setView(nextView);
    calendarRef.current?.getApi().changeView(nextView);
  }

  function handleNavigate(action: "today" | "prev" | "next") {
    const api = calendarRef.current?.getApi();
    if (!api) return;
    if (action === "today") api.today();
    else if (action === "prev") api.prev();
    else api.next();
  }

  function handleGotoDate(dateStr: string) {
    setActiveDate(dateStr);
    calendarRef.current?.getApi().gotoDate(dateStr);
  }

  function openNextPending(excludeId?: string) {
    const next = pendingSessions.find((s) => s.id !== excludeId);
    if (!next) {
      setSelectedSessionId(null);
      return;
    }
    handleGotoDate(next.date);
    setSelectedSessionId(next.id);
  }

  function handleDatesSet(arg: DatesSetArg) {
    setToolbarTitle(capitalizeFirst(arg.view.title));
    const current = calendarRef.current?.getApi().getDate();
    if (current) {
      setActiveDate(localDate(current));
    }
  }

  function handleEventClick(arg: EventClickArg) {
    const session = arg.event.extendedProps.session as Session | undefined;
    if (session) {
      setSelectedSessionId(session.id);
    }
  }

  function renderDayHeader(arg: DayHeaderContentArg) {
    const dayName = weekdayShort[arg.dow];
    if (arg.view.type === "dayGridMonth") {
      return (
        <span
          className={`fc-gcal-weekday ${arg.isToday ? "fc-gcal-weekday--today" : ""}`}
        >
          {dayName}
        </span>
      );
    }
    return (
      <div className="fc-gcal-header">
        <span
          className={`fc-gcal-weekday ${arg.isToday ? "fc-gcal-weekday--today" : ""}`}
        >
          {dayName}
        </span>
        <span
          className={`fc-gcal-daynum ${arg.isToday ? "fc-gcal-daynum--today" : ""}`}
        >
          {arg.date.getDate()}
        </span>
      </div>
    );
  }

  function renderEventContent(arg: EventContentArg) {
    const session = arg.event.extendedProps.session as Session | undefined;
    const subject = arg.event.extendedProps.subject as Subject | undefined;
    if (!session) return null;

    const status = sessionStatusMeta(session);
    const color = subject?.color ?? "#2952cc";

    if (arg.view.type === "listWeek") {
      return (
        <div className="cal-list-row">
          <div className="cal-list-copy">
            <span className="cal-list-title">{arg.event.title}</span>
            <span className="cal-list-sub">
              {session.hours}h{session.room ? ` · ${session.room}` : ""}
            </span>
          </div>
          <span className={status.badgeClass}>{status.label}</span>
        </div>
      );
    }

    if (arg.view.type === "dayGridMonth") {
      return (
        <div
          className={`cal-event cal-event--month cal-event--${status.key}`}
          style={{ ["--event-color" as string]: color }}
        >
          <span className="cal-event-time">{session.start}</span>
          <span className="cal-event-title">{arg.event.title}</span>
          <span
            className={`cal-event-status-dot cal-event-status-dot--${status.key}`}
            title={status.label}
            aria-label={status.label}
          />
        </div>
      );
    }

    return (
      <div
        className={`cal-event cal-event--${status.key}`}
        style={{ ["--event-color" as string]: color }}
      >
        <div className="cal-event-top">
          <span className="cal-event-title">{arg.event.title}</span>
        </div>
        <span className="cal-event-time">
          {session.start}–{session.end}
          {session.room ? ` · ${session.room}` : ""}
        </span>
        <span className={`cal-event-pill cal-event-pill--${status.key}`}>
          {status.label}
        </span>
      </div>
    );
  }

  const missingSetup =
    data.subjects.length === 0 || !data.semester.start || !data.semester.end;

  if (missingSetup && data.sessions.length === 0) {
    return (
      <div className="empty-state">
        <h2>Sua agenda ainda está vazia</h2>
        <p>
          {data.subjects.length === 0
            ? "Cadastre suas disciplinas com horários semanais e configure as datas do semestre para visualizar o calendário de aulas."
            : "Defina as datas de início e término do semestre em Configurações para preencher a grade da agenda automaticamente."}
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
                data.subjects.length === 0 ? "btn-secondary" : "btn-primary"
              }
              onClick={onNavigateToSettings}
            >
              Configurar semestre
            </button>
          )}
        </div>
      </div>
    );
  }

  const viewOptions: { id: CalendarView; label: string }[] = isMobile
    ? [
        { id: "timeGridDay", label: "Dia" },
        { id: "timeGridThreeDay", label: "3 dias" },
        { id: "dayGridMonth", label: "Mês" },
        { id: "listWeek", label: "Lista" },
      ]
    : [
        { id: "timeGridDay", label: "Dia" },
        { id: "timeGridWeek", label: "Semana" },
        { id: "dayGridMonth", label: "Mês" },
        { id: "listWeek", label: "Lista" },
      ];

  const selectedMeta = selectedSession
    ? sessionStatusMeta(selectedSession)
    : null;
  const canMarkSelected =
    selectedSession !== null &&
    !selectedSession.cancelled &&
    ended(selectedSession);
  const otherPendingCount = selectedSession
    ? pendingSessions.filter((s) => s.id !== selectedSession.id).length
    : pendingSessions.length;

  return (
    <>
      <section className="cal-shell" aria-label="Calendário de aulas">
        {/* Google Calendar–Style Toolbar */}
        <div className="cal-toolbar">
          <div className="cal-toolbar-left">
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => handleNavigate("today")}
            >
              Hoje
            </button>
            <div className="cal-nav-arrows">
              <button
                type="button"
                className="cal-arrow-btn"
                aria-label="Período anterior"
                onClick={() => handleNavigate("prev")}
              >
                ‹
              </button>
              <button
                type="button"
                className="cal-arrow-btn"
                aria-label="Próximo período"
                onClick={() => handleNavigate("next")}
              >
                ›
              </button>
            </div>
            <h2 className="cal-period-title">{toolbarTitle}</h2>
          </div>

          <div className="cal-toolbar-right">
            <div
              className="cal-view-switcher"
              role="group"
              aria-label="Visualização do calendário"
            >
              {viewOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="cal-view-btn"
                  aria-pressed={view === opt.id}
                  onClick={() => handleChangeView(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile / Tablet Compact Subject & Pending Strip */}
        <div className="cal-mobile-bar" aria-label="Filtrar disciplinas">
          {pendingSessions.length > 0 && (
            <button
              type="button"
              className="cal-subject-chip cal-subject-chip--pending"
              aria-pressed={onlyPending}
              onClick={() => {
                const next = !onlyPending;
                setOnlyPending(next);
                if (next && pendingSessions[0]) {
                  handleGotoDate(
                    pendingSessions[pendingSessions.length - 1].date,
                  );
                }
              }}
            >
              Pendentes ({pendingSessions.length})
            </button>
          )}
          {data.subjects.map((subject) => {
            const active = !hiddenSubjects.has(subject.id);
            return (
              <button
                key={subject.id}
                type="button"
                className="cal-subject-chip"
                style={{ ["--chip-color" as string]: subject.color }}
                aria-pressed={active}
                onClick={() => toggleSubject(subject.id)}
              >
                <span className="cal-chip-dot" aria-hidden="true" />
                <span>{subject.name}</span>
              </button>
            );
          })}
        </div>

        {/* Quick Pending Queue Strip when filtering pending or on mobile */}
        {pendingSessions.length > 0 && onlyPending && (
          <div className="cal-pending-bar" role="status">
            <span>
              Exibindo apenas{" "}
              <strong>
                {pendingSessions.length === 1
                  ? "1 aula pendente"
                  : `${pendingSessions.length} aulas pendentes`}
              </strong>
              .
            </span>
            <div className="cal-pending-actions">
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => openNextPending()}
              >
                Registrar pendente
              </button>
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => setOnlyPending(false)}
              >
                Mostrar todas
              </button>
            </div>
          </div>
        )}

        <div className="cal-layout">
          {/* Desktop Left Rail: Mini-Calendar + "Minhas disciplinas" + Pending */}
          <aside className="cal-aside" aria-label="Controles do calendário">
            <MiniCalendar
              activeDate={activeDate}
              sessionDates={sessionDates}
              pendingDates={pendingDates}
              onSelectDate={handleGotoDate}
            />

            <div className="cal-aside-section">
              <div className="cal-aside-head">
                <span className="cal-aside-heading">Minhas disciplinas</span>
                {hiddenSubjects.size > 0 && (
                  <button
                    type="button"
                    className="cal-aside-link"
                    onClick={() => setHiddenSubjects(new Set())}
                  >
                    Todas
                  </button>
                )}
              </div>

              <div className="cal-subject-list">
                {data.subjects.map((subject) => {
                  const checked = !hiddenSubjects.has(subject.id);
                  return (
                    <label
                      key={subject.id}
                      className="cal-subject-check"
                      style={{ ["--subj-color" as string]: subject.color }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSubject(subject.id)}
                      />
                      <span className="cal-subject-check-name">
                        {subject.name}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {pendingSessions.length > 0 && (
              <div className="cal-aside-pending">
                <span className="cal-aside-pending-title">
                  {pendingSessions.length === 1
                    ? "1 aula sem registro"
                    : `${pendingSessions.length} aulas sem registro`}
                </span>
                <span className="cal-aside-pending-desc">
                  Resolva rapidamente suas presenças pendentes sem sair da
                  agenda.
                </span>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => openNextPending()}
                >
                  Registrar próxima
                </button>
              </div>
            )}
          </aside>

          {/* Main FullCalendar Area */}
          <div className="cal-main">
            <FullCalendar
              ref={calendarRef}
              plugins={[
                dayGridPlugin,
                timeGridPlugin,
                listPlugin,
                interactionPlugin,
              ]}
              locale={ptBrLocale}
              headerToolbar={false}
              initialView={view}
              views={{
                timeGridThreeDay: {
                  type: "timeGrid",
                  duration: { days: 3 },
                },
              }}
              events={events}
              nowIndicator={true}
              allDaySlot={false}
              firstDay={0}
              slotMinTime={slotMinTime}
              slotMaxTime={slotMaxTime}
              scrollTime={scrollTime}
              slotLabelFormat={{
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
              }}
              eventTimeFormat={{
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
              }}
              height="auto"
              contentHeight={view === "dayGridMonth" ? "auto" : 620}
              expandRows={true}
              stickyHeaderDates={true}
              dayMaxEvents={3}
              noEventsText="Nenhuma aula neste período."
              dayHeaderContent={renderDayHeader}
              eventContent={renderEventContent}
              datesSet={handleDatesSet}
              eventClick={handleEventClick}
            />
          </div>
        </div>
      </section>

      {/* Google Calendar–Style Event Details & 1-Tap Attendance Modal */}
      <Modal
        open={selectedSession !== null}
        variant="dialog"
        title={selectedSubject?.name ?? "Detalhes da aula"}
        description={
          selectedSession
            ? `${selectedSession.hours}h de aula${selectedSession.room ? ` · ${selectedSession.room}` : ""}`
            : undefined
        }
        onClose={() => setSelectedSessionId(null)}
        footer={
          <div className="session-detail-footer-spread">
            <div>
              {selectedSubject && onEditSubject && (
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => {
                    const subj = selectedSubject;
                    setSelectedSessionId(null);
                    onEditSubject(subj);
                  }}
                >
                  Editar disciplina
                </button>
              )}
            </div>
            <div className="cal-pending-actions">
              {otherPendingCount > 0 && (
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() =>
                    openNextPending(selectedSession?.id ?? undefined)
                  }
                >
                  Próxima pendente ({otherPendingCount})
                </button>
              )}
              <button
                type="button"
                className="btn-primary btn-sm"
                onClick={() => setSelectedSessionId(null)}
              >
                Concluir
              </button>
            </div>
          </div>
        }
      >
        {selectedSession && selectedMeta && (
          <div className="session-detail">
            <div
              className="session-detail-banner"
              style={{
                borderLeftColor: selectedSubject?.color ?? "var(--primary)",
              }}
            >
              <div className="session-detail-meta">
                <span className="session-detail-date">
                  {formatFullDate(selectedSession.date)}
                </span>
                <span className="session-detail-time">
                  {selectedSession.start} – {selectedSession.end} ·{" "}
                  {selectedSession.hours}h
                  {selectedSession.room ? ` · ${selectedSession.room}` : ""}
                </span>
              </div>
              <span className={selectedMeta.badgeClass}>
                {selectedMeta.label}
              </span>
            </div>

            {canMarkSelected ? (
              <div className="session-detail-mark">
                <span className="session-detail-label">
                  Registrar situação desta aula
                </span>
                <div
                  className="segmented"
                  role="group"
                  aria-label="Registrar situação da aula"
                >
                  {segmentedOptions.map((option) => (
                    <button
                      key={option.status}
                      type="button"
                      className={`segmented-btn segmented-btn--${option.variant}`}
                      aria-pressed={selectedSession.status === option.status}
                      onClick={() =>
                        markSession(selectedSession, option.status)
                      }
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <span className="session-detail-hint">
                  Toque novamente na opção selecionada para voltar a pendente.
                </span>
              </div>
            ) : (
              <div className="alert alert-info">
                <span className="alert-desc">
                  {selectedSession.cancelled
                    ? "Esta aula foi marcada como cancelada e não entra nos cálculos."
                    : "Esta aula ainda não foi encerrada. Você poderá registrar sua presença assim que terminar."}
                </span>
              </div>
            )}

            {selectedSubject && selectedSummary && (
              <div className="session-detail-summary">
                <div className="session-detail-summary-head">
                  <span>Situação da disciplina</span>
                  <span
                    className={`badge badge-${riskTone(selectedSummary.risk)}`}
                  >
                    {selectedSummary.risk}
                  </span>
                </div>
                {(() => {
                  const tone = riskTone(selectedSummary.risk);
                  const usedPct =
                    selectedSubject.limit > 0
                      ? Math.min(
                          100,
                          (selectedSummary.absent / selectedSubject.limit) *
                            100,
                        )
                      : selectedSummary.absent > 0
                        ? 100
                        : 0;
                  return (
                    <>
                      <div className="progress-track">
                        <div
                          className={`progress-fill progress-fill--${tone}`}
                          style={{ width: `${usedPct}%` }}
                        />
                      </div>
                      <div className="progress-caption">
                        <span>
                          Faltas: {selectedSummary.absent}h de{" "}
                          {selectedSubject.limit}h
                        </span>
                        <span>
                          {selectedSummary.remaining < 0
                            ? `Ultrapassado em ${Math.abs(selectedSummary.remaining)}h`
                            : selectedSummary.remaining === 0
                              ? "Margem esgotada"
                              : `Restam ${selectedSummary.remaining}h`}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
