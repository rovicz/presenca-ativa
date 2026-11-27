"use client";

import { useState, type FormEvent } from "react";
import { type Subject } from "./domain";

const weekdays = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];

const colorSwatches = [
  { hex: "#2952CC", label: "Azul" },
  { hex: "#0F766E", label: "Petróleo" },
  { hex: "#15803D", label: "Verde" },
  { hex: "#7C3AED", label: "Violeta" },
  { hex: "#C2410C", label: "Terracota" },
  { hex: "#BE123C", label: "Carmim" },
  { hex: "#B45309", label: "Âmbar" },
  { hex: "#334155", label: "Ardósia" },
];

export function SubjectForm({
  subject,
  formId = "subject-form",
  onSave,
}: {
  subject?: Subject;
  formId?: string;
  onSave: (subject: Subject) => void;
}) {
  const [draft, setDraft] = useState<Subject>(
    subject ?? {
      id: "",
      name: "",
      total: 60,
      limit: 15,
      certificateCounts: false,
      color: "#2952CC",
      slots: [],
    },
  );
  const [validationError, setValidationError] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    const name = draft.name.trim();
    if (!name) {
      setValidationError("Informe o nome da disciplina.");
      return;
    }
    if (draft.limit > draft.total) {
      setValidationError(
        "O limite de faltas não pode ser maior que a carga horária total.",
      );
      return;
    }
    for (let i = 0; i < draft.slots.length; i++) {
      const slot = draft.slots[i];
      if (slot.end <= slot.start) {
        setValidationError(
          `No Horário ${i + 1}, o horário de término deve ser posterior ao início.`,
        );
        return;
      }
    }
    setValidationError("");
    onSave({
      ...draft,
      name,
      id: draft.id || crypto.randomUUID(),
    });
  }

  const suggestedLimit = Math.floor(Math.max(0, draft.total) * 0.25);

  return (
    <form id={formId} className="form-stack" onSubmit={submit}>
      {validationError && (
        <div className="alert alert-danger" role="alert">
          <div className="alert-body">
            <span className="alert-title">Revise os dados</span>
            <span className="alert-desc">{validationError}</span>
          </div>
        </div>
      )}

      <section className="form-section">
        <div className="field">
          <label htmlFor="subject-name">Nome da disciplina</label>
          <input
            id="subject-name"
            required
            placeholder="Ex.: Cálculo II"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label htmlFor="subject-total">Carga horária (h)</label>
            <input
              id="subject-total"
              required
              type="number"
              min="1"
              value={draft.total}
              onChange={(e) =>
                setDraft({ ...draft, total: Math.max(1, +e.target.value || 1) })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="subject-limit">Limite de faltas (h)</label>
            <input
              id="subject-limit"
              required
              type="number"
              min="0"
              value={draft.limit}
              onChange={(e) =>
                setDraft({ ...draft, limit: Math.max(0, +e.target.value || 0) })
              }
            />
            <button
              type="button"
              className="field-inline-btn"
              onClick={() => setDraft({ ...draft, limit: suggestedLimit })}
              title="Aplicar 25% da carga horária (frequência mínima de 75%)"
            >
              Usar 25% ({suggestedLimit}h)
            </button>
          </div>
        </div>

        <div className="field">
          <label>Cor de identificação</label>
          <div
            className="color-picker"
            role="group"
            aria-label="Cor da disciplina"
          >
            {colorSwatches.map(({ hex, label }) => (
              <button
                key={hex}
                type="button"
                className="color-swatch"
                style={{ backgroundColor: hex }}
                aria-label={`Cor ${label}`}
                aria-pressed={draft.color.toLowerCase() === hex.toLowerCase()}
                onClick={() => setDraft({ ...draft, color: hex })}
              />
            ))}
            <label className="color-custom">
              <input
                type="color"
                aria-label="Escolher cor personalizada"
                value={draft.color}
                onChange={(e) => setDraft({ ...draft, color: e.target.value })}
              />
              <span>Outra</span>
            </label>
          </div>
        </div>

        <label className="check-card">
          <input
            type="checkbox"
            checked={draft.certificateCounts}
            onChange={(e) =>
              setDraft({ ...draft, certificateCounts: e.target.checked })
            }
          />
          <span className="check-card-copy">
            <span className="check-card-title">
              Contabilizar atestados como falta
            </span>
            <span className="check-card-desc">
              Quando ativado, aulas justificadas com atestado descontam do seu
              limite de faltas.
            </span>
          </span>
        </label>
      </section>

      <section className="form-section">
        <div className="form-section-head">
          <div>
            <h3>Horários semanais</h3>
            <p className="form-section-desc">
              Usados para gerar sua agenda de aulas no semestre.
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() =>
              setDraft({
                ...draft,
                slots: [
                  ...draft.slots,
                  {
                    id: crypto.randomUUID(),
                    day: 1,
                    start: "19:00",
                    end: "20:40",
                    hours: 2,
                    room: "",
                  },
                ],
              })
            }
          >
            + Adicionar horário
          </button>
        </div>

        {draft.slots.length === 0 ? (
          <div className="slot-empty">
            Nenhum horário cadastrado. Adicione pelo menos um dia da semana para
            gerar a agenda automaticamente.
          </div>
        ) : (
          <div className="slot-list">
            {draft.slots.map((slot, index) => {
              const update = (changes: Partial<typeof slot>) =>
                setDraft({
                  ...draft,
                  slots: draft.slots.map((item) =>
                    item.id === slot.id ? { ...item, ...changes } : item,
                  ),
                });
              return (
                <div className="slot-card" key={slot.id}>
                  <div className="slot-card-header">
                    <span className="slot-card-title">Horário {index + 1}</span>
                    <button
                      type="button"
                      className="btn-danger-ghost btn-sm"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          slots: draft.slots.filter(
                            (item) => item.id !== slot.id,
                          ),
                        })
                      }
                    >
                      Remover
                    </button>
                  </div>

                  <div className="form-grid-2">
                    <label className="field">
                      Dia da semana
                      <select
                        value={slot.day}
                        onChange={(e) => update({ day: +e.target.value })}
                      >
                        {weekdays.map((day, i) => (
                          <option value={i} key={day}>
                            {day}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="field">
                      Sala (opcional)
                      <input
                        placeholder="Ex.: B-204"
                        value={slot.room}
                        onChange={(e) => update({ room: e.target.value })}
                      />
                    </label>
                  </div>

                  <div className="form-grid-3">
                    <label className="field">
                      Início
                      <input
                        type="time"
                        required
                        value={slot.start}
                        onChange={(e) => update({ start: e.target.value })}
                      />
                    </label>

                    <label className="field">
                      Fim
                      <input
                        type="time"
                        required
                        min={slot.start}
                        value={slot.end}
                        onChange={(e) => update({ end: e.target.value })}
                      />
                    </label>

                    <label className="field">
                      Horas-aula
                      <input
                        type="number"
                        required
                        min="1"
                        value={slot.hours}
                        onChange={(e) =>
                          update({ hours: Math.max(1, +e.target.value || 1) })
                        }
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </form>
  );
}
