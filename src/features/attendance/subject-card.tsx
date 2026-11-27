"use client";

import { useMemo } from "react";
import { ended, labels, metrics, type Session, type Subject } from "./domain";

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

const CADENCE_SLOTS = 12;

function riskTone(risk: string) {
  if (risk === "Em dia") return "success";
  if (risk === "Atenção") return "warning";
  return "danger";
}

function estimateRemainingClasses(subject: Subject, remainingHours: number) {
  if (remainingHours <= 0 || subject.slots.length === 0) return null;
  const firstHours = subject.slots[0].hours;
  const uniform = subject.slots.every((slot) => slot.hours === firstHours);
  if (!uniform || firstHours <= 0) return null;
  const count = Math.floor(remainingHours / firstHours);
  if (count <= 0) return null;
  return count === 1 ? "~1 aula" : `~${count} aulas`;
}

function formatSlotsSubtitle(subject: Subject) {
  if (subject.slots.length === 0) {
    return `${subject.total}h totais · sem horários`;
  }
  const uniqueDays = Array.from(
    new Set(subject.slots.map((slot) => weekdayShort[slot.day])),
  );
  const firstStart = subject.slots[0].start;
  const sameTime = subject.slots.every((slot) => slot.start === firstStart);
  const rooms = Array.from(
    new Set(subject.slots.map((slot) => slot.room.trim()).filter(Boolean)),
  );

  const parts = [uniqueDays.join(", ")];
  if (sameTime) parts.push(firstStart);
  if (rooms.length === 1) parts.push(rooms[0]);
  return parts.join(" · ");
}

function formatShortDate(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return `${weekdayShort[date.getDay()]}, ${String(d).padStart(2, "0")} ${monthShort[m - 1]}`;
}

function formatDayMonth(dateStr: string) {
  const [, m, d] = dateStr.split("-");
  return `${d}/${m}`;
}

export function SubjectCard({
  subject,
  sessions,
  threshold,
  onOpenAgenda,
  onOpenPending,
  onEdit,
}: {
  subject: Subject;
  sessions: Session[];
  threshold: number;
  onOpenAgenda: (subjectId: string) => void;
  onOpenPending: (subjectId: string) => void;
  onEdit: (subject: Subject) => void;
}) {
  const summary = useMemo(
    () => metrics(subject, sessions, threshold),
    [subject, sessions, threshold],
  );

  const { recentSessions, pendingCount, nextSession } = useMemo(() => {
    const mine = sessions
      .filter((s) => s.subjectId === subject.id && !s.cancelled)
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) || a.start.localeCompare(b.start),
      );
    const past: Session[] = [];
    let pending = 0;
    let next: Session | null = null;

    for (const s of mine) {
      if (ended(s)) {
        past.push(s);
        if (!s.status) pending += 1;
      } else if (!next) {
        next = s;
      }
    }

    return {
      recentSessions: past.slice(-CADENCE_SLOTS),
      pendingCount: pending,
      nextSession: next,
    };
  }, [sessions, subject.id]);

  const tone = riskTone(summary.risk);
  const usedPercent =
    subject.limit > 0
      ? Math.min(100, (summary.absent / subject.limit) * 100)
      : summary.absent > 0
        ? 100
        : 0;

  const estClasses = estimateRemainingClasses(subject, summary.remaining);
  const subtitle = formatSlotsSubtitle(subject);

  const marginHeadline =
    summary.remaining < 0
      ? `-${Math.abs(summary.remaining)}h`
      : summary.remaining === 0
        ? "0h"
        : `${summary.remaining}h`;

  const marginLabel =
    summary.remaining < 0
      ? "acima do limite"
      : summary.remaining === 0
        ? "margem esgotada"
        : "restantes";

  const marginSub = estClasses
    ? `${estClasses} · ${summary.absent}h de ${subject.limit}h usadas`
    : `${summary.absent}h de ${subject.limit}h usadas`;

  const emptyPrefixCount = Math.max(0, CADENCE_SLOTS - recentSessions.length);

  return (
    <article className="sc" style={{ ["--sc-color" as string]: subject.color }}>
      {/* Zone 1: Editorial Header */}
      <header className="sc-head">
        <div className="sc-identity">
          <span className="sc-color-bar" aria-hidden="true" />
          <div className="sc-title-group">
            <h2 className="sc-title">{subject.name}</h2>
            <span className="sc-subtitle tabular-nums">{subtitle}</span>
          </div>
        </div>
        <span className={`sc-status sc-status--${tone}`}>
          <span className="sc-status-dot" aria-hidden="true" />
          <span>{summary.risk}</span>
        </span>
      </header>

      {/* Zone 2: Split Technical Metrics */}
      <div className="sc-metrics">
        <div className="sc-metric-col">
          <div className="sc-metric-line">
            <strong
              className={`sc-margin-value ${tone !== "success" ? `sc-margin-value--${tone}` : ""}`}
            >
              {marginHeadline}
            </strong>
            <span className="sc-metric-unit">{marginLabel}</span>
          </div>
          <span className="sc-metric-sub tabular-nums">{marginSub}</span>
        </div>

        <div className="sc-metric-col sc-metric-col--right">
          <div className="sc-metric-line">
            <strong className="sc-freq-value">
              {summary.frequency === null
                ? "—"
                : `${Math.round(summary.frequency)}%`}
            </strong>
          </div>
          <span className="sc-metric-sub tabular-nums">
            frequência · {subject.total}h
          </span>
        </div>
      </div>

      {/* Zone 3: Recent Attendance Cadence Strip + Hairline Limit Meter */}
      <div className="sc-cadence">
        <div className="sc-cadence-head">
          <span className="sc-cadence-label">Cadência recente</span>
          <span className="sc-cadence-pct tabular-nums">
            {Math.round(usedPercent)}% do limite
          </span>
        </div>

        <div
          className="sc-strip"
          role="img"
          aria-label={
            recentSessions.length === 0
              ? "Nenhuma aula encerrada ainda"
              : `Últimas ${recentSessions.length} aulas encerradas de ${subject.name}`
          }
        >
          {recentSessions.map((session) => {
            const state = session.status
              ? session.status.toLowerCase()
              : "pending";
            const stateLabel = session.status
              ? labels[session.status]
              : "Pendente";
            return (
              <span
                key={session.id}
                className={`sc-tick sc-tick--${state}`}
                title={`${formatDayMonth(session.date)} · ${stateLabel}`}
              />
            );
          })}
          {Array.from({ length: emptyPrefixCount }).map((_, index) => (
            <span
              key={`empty-${index}`}
              className="sc-tick sc-tick--empty"
              aria-hidden="true"
            />
          ))}
        </div>

        <div
          className="sc-meter"
          role="progressbar"
          aria-label={`Uso do limite de faltas em ${subject.name}`}
          aria-valuenow={Math.round(usedPercent)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`sc-meter-fill sc-meter-fill--${tone}`}
            style={{ width: `${usedPercent}%` }}
          />
        </div>
      </div>

      {/* Zone 4: Contextual Footer */}
      <footer className="sc-footer">
        <div className="sc-context">
          {pendingCount > 0 ? (
            <button
              type="button"
              className="sc-pending-link"
              onClick={() => onOpenPending(subject.id)}
            >
              <span className="sc-pending-dot" aria-hidden="true" />
              <span>
                {pendingCount === 1
                  ? "1 pendente"
                  : `${pendingCount} pendentes`}
              </span>
            </button>
          ) : nextSession ? (
            <span className="sc-next-text tabular-nums">
              Próxima: {formatShortDate(nextSession.date)}
            </span>
          ) : (
            <span className="sc-next-text">Sem aulas futuras</span>
          )}
        </div>

        <div className="sc-actions">
          <button
            type="button"
            className="sc-action-btn"
            onClick={() => onOpenAgenda(subject.id)}
          >
            Agenda
          </button>
          <span className="sc-action-sep" aria-hidden="true">
            ·
          </span>
          <button
            type="button"
            className="sc-action-btn"
            onClick={() => onEdit(subject)}
          >
            Editar
          </button>
        </div>
      </footer>
    </article>
  );
}
