import { useState, type FormEvent } from "react";
import { type Subject } from "./domain";

const weekdays = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];

export function SubjectForm({
  subject,
  onSave,
  onCancel,
}: {
  subject?: Subject;
  onSave: (subject: Subject) => void;
  onCancel: () => void;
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

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.name.trim()) return;
    onSave({
      ...draft,
      name: draft.name.trim(),
      id: draft.id || crypto.randomUUID(),
    });
  }

  return (
    <form className="panel stack" onSubmit={submit}>
      <h2>{subject ? "Editar disciplina" : "Nova disciplina"}</h2>
      <div className="fields">
        <label>
          Nome
          <input
            required
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </label>
        <label>
          Carga horária
          <input
            required
            type="number"
            min="1"
            value={draft.total}
            onChange={(e) => setDraft({ ...draft, total: +e.target.value })}
          />
        </label>
        <label>
          Limite de faltas
          <input
            required
            type="number"
            min="0"
            value={draft.limit}
            onChange={(e) => setDraft({ ...draft, limit: +e.target.value })}
          />
        </label>
        <label>
          Cor
          <input
            type="color"
            value={draft.color}
            onChange={(e) => setDraft({ ...draft, color: e.target.value })}
          />
        </label>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={draft.certificateCounts}
          onChange={(e) =>
            setDraft({ ...draft, certificateCounts: e.target.checked })
          }
        />{" "}
        Contabilizar atestados como falta
      </label>
      <h3>Horários semanais</h3>
      {draft.slots.map((slot, index) => {
        const update = (changes: Partial<typeof slot>) =>
          setDraft({
            ...draft,
            slots: draft.slots.map((item) =>
              item.id === slot.id ? { ...item, ...changes } : item,
            ),
          });
        return (
          <fieldset className="fields" key={slot.id}>
            <legend>Horário {index + 1}</legend>
            <label>
              Dia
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
            <label>
              Início
              <input
                type="time"
                required
                value={slot.start}
                onChange={(e) => update({ start: e.target.value })}
              />
            </label>
            <label>
              Fim
              <input
                type="time"
                required
                min={slot.start}
                value={slot.end}
                onChange={(e) => update({ end: e.target.value })}
              />
            </label>
            <label>
              Horas-aula
              <input
                type="number"
                required
                min="1"
                value={slot.hours}
                onChange={(e) => update({ hours: +e.target.value })}
              />
            </label>
            <label>
              Sala
              <input
                value={slot.room}
                onChange={(e) => update({ room: e.target.value })}
              />
            </label>
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  slots: draft.slots.filter((item) => item.id !== slot.id),
                })
              }
            >
              Remover horário
            </button>
          </fieldset>
        );
      })}
      <div className="actions">
        <button
          type="button"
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
          Adicionar horário
        </button>
        <button type="button" onClick={onCancel}>
          Cancelar
        </button>
        <button className="primary">Salvar disciplina</button>
      </div>
    </form>
  );
}
