import { useState } from "react";
import { ended, labels, type Data, type Session, type Status } from "./domain";

export function SessionList({
  data,
  report,
  save,
}: {
  data: Data;
  report: boolean;
  save: (next: Data) => Promise<void>;
}) {
  const subjects = new Map(
    data.subjects.map((subject) => [subject.id, subject]),
  );
  const [filter, setFilter] = useState("");
  const [kind, setKind] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const sessions = data.sessions
    .filter(
      (session) =>
        (!filter || session.subjectId === filter) &&
        (!kind || (session.status ?? "pending") === kind) &&
        (!from || session.date >= from) &&
        (!to || session.date <= to),
    )
    .sort(
      (a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start),
    );

  function mark(session: Session, status?: Status) {
    if (session.cancelled || !ended(session) || session.status === status)
      return;
    void save({
      ...data,
      sessions: data.sessions.map((item) =>
        item.id === session.id
          ? {
              ...item,
              status,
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
      s.cancelled ? "Cancelada" : s.status ? labels[s.status] : "Pendente",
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

  return (
    <>
      <div className="panel fields">
        <label>
          Disciplina
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Todas</option>
            {data.subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Situação
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Todas</option>
            <option value="pending">Pendente</option>
            {Object.entries(labels).map(([status, label]) => (
              <option key={status} value={status}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          De
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          Até
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
      </div>
      {report && (
        <div className="actions">
          <button onClick={exportCsv}>Baixar CSV</button>
        </div>
      )}
      {sessions.length === 0 && (
        <p className="panel">Nenhuma aula no período selecionado.</p>
      )}
      <ul className="session-list" aria-label="Aulas">
        {sessions.map((session) => (
          <li className="panel session" key={session.id}>
            <div>
              <h2>{subjects.get(session.subjectId)?.name ?? "Disciplina"}</h2>
              <p>
                {session.date.split("-").reverse().join("/")} · {session.start}–
                {session.end}
                {session.room && " · " + session.room}
              </p>
            </div>
            {!report && !session.cancelled && ended(session) ? (
              <label>
                Situação
                <select
                  aria-label={
                    "Situação de " +
                    (subjects.get(session.subjectId)?.name ?? "aula") +
                    " em " +
                    session.date +
                    " às " +
                    session.start
                  }
                  value={session.status ?? ""}
                  onChange={(e) =>
                    mark(
                      session,
                      (e.target.value || undefined) as Status | undefined,
                    )
                  }
                >
                  <option value="">Pendente</option>
                  {Object.entries(labels).map(([status, label]) => (
                    <option key={status} value={status}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <span>
                {session.cancelled
                  ? "Cancelada"
                  : session.status
                    ? labels[session.status]
                    : "Pendente"}
              </span>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
