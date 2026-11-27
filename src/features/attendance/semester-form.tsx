"use client";

import { useState } from "react";
import { localDate, reconcile, type Data } from "./domain";

export function SemesterForm({
  data,
  save,
  onSaved,
}: {
  data: Data;
  save: (next: Data) => Promise<void>;
  onSaved?: () => void;
}) {
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    <form
      className="form-stack form-narrow"
      onSubmit={async (event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const semester = {
          name: String(fields.get("name")).trim(),
          start: String(fields.get("start")),
          end: String(fields.get("end")),
        };
        if (semester.start > semester.end) {
          setMessage(
            "A data final deve ser igual ou posterior à data inicial.",
          );
          return;
        }
        setMessage("");
        setSaving(true);
        try {
          await save(
            reconcile({
              ...data,
              semester,
              threshold: Number(fields.get("threshold")),
              reminders: fields.has("reminders"),
            }),
          );
          onSaved?.();
        } finally {
          setSaving(false);
        }
      }}
    >
      {message && (
        <div className="alert alert-danger" role="alert">
          <div className="alert-body">
            <span className="alert-title">Período inválido</span>
            <span className="alert-desc">{message}</span>
          </div>
        </div>
      )}

      <section className="panel form-section">
        <div>
          <h2>Período letivo</h2>
          <p className="form-section-desc">
            As datas de início e fim determinam automaticamente quais aulas
            aparecem na sua agenda.
          </p>
        </div>

        <label className="field">
          Nome do semestre
          <input
            name="name"
            required
            placeholder="Ex.: 2026.2"
            defaultValue={data.semester.name}
          />
        </label>

        <div className="form-grid-2">
          <label className="field">
            Data de início
            <input
              name="start"
              type="date"
              required
              defaultValue={data.semester.start || localDate()}
            />
          </label>

          <label className="field">
            Data de término
            <input
              name="end"
              type="date"
              required
              defaultValue={data.semester.end}
            />
          </label>
        </div>
      </section>

      <section className="panel form-section">
        <div>
          <h2>Alertas e lembretes</h2>
          <p className="form-section-desc">
            Personalize como o PresençaAtiva sinaliza riscos e aulas pendentes.
          </p>
        </div>

        <div className="field">
          <label htmlFor="semester-threshold">
            Alerta de faltas restantes (%)
          </label>
          <input
            id="semester-threshold"
            name="threshold"
            type="number"
            min="0"
            max="100"
            required
            defaultValue={data.threshold}
          />
          <span className="field-hint">
            Destaca a disciplina como &ldquo;Atenção&rdquo; quando restar esse
            percentual ou menos do seu limite de faltas.
          </span>
        </div>

        <label className="check-card">
          <input
            name="reminders"
            type="checkbox"
            defaultChecked={data.reminders}
          />
          <span className="check-card-copy">
            <span className="check-card-title">
              Exibir lembrete de aulas sem registro
            </span>
            <span className="check-card-desc">
              Mostra um aviso no topo do Painel sempre que houver aulas
              encerradas aguardando confirmação.
            </span>
          </span>
        </label>
      </section>

      <div className="page-header-actions">
        <button className="btn-primary" disabled={saving}>
          {saving ? "Salvando…" : "Salvar configurações"}
        </button>
      </div>
    </form>
  );
}
