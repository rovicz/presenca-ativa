"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  type DistributionSlice,
  type ReportKpis,
  type RiskLevel,
  type SubjectReportRow,
  type TimelineGranularity,
  type TimelinePoint,
} from "./report-analytics";

type ComparisonMetric = "frequency" | "limit";
type TimelineMode = "frequency" | "hours";

function riskColor(risk: RiskLevel): string {
  if (risk === "Em dia") return "#15803d";
  if (risk === "Atenção") return "#d97706";
  return "#b91c1c";
}

function truncateName(name: string, max = 18): string {
  if (name.length <= max) return name;
  return `${name.slice(0, max - 1).trimEnd()}…`;
}

type SubjectDatum = {
  subjectId: string;
  name: string;
  shortName: string;
  color: string;
  value: number;
  displayLabel: string;
  frequency: number | null;
  usedLimitPercent: number;
  presentHours: number;
  absentHours: number;
  certificateHours: number;
  semesterAbsentHours: number;
  limit: number;
  remainingHours: number;
  risk: RiskLevel;
  hasData: boolean;
};

type TooltipEntry<T> = {
  payload?: T;
  name?: string;
  value?: number | string;
  color?: string;
};

function SubjectComparisonTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipEntry<SubjectDatum>>;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const item = payload[0].payload;

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-head">
        <span
          className="chart-tooltip-dot"
          style={{ backgroundColor: item.color }}
        />
        <span className="chart-tooltip-title">{item.name}</span>
      </div>
      <div className="chart-tooltip-rows">
        <div className="chart-tooltip-row">
          <span>Frequência no período</span>
          <strong className="tabular-nums">
            {item.frequency === null ? "Sem registros" : `${item.frequency}%`}
          </strong>
        </div>
        <div className="chart-tooltip-row">
          <span>Presenças / Faltas</span>
          <strong className="tabular-nums">
            {item.presentHours}h / {item.absentHours}h
          </strong>
        </div>
        {item.certificateHours > 0 && (
          <div className="chart-tooltip-row">
            <span>Atestados</span>
            <strong className="tabular-nums">{item.certificateHours}h</strong>
          </div>
        )}
        <div className="chart-tooltip-divider" />
        <div className="chart-tooltip-row">
          <span>Limite semestral usado</span>
          <strong className="tabular-nums">
            {item.semesterAbsentHours}h de {item.limit}h (
            {item.usedLimitPercent}
            %)
          </strong>
        </div>
        <div className="chart-tooltip-row">
          <span>Situação</span>
          <strong style={{ color: riskColor(item.risk) }}>{item.risk}</strong>
        </div>
      </div>
    </div>
  );
}

export function SubjectComparisonChart({
  rows,
  threshold,
  selectedSubjectId,
  onSelectSubject,
}: {
  rows: SubjectReportRow[];
  threshold: number;
  selectedSubjectId: string;
  onSelectSubject: (subjectId: string) => void;
}) {
  const [metric, setMetric] = useState<ComparisonMetric>("frequency");

  const chartData = useMemo<SubjectDatum[]>(() => {
    const ordered = [...rows].sort((a, b) => {
      if (metric === "limit") {
        return (
          b.usedLimitPercent - a.usedLimitPercent ||
          a.subject.name.localeCompare(b.subject.name)
        );
      }
      const freqA = a.frequency ?? -1;
      const freqB = b.frequency ?? -1;
      return freqA - freqB || a.subject.name.localeCompare(b.subject.name);
    });

    return ordered.map((row) => {
      const value =
        metric === "frequency" ? (row.frequency ?? 0) : row.usedLimitPercent;
      const displayLabel =
        metric === "frequency"
          ? row.frequency === null
            ? "—"
            : `${Math.round(row.frequency)}%`
          : `${Math.round(row.usedLimitPercent)}%`;

      return {
        subjectId: row.subject.id,
        name: row.subject.name,
        shortName: truncateName(row.subject.name, 18),
        color: row.subject.color,
        value,
        displayLabel,
        frequency: row.frequency,
        usedLimitPercent: row.usedLimitPercent,
        presentHours: row.presentHours,
        absentHours: row.absentHours,
        certificateHours: row.certificateHours,
        semesterAbsentHours: row.semesterAbsentHours,
        limit: row.limit,
        remainingHours: row.remainingHours,
        risk: row.risk,
        hasData: metric === "limit" ? true : row.frequency !== null,
      };
    });
  }, [rows, metric]);

  const maxLimitValue = useMemo(() => {
    if (metric === "frequency") return 100;
    const highest = Math.max(100, ...chartData.map((d) => d.value));
    return Math.ceil(highest / 20) * 20;
  }, [chartData, metric]);

  const alertThresholdPercent = Math.max(0, Math.min(100, 100 - threshold));
  const chartHeight = Math.max(220, chartData.length * 46 + 44);

  return (
    <section
      className="panel chart-card"
      aria-label="Comparativo por disciplina"
    >
      <div className="chart-card-head">
        <div className="chart-card-copy">
          <h2>Comparativo por disciplina</h2>
          <p className="chart-card-sub">
            {metric === "frequency"
              ? "Frequência registrada no período selecionado"
              : "Consumo acumulado do limite de faltas no semestre"}
            {rows.length > 1 ? " · Clique na barra para filtrar" : ""}
          </p>
        </div>

        <div
          className="chart-toggle"
          role="group"
          aria-label="Métrica do comparativo"
        >
          <button
            type="button"
            className="chart-toggle-btn"
            aria-pressed={metric === "frequency"}
            onClick={() => setMetric("frequency")}
          >
            Frequência
          </button>
          <button
            type="button"
            className="chart-toggle-btn"
            aria-pressed={metric === "limit"}
            onClick={() => setMetric("limit")}
          >
            Uso do limite
          </button>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="chart-empty">
          Nenhuma disciplina disponível para comparação.
        </div>
      ) : (
        <div
          className="chart-body"
          style={{ width: "100%", height: chartHeight }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 18, right: 44, left: 4, bottom: 4 }}
              barCategoryGap="24%"
            >
              <CartesianGrid
                horizontal={false}
                stroke="#e2e8f0"
                strokeDasharray="3 3"
              />
              <XAxis
                type="number"
                domain={[0, maxLimitValue]}
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fontSize: 12, fill: "#64748b" }}
                axisLine={{ stroke: "#e2e8f0" }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="shortName"
                width={126}
                tick={{ fontSize: 12, fill: "#334155", fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "rgba(41, 82, 204, 0.05)" }}
                content={<SubjectComparisonTooltip />}
              />

              {metric === "frequency" ? (
                <ReferenceLine
                  x={75}
                  stroke="#b45309"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  label={{
                    value: "Mín. 75%",
                    position: "top",
                    fill: "#b45309",
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
              ) : (
                <>
                  {alertThresholdPercent > 0 && alertThresholdPercent < 100 && (
                    <ReferenceLine
                      x={alertThresholdPercent}
                      stroke="#b45309"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      label={{
                        value: `Alerta ${alertThresholdPercent}%`,
                        position: "top",
                        fill: "#b45309",
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                    />
                  )}
                  <ReferenceLine
                    x={100}
                    stroke="#b91c1c"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    label={{
                      value: "Limite",
                      position: "top",
                      fill: "#b91c1c",
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  />
                </>
              )}

              <Bar
                dataKey="value"
                barSize={22}
                radius={[0, 6, 6, 0]}
                animationDuration={450}
                style={{ cursor: rows.length > 1 ? "pointer" : "default" }}
                onClick={(entry) => {
                  const id = (entry as unknown as SubjectDatum)?.subjectId;
                  if (id && rows.length > 1) {
                    onSelectSubject(selectedSubjectId === id ? "" : id);
                  }
                }}
              >
                {chartData.map((entry) => {
                  const isDimmed =
                    Boolean(selectedSubjectId) &&
                    selectedSubjectId !== entry.subjectId;
                  const fill = !entry.hasData
                    ? "#cbd5e1"
                    : metric === "frequency"
                      ? entry.color
                      : riskColor(entry.risk);
                  return (
                    <Cell
                      key={entry.subjectId}
                      fill={fill}
                      fillOpacity={isDimmed ? 0.26 : 0.92}
                    />
                  );
                })}
                <LabelList
                  dataKey="displayLabel"
                  position="right"
                  offset={8}
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    fill: "#334155",
                    fontVariantNumeric: "tabular-nums",
                  }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

function DistributionTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipEntry<DistributionSlice>>;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const item = payload[0].payload;

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-head">
        <span
          className="chart-tooltip-dot"
          style={{ backgroundColor: item.color }}
        />
        <span className="chart-tooltip-title">{item.label}</span>
      </div>
      <div className="chart-tooltip-rows">
        <div className="chart-tooltip-row">
          <span>Carga horária</span>
          <strong className="tabular-nums">{item.hours}h</strong>
        </div>
        <div className="chart-tooltip-row">
          <span>Quantidade</span>
          <strong className="tabular-nums">
            {item.count === 1 ? "1 aula" : `${item.count} aulas`}
          </strong>
        </div>
        <div className="chart-tooltip-row">
          <span>Participação</span>
          <strong className="tabular-nums">{item.percent}%</strong>
        </div>
      </div>
    </div>
  );
}

export function AttendanceDistributionChart({
  slices,
  kpis,
}: {
  slices: DistributionSlice[];
  kpis: ReportKpis;
}) {
  return (
    <section
      className="panel chart-card"
      aria-label="Distribuição de horas e registros"
    >
      <div className="chart-card-head">
        <div className="chart-card-copy">
          <h2>Distribuição de horas</h2>
          <p className="chart-card-sub">
            Proporção das aulas encerradas no período
          </p>
        </div>
      </div>

      {slices.length === 0 ? (
        <div className="chart-empty">
          Nenhuma aula encerrada neste período para exibir a distribuição.
        </div>
      ) : (
        <div className="donut-layout">
          <div className="donut-visual">
            <ResponsiveContainer width="100%" height={208}>
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="hours"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius="64%"
                  outerRadius="88%"
                  paddingAngle={slices.length > 1 ? 2.5 : 0}
                  stroke="none"
                  animationDuration={450}
                >
                  {slices.map((slice) => (
                    <Cell key={slice.key} fill={slice.color} />
                  ))}
                </Pie>
                <Tooltip content={<DistributionTooltip />} />
              </PieChart>
            </ResponsiveContainer>

            <div className="donut-center" aria-hidden="true">
              <strong className="donut-center-value tabular-nums">
                {kpis.frequency === null
                  ? `${kpis.totalEndedCount}`
                  : `${Math.round(kpis.frequency)}%`}
              </strong>
              <span className="donut-center-label">
                {kpis.frequency === null ? "encerradas" : "frequência"}
              </span>
            </div>
          </div>

          <ul className="donut-legend" aria-label="Legenda da distribuição">
            {slices.map((slice) => (
              <li key={slice.key} className="donut-legend-item">
                <div className="donut-legend-main">
                  <span
                    className="donut-legend-dot"
                    style={{ backgroundColor: slice.color }}
                    aria-hidden="true"
                  />
                  <span className="donut-legend-name">{slice.label}</span>
                </div>
                <div className="donut-legend-values tabular-nums">
                  <span className="donut-legend-hours">
                    {slice.hours}h · {slice.count}
                    {slice.count === 1 ? " aula" : " aulas"}
                  </span>
                  <strong className="donut-legend-pct">{slice.percent}%</strong>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function TimelineTooltip({
  active,
  payload,
  mode,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipEntry<TimelinePoint>>;
  mode: TimelineMode;
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null;
  const item = payload[0].payload;

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-head">
        <span className="chart-tooltip-title">{item.rangeLabel}</span>
      </div>
      <div className="chart-tooltip-rows">
        {mode === "frequency" && (
          <>
            <div className="chart-tooltip-row">
              <span>Frequência acumulada</span>
              <strong className="tabular-nums" style={{ color: "#2952cc" }}>
                {item.cumulativeFrequency === null
                  ? "—"
                  : `${item.cumulativeFrequency}%`}
              </strong>
            </div>
            <div className="chart-tooltip-row">
              <span>Frequência no bloco</span>
              <strong className="tabular-nums">
                {item.periodFrequency === null
                  ? "—"
                  : `${item.periodFrequency}%`}
              </strong>
            </div>
            <div className="chart-tooltip-divider" />
          </>
        )}
        <div className="chart-tooltip-row">
          <span className="chart-tooltip-key">
            <span
              className="chart-tooltip-dot"
              style={{ backgroundColor: "#15803d" }}
            />
            Presenças
          </span>
          <strong className="tabular-nums">{item.presentHours}h</strong>
        </div>
        <div className="chart-tooltip-row">
          <span className="chart-tooltip-key">
            <span
              className="chart-tooltip-dot"
              style={{ backgroundColor: "#b91c1c" }}
            />
            Faltas
          </span>
          <strong className="tabular-nums">{item.absentHours}h</strong>
        </div>
        {item.certificateHours > 0 && (
          <div className="chart-tooltip-row">
            <span className="chart-tooltip-key">
              <span
                className="chart-tooltip-dot"
                style={{ backgroundColor: "#0369a1" }}
              />
              Atestados
            </span>
            <strong className="tabular-nums">{item.certificateHours}h</strong>
          </div>
        )}
      </div>
    </div>
  );
}

export function AttendanceTimelineChart({
  series,
  granularity,
  onGranularityChange,
}: {
  series: TimelinePoint[];
  granularity: TimelineGranularity;
  onGranularityChange: (next: TimelineGranularity) => void;
}) {
  const [mode, setMode] = useState<TimelineMode>("frequency");

  const effectiveMode: TimelineMode =
    mode === "frequency" &&
    series.every((point) => point.cumulativeFrequency === null)
      ? "hours"
      : mode;

  return (
    <section
      className="panel chart-card"
      aria-label="Evolução da frequência ao longo do tempo"
    >
      <div className="chart-card-head">
        <div className="chart-card-copy">
          <h2>Evolução no período</h2>
          <p className="chart-card-sub">
            {effectiveMode === "frequency"
              ? "Tendência da frequência acumulada (linha azul) e por bloco (linha tracejada)"
              : "Volume de horas-aula registradas por situação"}
          </p>
        </div>

        <div className="chart-controls-group">
          <div
            className="chart-toggle"
            role="group"
            aria-label="Modo do gráfico temporal"
          >
            <button
              type="button"
              className="chart-toggle-btn"
              aria-pressed={effectiveMode === "frequency"}
              onClick={() => setMode("frequency")}
            >
              Frequência %
            </button>
            <button
              type="button"
              className="chart-toggle-btn"
              aria-pressed={effectiveMode === "hours"}
              onClick={() => setMode("hours")}
            >
              Horas-aula
            </button>
          </div>

          <div
            className="chart-toggle"
            role="group"
            aria-label="Agrupamento temporal"
          >
            <button
              type="button"
              className="chart-toggle-btn"
              aria-pressed={granularity === "week"}
              onClick={() => onGranularityChange("week")}
            >
              Semanal
            </button>
            <button
              type="button"
              className="chart-toggle-btn"
              aria-pressed={granularity === "month"}
              onClick={() => onGranularityChange("month")}
            >
              Mensal
            </button>
          </div>
        </div>
      </div>

      {series.length === 0 ? (
        <div className="chart-empty">
          Nenhuma aula registrada neste período para traçar a evolução temporal.
        </div>
      ) : (
        <div className="chart-body" style={{ width: "100%", height: 265 }}>
          <ResponsiveContainer width="100%" height="100%">
            {effectiveMode === "frequency" ? (
              <AreaChart
                data={series}
                margin={{ top: 14, right: 18, left: -12, bottom: 4 }}
              >
                <defs>
                  <linearGradient
                    id="freqAreaGradient"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor="#2952cc" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2952cc" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={{ stroke: "#e2e8f0" }}
                  tickLine={false}
                  minTickGap={16}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(v: number) => `${v}%`}
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<TimelineTooltip mode="frequency" />} />
                <ReferenceLine
                  y={75}
                  stroke="#b45309"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  label={{
                    value: "Mín. 75%",
                    position: "insideTopRight",
                    fill: "#b45309",
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="periodFrequency"
                  name="No bloco"
                  stroke="#94a3b8"
                  strokeWidth={1.6}
                  strokeDasharray="4 4"
                  fill="none"
                  connectNulls
                  dot={{ r: 3, fill: "#94a3b8", strokeWidth: 0 }}
                  activeDot={{ r: 4, fill: "#64748b" }}
                  animationDuration={450}
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeFrequency"
                  name="Acumulada"
                  stroke="#2952cc"
                  strokeWidth={2.5}
                  fill="url(#freqAreaGradient)"
                  connectNulls
                  dot={{
                    r: 3.5,
                    fill: "#ffffff",
                    stroke: "#2952cc",
                    strokeWidth: 2,
                  }}
                  activeDot={{
                    r: 5.5,
                    fill: "#2952cc",
                    stroke: "#ffffff",
                    strokeWidth: 2,
                  }}
                  animationDuration={450}
                />
              </AreaChart>
            ) : (
              <BarChart
                data={series}
                margin={{ top: 14, right: 18, left: -12, bottom: 4 }}
                barCategoryGap="26%"
              >
                <CartesianGrid
                  vertical={false}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={{ stroke: "#e2e8f0" }}
                  tickLine={false}
                  minTickGap={16}
                />
                <YAxis
                  tickFormatter={(v: number) => `${v}h`}
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(41, 82, 204, 0.05)" }}
                  content={<TimelineTooltip mode="hours" />}
                />
                <Bar
                  dataKey="presentHours"
                  name="Presenças"
                  stackId="hours"
                  fill="#15803d"
                  radius={[0, 0, 0, 0]}
                  maxBarSize={42}
                  animationDuration={450}
                />
                <Bar
                  dataKey="certificateHours"
                  name="Atestados"
                  stackId="hours"
                  fill="#0369a1"
                  maxBarSize={42}
                  animationDuration={450}
                />
                <Bar
                  dataKey="absentHours"
                  name="Faltas"
                  stackId="hours"
                  fill="#b91c1c"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                  animationDuration={450}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}

      {series.length > 0 && effectiveMode === "hours" && (
        <div className="chart-inline-legend" aria-hidden="true">
          <span>
            <i style={{ backgroundColor: "#15803d" }} />
            Presenças
          </span>
          <span>
            <i style={{ backgroundColor: "#0369a1" }} />
            Atestados
          </span>
          <span>
            <i style={{ backgroundColor: "#b91c1c" }} />
            Faltas
          </span>
        </div>
      )}
    </section>
  );
}
