"use client";

import { useEffect, useMemo, useState } from "react";
import { localDate } from "./domain";

const monthNames = [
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

const weekdayInitials = ["D", "S", "T", "Q", "Q", "S", "S"];

export function MiniCalendar({
  activeDate,
  sessionDates,
  pendingDates,
  onSelectDate,
}: {
  activeDate: string;
  sessionDates: Set<string>;
  pendingDates: Set<string>;
  onSelectDate: (dateStr: string) => void;
}) {
  const today = localDate();
  const [viewYear, setViewYear] = useState(() =>
    Number((activeDate || today).slice(0, 4)),
  );
  const [viewMonth, setViewMonth] = useState(
    () => Number((activeDate || today).slice(5, 7)) - 1,
  );

  useEffect(() => {
    if (!activeDate) return;
    setViewYear(Number(activeDate.slice(0, 4)));
    setViewMonth(Number(activeDate.slice(5, 7)) - 1);
  }, [activeDate]);

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = firstDay.getDay();
    const gridStart = new Date(viewYear, viewMonth, 1 - startOffset);
    const list: { dateStr: string; day: number; inMonth: boolean }[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + i,
      );
      list.push({
        dateStr: localDate(d),
        day: d.getDate(),
        inMonth: d.getMonth() === viewMonth,
      });
    }
    return list;
  }, [viewYear, viewMonth]);

  function stepMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  return (
    <div className="mini-cal" aria-label="Calendário mensal rápido">
      <div className="mini-cal-header">
        <span className="mini-cal-title">
          {monthNames[viewMonth]} {viewYear}
        </span>
        <div className="mini-cal-arrows">
          <button
            type="button"
            className="mini-cal-arrow"
            aria-label="Mês anterior"
            onClick={() => stepMonth(-1)}
          >
            ‹
          </button>
          <button
            type="button"
            className="mini-cal-arrow"
            aria-label="Próximo mês"
            onClick={() => stepMonth(1)}
          >
            ›
          </button>
        </div>
      </div>

      <div className="mini-cal-weekdays" aria-hidden="true">
        {weekdayInitials.map((letter, idx) => (
          <span key={idx}>{letter}</span>
        ))}
      </div>

      <div className="mini-cal-grid">
        {cells.map((cell) => {
          const isToday = cell.dateStr === today;
          const isSelected = cell.dateStr === activeDate;
          const hasPending = pendingDates.has(cell.dateStr);
          const hasSession = sessionDates.has(cell.dateStr);

          return (
            <button
              key={cell.dateStr}
              type="button"
              className={[
                "mini-cal-day",
                !cell.inMonth && "mini-cal-day--outside",
                isSelected && "mini-cal-day--selected",
                isToday && "mini-cal-day--today",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-label={`Ir para ${cell.dateStr.split("-").reverse().join("/")}`}
              aria-current={isToday ? "date" : undefined}
              onClick={() => onSelectDate(cell.dateStr)}
            >
              <span>{cell.day}</span>
              {(hasPending || hasSession) && (
                <span
                  className={`mini-cal-dot ${hasPending ? "mini-cal-dot--pending" : ""}`}
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
