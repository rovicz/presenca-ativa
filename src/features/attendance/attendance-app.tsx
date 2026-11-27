"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { BrandLogo } from "./brand-logo";
import { ended, metrics, reconcile, type Subject } from "./domain";
import { Modal } from "./modal";
import { ReportsView } from "./reports-view";
import { SemesterForm } from "./semester-form";
import { SubjectForm } from "./subject-form";
import { useWorkspace } from "./use-workspace";
import "./attendance.css";

const AttendanceCalendar = dynamic(
  () => import("./attendance-calendar").then((mod) => mod.AttendanceCalendar),
  {
    ssr: false,
    loading: () => (
      <div
        className="skeleton skeleton-calendar"
        aria-busy="true"
        aria-label="Carregando calendário"
      />
    ),
  },
);

const navigation = [
  { name: "Painel", short: "Painel" },
  { name: "Agenda", short: "Agenda" },
  { name: "Relatórios", short: "Relatórios" },
  { name: "Configurações", short: "Ajustes" },
] as const;

type PageName = (typeof navigation)[number]["name"];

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

export function AttendanceApp() {
  const { data, mode, error, dirty, save } = useWorkspace();
  const [page, setPage] = useState<PageName>("Painel");
  const [editing, setEditing] = useState<Subject | "new" | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authMessage, setAuthMessage] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [toast, setToast] = useState("");
  const [agendaPreset, setAgendaPreset] = useState<{
    subjectId: string;
    onlyPending: boolean;
  }>({ subjectId: "", onlyPending: false });

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const subjectsMap = useMemo(
    () => new Map(data.subjects.map((subject) => [subject.id, subject])),
    [data.subjects],
  );

  const pendingCount = useMemo(
    () =>
      data.sessions.filter(
        (session) => !session.status && !session.cancelled && ended(session),
      ).length,
    [data.sessions],
  );

  const subjectSummaries = useMemo(
    () =>
      data.subjects.map((subject) => ({
        subject,
        summary: metrics(subject, data.sessions, data.threshold),
      })),
    [data.subjects, data.sessions, data.threshold],
  );

  const dashboardKpis = useMemo(() => {
    const withFrequency = subjectSummaries.filter(
      (item) => item.summary.frequency !== null,
    );
    const avgFrequency = withFrequency.length
      ? withFrequency.reduce(
          (acc, item) => acc + (item.summary.frequency ?? 0),
          0,
        ) / withFrequency.length
      : null;
    const atRisk = subjectSummaries.filter(
      (item) => item.summary.risk !== "Em dia",
    ).length;
    return { avgFrequency, atRisk };
  }, [subjectSummaries]);

  const semesterUnconfigured = !data.semester.start || !data.semester.end;

  function navigateTo(nextPage: PageName) {
    setPage(nextPage);
    if (nextPage !== "Agenda") {
      setAgendaPreset({ subjectId: "", onlyPending: false });
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function openAgendaFiltered(preset: {
    subjectId?: string;
    onlyPending?: boolean;
  }) {
    setAgendaPreset({
      subjectId: preset.subjectId ?? "",
      onlyPending: preset.onlyPending ?? false,
    });
    setPage("Agenda");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function saveSubject(subject: Subject) {
    const isUpdate = subjectsMap.has(subject.id);
    const updated = isUpdate
      ? data.subjects.map((item) => (item.id === subject.id ? subject : item))
      : [...data.subjects, subject];
    void save(reconcile({ ...data, subjects: updated }));
    setEditing(null);
    setToast(isUpdate ? "Disciplina atualizada." : "Disciplina adicionada.");
  }

  async function authenticate(
    targetMode: "login" | "register" | "logout",
    event?: FormEvent<HTMLFormElement>,
  ) {
    event?.preventDefault();
    const form = event ? new FormData(event.currentTarget) : null;
    setAuthMessage("");
    setAuthSubmitting(true);
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: targetMode,
          email: form?.get("email"),
          password: form?.get("password"),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setAuthMessage(result.error || "Falha na autenticação.");
      } else if (targetMode === "register") {
        setAuthMessage(
          "Cadastro concluído. Confira seu e-mail para confirmar a conta.",
        );
      } else {
        location.reload();
      }
    } catch {
      setAuthMessage("Não foi possível acessar a conta.");
    } finally {
      setAuthSubmitting(false);
    }
  }

  const syncLabel = dirty
    ? "Salvando alterações…"
    : mode === "remote"
      ? "Sincronizado na nuvem"
      : "Salvo neste navegador";

  const pageSubtitle =
    page === "Painel"
      ? data.semester.name
        ? `Semestre ${data.semester.name}`
        : "Visão geral da sua frequência"
      : page === "Agenda"
        ? "Visualize suas aulas no calendário e clique em qualquer bloco para registrar presença"
        : page === "Relatórios"
          ? "Análise visual de frequência, margem de faltas e histórico exportável"
          : "Defina o período letivo e os critérios de alerta";

  return (
    <div className="shell">
      {/* Mobile & Tablet Top App Bar */}
      <header className="topbar">
        <div className="topbar-brand">
          <BrandLogo size="sm" />
          {data.semester.name && (
            <span className="topbar-semester">{data.semester.name}</span>
          )}
        </div>

        <nav className="topbar-nav" aria-label="Navegação principal">
          {navigation.map(({ name }) => (
            <button
              key={name}
              type="button"
              className="topbar-nav-btn"
              aria-current={page === name ? "page" : undefined}
              onClick={() => navigateTo(name)}
            >
              <span>{name}</span>
              {name === "Agenda" && pendingCount > 0 && (
                <span className="nav-badge">{pendingCount}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="topbar-actions">
          {mode !== "loading" && (
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={dirty}
              onClick={() =>
                mode === "remote"
                  ? void authenticate("logout")
                  : setAccountOpen(true)
              }
            >
              {mode === "remote" ? "Sair" : "Conta"}
            </button>
          )}
        </div>
      </header>

      {/* Desktop Sticky Sidebar */}
      <aside className="sidebar" aria-label="Menu lateral">
        <div className="sidebar-header">
          <BrandLogo size="md" />
          <span className="sidebar-semester">
            {data.semester.name
              ? `Semestre ${data.semester.name}`
              : "Semestre não configurado"}
          </span>
        </div>

        <nav className="sidebar-nav" aria-label="Navegação principal">
          {navigation.map(({ name }) => (
            <button
              key={name}
              type="button"
              className="sidebar-nav-btn"
              aria-current={page === name ? "page" : undefined}
              onClick={() => navigateTo(name)}
            >
              <span>{name}</span>
              {name === "Agenda" && pendingCount > 0 && (
                <span
                  className="nav-badge"
                  aria-label={`${pendingCount} pendentes`}
                >
                  {pendingCount}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          {mode !== "loading" && (
            <>
              <div className="sync-status" aria-live="polite">
                <span
                  className={`sync-dot ${dirty ? "sync-dot--dirty" : mode === "remote" ? "sync-dot--remote" : ""}`}
                  aria-hidden="true"
                />
                <span>{syncLabel}</span>
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm sidebar-account-btn"
                disabled={dirty}
                onClick={() =>
                  mode === "remote"
                    ? void authenticate("logout")
                    : setAccountOpen(true)
                }
              >
                {mode === "remote" ? "Sair da conta" : "Acessar conta"}
              </button>
            </>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main
        className={`content stack ${page === "Agenda" ? "content--wide" : ""}`}
      >
        <header className="page-header">
          <div className="page-header-copy">
            <h1>{page}</h1>
            <p className="page-subtitle">{pageSubtitle}</p>
          </div>

          {(page === "Painel" || page === "Agenda") && mode !== "loading" && (
            <div className="page-header-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => setEditing("new")}
              >
                + Nova disciplina
              </button>
            </div>
          )}
        </header>

        {error && (
          <div className="alert alert-danger" role="alert">
            <div className="alert-body">
              <span className="alert-title">Atenção na sincronização</span>
              <span className="alert-desc">{error}</span>
            </div>
            {dirty && (
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => void save(data)}
              >
                Tentar novamente
              </button>
            )}
          </div>
        )}

        {mode === "loading" ? (
          <div className="stack" aria-busy="true" aria-label="Carregando dados">
            <div className="kpi-grid">
              <div className="skeleton skeleton-kpi" />
              <div className="skeleton skeleton-kpi" />
              <div className="skeleton skeleton-kpi" />
              <div className="skeleton skeleton-kpi" />
            </div>
            <div className="cards-grid">
              <div className="skeleton skeleton-card" />
              <div className="skeleton skeleton-card" />
            </div>
          </div>
        ) : (
          <>
            {page === "Painel" && (
              <div className="stack">
                {semesterUnconfigured && (
                  <div className="alert alert-info" role="status">
                    <div className="alert-body">
                      <span className="alert-title">
                        Configure as datas do semestre
                      </span>
                      <span className="alert-desc">
                        Informe o início e o término do período letivo para
                        gerar sua agenda de aulas automaticamente.
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => navigateTo("Configurações")}
                    >
                      Configurar semestre
                    </button>
                  </div>
                )}

                {data.reminders && pendingCount > 0 && (
                  <div className="alert alert-warning" role="status">
                    <div className="alert-body">
                      <span className="alert-title">
                        {pendingCount === 1
                          ? "1 aula aguardando registro"
                          : `${pendingCount} aulas aguardando registro`}
                      </span>
                      <span className="alert-desc">
                        Registre suas presenças ou faltas para manter os
                        cálculos em dia.
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => openAgendaFiltered({ onlyPending: true })}
                    >
                      Registrar agora
                    </button>
                  </div>
                )}

                {data.subjects.length > 0 && (
                  <section className="kpi-grid" aria-label="Resumo geral">
                    <div className="kpi-card">
                      <span className="kpi-label">Frequência média</span>
                      <strong className="kpi-value">
                        {dashboardKpis.avgFrequency === null
                          ? "—"
                          : `${Math.round(dashboardKpis.avgFrequency)}%`}
                      </strong>
                      <span className="kpi-sub">entre aulas registradas</span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-label">Disciplinas</span>
                      <strong className="kpi-value">
                        {data.subjects.length}
                      </strong>
                      <span className="kpi-sub">ativas no semestre</span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-label">Em atenção / risco</span>
                      <strong
                        className={`kpi-value ${dashboardKpis.atRisk > 0 ? "kpi-value--danger" : "kpi-value--success"}`}
                      >
                        {dashboardKpis.atRisk}
                      </strong>
                      <span className="kpi-sub">
                        {dashboardKpis.atRisk === 0
                          ? "todas dentro da margem"
                          : "exigem cuidado"}
                      </span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-label">Aulas pendentes</span>
                      <strong
                        className={`kpi-value ${pendingCount > 0 ? "kpi-value--warning" : ""}`}
                      >
                        {pendingCount}
                      </strong>
                      <span className="kpi-sub">sem confirmação</span>
                    </div>
                  </section>
                )}

                {data.subjects.length === 0 ? (
                  <div className="empty-state">
                    <h2>Comece cadastrando suas disciplinas</h2>
                    <p>
                      Adicione a carga horária, o limite de faltas e os dias da
                      semana de cada matéria para acompanhar sua frequência em
                      tempo real.
                    </p>
                    <div className="empty-state-actions">
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => setEditing("new")}
                      >
                        + Adicionar primeira disciplina
                      </button>
                      {semesterUnconfigured && (
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => navigateTo("Configurações")}
                        >
                          Configurar semestre
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="cards-grid">
                    {subjectSummaries.map(({ subject, summary }) => {
                      const tone = riskTone(summary.risk);
                      const usedPercent =
                        subject.limit > 0
                          ? Math.min(
                              100,
                              (summary.absent / subject.limit) * 100,
                            )
                          : summary.absent > 0
                            ? 100
                            : 0;
                      const estClasses = estimateRemainingClasses(
                        subject,
                        summary.remaining,
                      );

                      const marginText =
                        summary.remaining < 0
                          ? `Ultrapassado em ${Math.abs(summary.remaining)}h`
                          : summary.remaining === 0
                            ? "Margem esgotada"
                            : `Restam ${summary.remaining}h${estClasses ? ` (${estClasses})` : ""}`;

                      return (
                        <article
                          className="subject-card"
                          key={subject.id}
                          style={{ borderTopColor: subject.color }}
                        >
                          <div className="subject-card-head">
                            <div className="subject-card-title">
                              <h2>{subject.name}</h2>
                              <span className="subject-card-meta tabular-nums">
                                {subject.total}h totais ·{" "}
                                {subject.slots.length === 1
                                  ? "1 horário/sem"
                                  : `${subject.slots.length} horários/sem`}
                              </span>
                            </div>
                            <span className={`badge badge-${tone}`}>
                              {summary.risk}
                            </span>
                          </div>

                          <div className="subject-hero">
                            <div className="subject-freq">
                              <span className="subject-freq-value">
                                {summary.frequency === null
                                  ? "—"
                                  : `${Math.round(summary.frequency)}%`}
                              </span>
                              <span className="subject-freq-label">
                                frequência
                              </span>
                            </div>
                            <span
                              className={`subject-margin ${tone !== "success" ? `subject-margin--${tone}` : ""}`}
                            >
                              {marginText}
                            </span>
                          </div>

                          <div className="progress-block">
                            <div
                              className="progress-track"
                              role="progressbar"
                              aria-label={`Faltas utilizadas em ${subject.name}`}
                              aria-valuenow={Math.round(usedPercent)}
                              aria-valuemin={0}
                              aria-valuemax={100}
                            >
                              <div
                                className={`progress-fill progress-fill--${tone}`}
                                style={{ width: `${usedPercent}%` }}
                              />
                            </div>
                            <div className="progress-caption">
                              <span>
                                Faltas: {summary.absent}h de {subject.limit}h
                              </span>
                              <span>{Math.round(usedPercent)}% do limite</span>
                            </div>
                          </div>

                          <div className="subject-card-footer">
                            <button
                              type="button"
                              className="btn-ghost btn-sm"
                              onClick={() =>
                                openAgendaFiltered({ subjectId: subject.id })
                              }
                            >
                              Ver aulas
                            </button>
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              onClick={() => setEditing(subject)}
                            >
                              Editar
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {page === "Agenda" && (
              <AttendanceCalendar
                data={data}
                save={save}
                initialSubjectId={agendaPreset.subjectId}
                initialOnlyPending={agendaPreset.onlyPending}
                onEditSubject={(subject) => setEditing(subject)}
                onNavigateToSettings={() => navigateTo("Configurações")}
                onNavigateToDashboard={() => navigateTo("Painel")}
              />
            )}

            {page === "Relatórios" && (
              <ReportsView
                data={data}
                onOpenAgenda={openAgendaFiltered}
                onNavigateToSettings={() => navigateTo("Configurações")}
                onNavigateToDashboard={() => navigateTo("Painel")}
              />
            )}

            {page === "Configurações" && (
              <SemesterForm
                data={data}
                save={save}
                onSaved={() => setToast("Configurações do semestre salvas.")}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="bottom-nav" aria-label="Navegação inferior">
        {navigation.map(({ name, short }) => (
          <button
            key={name}
            type="button"
            className="bottom-nav-btn"
            aria-label={name}
            aria-current={page === name ? "page" : undefined}
            onClick={() => navigateTo(name)}
          >
            <span>{short}</span>
            {name === "Agenda" && pendingCount > 0 && (
              <span className="nav-badge bottom-nav-badge">
                {pendingCount > 99 ? "99+" : pendingCount}
              </span>
            )}
          </button>
        ))}
      </nav>

      {/* Subject Create / Edit Drawer (Bottom Sheet on mobile, Side Drawer on desktop) */}
      <Modal
        open={editing !== null}
        variant="drawer"
        title={editing === "new" ? "Nova disciplina" : "Editar disciplina"}
        description="Defina carga horária, limite de faltas e horários semanais."
        onClose={() => setEditing(null)}
        footer={
          <>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setEditing(null)}
            >
              Cancelar
            </button>
            <button type="submit" form="subject-form" className="btn-primary">
              Salvar disciplina
            </button>
          </>
        }
      >
        {editing && (
          <SubjectForm
            key={editing === "new" ? "new" : editing.id}
            formId="subject-form"
            subject={editing === "new" ? undefined : editing}
            onSave={saveSubject}
          />
        )}
      </Modal>

      {/* Account Dialog */}
      <Modal
        open={accountOpen && mode === "local"}
        variant="dialog"
        title="Conta e sincronização"
        description="Acesse sua conta para sincronizar seus dados entre dispositivos."
        onClose={() => {
          setAccountOpen(false);
          setAuthMessage("");
        }}
        footer={
          <>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setAccountOpen(false);
                setAuthMessage("");
              }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="auth-form"
              className="btn-primary"
              disabled={authSubmitting}
            >
              {authSubmitting
                ? "Enviando…"
                : authMode === "login"
                  ? "Entrar"
                  : "Criar conta"}
            </button>
          </>
        }
      >
        <div className="form-stack">
          <div className="auth-tabs" role="tablist" aria-label="Tipo de acesso">
            <button
              type="button"
              role="tab"
              className="auth-tab"
              aria-selected={authMode === "login"}
              onClick={() => {
                setAuthMode("login");
                setAuthMessage("");
              }}
            >
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              className="auth-tab"
              aria-selected={authMode === "register"}
              onClick={() => {
                setAuthMode("register");
                setAuthMessage("");
              }}
            >
              Criar conta
            </button>
          </div>

          {authMessage && (
            <div className="alert alert-info" role="status">
              <span className="alert-desc">{authMessage}</span>
            </div>
          )}

          <form
            id="auth-form"
            className="form-stack"
            onSubmit={(event) => void authenticate(authMode, event)}
          >
            <label className="field">
              E-mail
              <input
                type="email"
                name="email"
                placeholder="voce@universidade.edu.br"
                autoComplete="email"
                required
              />
            </label>
            <label className="field">
              Senha
              <input
                type="password"
                name="password"
                autoComplete={
                  authMode === "login" ? "current-password" : "new-password"
                }
                required
              />
            </label>
          </form>
        </div>
      </Modal>

      {/* Feedback Toast */}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span>{toast}</span>
          <button
            type="button"
            className="toast-close"
            onClick={() => setToast("")}
          >
            Fechar
          </button>
        </div>
      )}
    </div>
  );
}
