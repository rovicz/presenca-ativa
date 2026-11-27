import { useState } from "react";
import { localDate, reconcile, type Data } from "./domain";

export function SemesterForm({
  data,
  save,
}: {
  data: Data;
  save: (next: Data) => Promise<void>;
}) {
  const [message, setMessage] = useState("");
  return (
    <form
      className="panel stack"
      onSubmit={(event) => {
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
        void save(
          reconcile({
            ...data,
            semester,
            threshold: Number(fields.get("threshold")),
            reminders: fields.has("reminders"),
          }),
        );
      }}
    >
      <h2>Semestre</h2>
      {message && <p role="alert">{message}</p>}
      <div className="fields">
        <label>
          Nome
          <input name="name" required defaultValue={data.semester.name} />
        </label>
        <label>
          Início
          <input
            name="start"
            type="date"
            required
            defaultValue={data.semester.start || localDate()}
          />
        </label>
        <label>
          Fim
          <input
            name="end"
            type="date"
            required
            defaultValue={data.semester.end}
          />
        </label>
        <label>
          Alerta de faltas restantes (%)
          <input
            name="threshold"
            type="number"
            min="0"
            max="100"
            required
            defaultValue={data.threshold}
          />
        </label>
      </div>
      <label className="check">
        <input
          name="reminders"
          type="checkbox"
          defaultChecked={data.reminders}
        />{" "}
        Exibir lembrete de aulas sem registro
      </label>
      <div className="actions">
        <button className="primary">Salvar configurações</button>
      </div>
    </form>
  );
}
