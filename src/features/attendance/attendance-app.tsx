"use client";

import { useState, type FormEvent } from "react";
import {
  BarChart3,
  CalendarDays,
  LayoutDashboard,
  Settings,
  Plus,
} from "lucide-react";
import { ended, metrics, reconcile, type Subject } from "./domain";
import { SemesterForm } from "./semester-form";
import { SessionList } from "./session-list";
import { SubjectForm } from "./subject-form";
import { useWorkspace } from "./use-workspace";
import "./attendance.css";

const navigation = [
  { name: "Painel", icon: LayoutDashboard },
  { name: "Agenda", icon: CalendarDays },
  { name: "Relatórios", icon: BarChart3 },
  { name: "Configurações", icon: Settings },
] as const;

export function AttendanceApp() {
  const { data, mode, error, dirty, save } = useWorkspace();
  const [page, setPage] =
    useState<(typeof navigation)[number]["name"]>("Painel");
  const [editing, setEditing] = useState<Subject | "new" | null>(null);
  const [account, setAccount] = useState(false);
  const [message, setMessage] = useState("");
  const subjects = new Map(
    data.subjects.map((subject) => [subject.id, subject]),
  );
  function saveSubject(subject: Subject) {
    const updated = subjects.has(subject.id)
      ? data.subjects.map((item) => (item.id === subject.id ? subject : item))
      : [...data.subjects, subject];
    void save(reconcile({ ...data, subjects: updated }));
    setEditing(null);
  }

  async function authenticate(
    mode: string,
    event?: FormEvent<HTMLFormElement>,
  ) {
    event?.preventDefault();
    const form = event ? new FormData(event.currentTarget) : null;
    setMessage("");
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          email: form?.get("email"),
          password: form?.get("password"),
        }),
      });
      const result = await response.json();
      if (!response.ok) setMessage(result.error || "Falha na autenticação.");
      else if (mode === "register")
        setMessage(
          "Cadastro concluído. Confira seu e-mail para confirmar a conta.",
        );
      else location.reload();
    } catch {
      setMessage("Não foi possível acessar a conta.");
    }
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <CalendarDays aria-hidden="true" size={22} /> PresençaAtiva
        </div>
        <nav aria-label="Navegação principal">
          {navigation.map(({ name, icon: Icon }) => (
            <button
              key={name}
              aria-current={page === name ? "page" : undefined}
              onClick={() => {
                setPage(name);
                setEditing(null);
              }}
            >
              <Icon aria-hidden="true" size={19} /> <span>{name}</span>
            </button>
          ))}
        </nav>
        {mode !== "loading" && (
          <button
            className="account"
            disabled={dirty}
            onClick={() =>
              mode === "remote"
                ? void authenticate("logout")
                : setAccount(!account)
            }
          >
            {mode === "remote"
              ? "Sair da conta"
              : account
                ? "Fechar acesso à conta"
                : "Acessar conta"}
          </button>
        )}
      </aside>
      <main className="content stack">
        <header className="heading">
          <div>
            <h1>{page}</h1>
            {data.semester.name && <p>{data.semester.name}</p>}
          </div>
          {page === "Painel" && mode !== "loading" && !editing && (
            <button className="primary" onClick={() => setEditing("new")}>
              <Plus size={18} aria-hidden="true" /> Nova disciplina
            </button>
          )}
        </header>
        {error && (
          <div className="panel actions" role="alert">
            {error}
            {dirty && (
              <button onClick={() => void save(data)}>
                Tentar salvar novamente
              </button>
            )}
          </div>
        )}
        {message && <p role="status">{message}</p>}
        {account && mode === "local" && (
          <form
            className="panel stack"
            onSubmit={(event) =>
              void authenticate(
                (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
                  "value",
                ) ?? "login",
                event,
              )
            }
          >
            <h2>Conta</h2>
            <div className="fields">
              <label>
                E-mail
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                />
              </label>
              <label>
                Senha
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                />
              </label>
            </div>
            <div className="actions">
              <button className="primary" value="login">
                Entrar
              </button>
              <button value="register">Criar conta</button>
            </div>
          </form>
        )}
        {mode === "loading" ? (
          <p role="status">Carregando dados…</p>
        ) : (
          <>
            {page === "Painel" && (
              <>
                {editing && (
                  <SubjectForm
                    key={editing === "new" ? "new" : editing.id}
                    subject={editing === "new" ? undefined : editing}
                    onSave={saveSubject}
                    onCancel={() => setEditing(null)}
                  />
                )}
                {!data.subjects.length && !editing && (
                  <p className="panel">
                    Adicione uma disciplina para acompanhar sua frequência.
                  </p>
                )}
                <div className="cards">
                  {data.subjects.map((subject) => {
                    const summary = metrics(
                      subject,
                      data.sessions,
                      data.threshold,
                    );
                    return (
                      <article
                        className="panel stack subject"
                        key={subject.id}
                        style={{ borderBlockStartColor: subject.color }}
                      >
                        <div className="heading">
                          <h2>{subject.name}</h2>
                          <button onClick={() => setEditing(subject)}>
                            Editar
                          </button>
                        </div>
                        <dl className="summary">
                          <div>
                            <dt>Frequência</dt>
                            <dd>
                              {summary.frequency === null
                                ? "—"
                                : Math.round(summary.frequency) + "%"}
                            </dd>
                          </div>
                          <div>
                            <dt>Horas de falta</dt>
                            <dd>
                              {summary.absent} / {subject.limit}
                            </dd>
                          </div>
                          <div>
                            <dt>Situação</dt>
                            <dd>{summary.risk}</dd>
                          </div>
                        </dl>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
            {(page === "Agenda" || page === "Relatórios") && (
              <SessionList
                data={data}
                report={page === "Relatórios"}
                save={save}
              />
            )}
            {page === "Configurações" && (
              <SemesterForm data={data} save={save} />
            )}
            {page === "Painel" &&
              data.reminders &&
              data.sessions.some(
                (session) =>
                  !session.status && !session.cancelled && ended(session),
              ) && (
                <p className="panel">
                  Há aulas sem registro.{" "}
                  <button onClick={() => setPage("Agenda")}>
                    Abrir agenda
                  </button>
                </p>
              )}
          </>
        )}
      </main>
    </div>
  );
}
