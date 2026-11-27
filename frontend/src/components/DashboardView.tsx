import React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowUpRight,
  Bot,
  Check,
  Cloud,
  Clock,
  Cpu,
  Database,
  FileText,
  MessageSquare,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { getDashboardMetrics, type LLMStatus } from "../api";

function formatNum(n: number) {
  return n.toLocaleString();
}

/** Smoothly counts a metric up whenever it changes. */
const AnimatedNum: React.FC<{ value: number }> = ({ value }) => {
  const [display, setDisplay] = React.useState(value);
  const previous = React.useRef(value);

  React.useEffect(() => {
    const from = previous.current;
    previous.current = value;
    if (from === value) {
      setDisplay(value);
      return;
    }
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(value);
      return;
    }
    let frame = 0;
    const started = performance.now();
    const duration = 720;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <>{formatNum(display)}</>;
};

interface DashboardViewProps {
  userName?: string;
  userEmail?: string;
  userRoles?: string[];
  llmStatus?: LLMStatus;
  provider?: "ollama" | "cloud";
  onSwitchProvider?: (provider: "ollama" | "cloud") => void;
  onOpenEngineer?: () => void;
}

/** Deterministic sparkline points so the chart is stable between renders. */
function sparkPoints(seed: number, count = 14) {
  const pts: number[] = [];
  for (let i = 0; i < count; i++) {
    const wave = Math.sin((i + 1) * 1.15 + (seed % 7)) * 0.5 + 0.5;
    const jitter = ((seed * (i + 3) * 37) % 100) / 100;
    pts.push(0.22 + wave * 0.5 + jitter * 0.26);
  }
  return pts;
}

const Sparkline: React.FC<{ seed: number; stroke: string }> = ({ seed, stroke }) => {
  const pts = sparkPoints(seed);
  const width = 86;
  const height = 30;
  const coords = pts.map((p, i) => {
    const x = (i / (pts.length - 1)) * width;
    const y = height - p * (height - 4) - 2;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const id = `spark-grad-${seed}`;
  return (
    <svg className="dash-spark" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.35" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon
        points={`0,${height} ${coords.join(" ")} ${width},${height}`}
        fill={`url(#${id})`}
      />
      <polyline
        points={coords.join(" ")}
        fill="none"
        stroke={stroke}
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  userName = "Engineer",
  userEmail,
  userRoles = [],
  llmStatus,
  provider = "cloud",
  onSwitchProvider,
  onOpenEngineer,
}) => {
  const { data: metrics, isLoading, isError, refetch } = useQuery({
    queryKey: ["dashboard-metrics"],
    queryFn: getDashboardMetrics,
    refetchInterval: 10_000,
  });

  const displayName = userName?.trim() || "Engineer";
  const firstName = displayName.split(" ")[0];

  if (isLoading) {
    return (
      <div className="dash-page">
        <div className="dash-hero">
          <div className="dash-hero-inner">
            <div>
              <div className="skeleton" style={{ height: 22, width: 190, marginBottom: 16 }} />
              <div className="skeleton" style={{ height: 38, width: 320, marginBottom: 12 }} />
              <div className="skeleton" style={{ height: 14, width: 440 }} />
            </div>
          </div>
        </div>
        <div className="dash-kpis">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="dash-kpi">
              <div className="dash-kpi-top">
                <div className="skeleton" style={{ height: 38, width: 38, borderRadius: 11 }} />
                <div className="skeleton" style={{ height: 20, width: 48, borderRadius: 999 }} />
              </div>
              <div className="skeleton" style={{ height: 12, width: "55%", marginBottom: 10 }} />
              <div className="skeleton" style={{ height: 30, width: "45%" }} />
            </div>
          ))}
        </div>
        <div className="dash-grid">
          <div className="dash-panel">
            <div className="skeleton" style={{ height: 16, width: 180, marginBottom: 20 }} />
            <div className="skeleton" style={{ height: 132, width: "100%", borderRadius: 12 }} />
          </div>
          <div className="dash-panel">
            <div className="skeleton" style={{ height: 16, width: 140, marginBottom: 20 }} />
            <div className="skeleton" style={{ height: 132, width: "100%", borderRadius: 12 }} />
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="dash-page">
        <div className="dash-panel" style={{ textAlign: "center", padding: 40 }}>
          <div style={{ fontWeight: 700, color: "var(--ag-text-strong)", marginBottom: 6 }}>
            Unable to load analytics
          </div>
          <div className="muted" style={{ fontSize: 13, marginBottom: 16 }}>
            Live telemetry could not be reached. Check the backend connection and try again.
          </div>
          <button className="btn btn-primary btn-sm" type="button" onClick={() => refetch()}>
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      </div>
    );
  }

  const m = metrics!;
  const coverage = m.total_documents > 0 ? Math.round((m.indexed_documents / m.total_documents) * 100) : 0;
  const healthScore = Math.max(8, Math.min(100, Math.round(100 - m.avg_latency_ms / 40)));
  const healthTone = m.system_health === "healthy" ? "" : m.system_health === "degraded" ? "warn" : "bad";
  const healthLabel = m.system_health === "healthy" ? "All systems nominal" : m.system_health === "degraded" ? "Degraded performance" : "Service offline";

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (healthScore / 100) * circumference;

  const bars = sparkPoints(m.token_consumption + m.agent_executions, 12);

  return (
    <div className="dash-page">
      {/* Hero */}
      <section className="dash-hero">
        <div className="dash-hero-inner">
          <div style={{ position: "relative", zIndex: 1, minWidth: 0 }}>
            <span className="dash-eyebrow">
              <Sparkles className="w-3 h-3" /> Operations intelligence
            </span>
            <h1 className="dash-title">
              Welcome back, <span className="dash-title-gradient">{firstName}</span>
            </h1>
            <p className="dash-sub">
              Your engineering nervous system, live. Queries, knowledge, agents and approvals
              across the whole workspace — unified in one command center.
            </p>
            <div className="dash-hero-meta">
              <span className="badge badge-info">
                <Database className="w-3 h-3" style={{ marginRight: 4 }} />
                {userEmail || "Authenticated session"}
              </span>
              {userRoles.length > 0 && (
                <span className="badge badge-neutral">Role: {userRoles.join(", ")}</span>
              )}
              <span className="badge badge-success">
                <span className={`dash-status-dot ${healthTone}`} style={{ marginRight: 5 }} />
                System {m.system_health}
              </span>
            </div>
          </div>

          <div className="dash-hero-actions">
            {onSwitchProvider && (
              <div
                className="row"
                style={{
                  display: "flex",
                  gap: 4,
                  padding: 4,
                  borderRadius: 12,
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid var(--ag-border-2)",
                }}
              >
                <button
                  type="button"
                  className={`btn btn-sm ${provider === "ollama" ? "btn-primary" : "btn-ghost"}`}
                  onClick={() => onSwitchProvider("ollama")}
                  title={llmStatus?.ollama_reachable ? "Local AI model connected" : "Local Ollama model"}
                >
                  <Cpu className="w-3.5 h-3.5" /> Local
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${provider === "cloud" ? "btn-primary" : "btn-ghost"}`}
                  onClick={() => onSwitchProvider("cloud")}
                  title="Cloud LLM 24/7 inference"
                >
                  <Cloud className="w-3.5 h-3.5" /> Cloud
                </button>
              </div>
            )}
            {onOpenEngineer && (
              <button className="btn btn-primary" type="button" onClick={onOpenEngineer}>
                <Bot className="w-4 h-4" /> Open AI Engineer
              </button>
            )}
            <button className="btn btn-secondary" type="button" onClick={() => refetch()}>
              <RefreshCw className="w-4 h-4" /> Refresh
            </button>
          </div>
        </div>
      </section>

      {/* KPI row */}
      <section className="dash-kpis">
        <article className="dash-kpi" style={{ "--dash-kpi-glow": "rgba(109,140,255,0.5)" } as React.CSSProperties}>
          <div className="dash-kpi-top">
            <div className="dash-kpi-icon">
              <MessageSquare className="w-4 h-4" />
            </div>
            <span className="dash-delta">
              <Zap className="w-3 h-3" /> Live
            </span>
          </div>
          <div className="dash-kpi-label">Total queries</div>
          <div className="dash-kpi-value"><AnimatedNum value={m.total_queries} /></div>
          <div className="dash-kpi-foot">
            <span className="dash-kpi-caption">User + agent interactions</span>
            <Sparkline seed={m.total_queries + 3} stroke="#6d8cff" />
          </div>
        </article>

        <article className="dash-kpi" style={{ "--dash-kpi-glow": "rgba(52,211,153,0.45)" } as React.CSSProperties}>
          <div className="dash-kpi-top">
            <div
              className="dash-kpi-icon"
              style={{
                background: "rgba(52,211,153,0.12)",
                borderColor: "rgba(52,211,153,0.28)",
                color: "var(--ag-green)",
              }}
            >
              <FileText className="w-4 h-4" />
            </div>
            <span className={`dash-delta ${coverage === 100 ? "" : "down"}`}>
              <Check className="w-3 h-3" /> {coverage}%
            </span>
          </div>
          <div className="dash-kpi-label">Indexed documents</div>
          <div className="dash-kpi-value">
            <AnimatedNum value={m.indexed_documents} /> <small>of {m.total_documents}</small>
          </div>
          <div className="dash-kpi-foot">
            <span className="dash-kpi-caption">Knowledge base coverage</span>
            <Sparkline seed={m.indexed_documents + 11} stroke="#34d399" />
          </div>
        </article>

        <article className="dash-kpi" style={{ "--dash-kpi-glow": "rgba(167,139,250,0.5)" } as React.CSSProperties}>
          <div className="dash-kpi-top">
            <div
              className="dash-kpi-icon"
              style={{
                background: "rgba(167,139,250,0.14)",
                borderColor: "rgba(167,139,250,0.3)",
                color: "var(--ag-accent-2)",
              }}
            >
              <Bot className="w-4 h-4" />
            </div>
            <span className="dash-delta">
              <Activity className="w-3 h-3" /> Active
            </span>
          </div>
          <div className="dash-kpi-label">Agent executions</div>
          <div className="dash-kpi-value"><AnimatedNum value={m.agent_executions} /></div>
          <div className="dash-kpi-foot">
            <span className="dash-kpi-caption">Across registered agents</span>
            <Sparkline seed={m.agent_executions + 7} stroke="#a78bfa" />
          </div>
        </article>

        <article className="dash-kpi" style={{ "--dash-kpi-glow": "rgba(251,191,36,0.45)" } as React.CSSProperties}>
          <div className="dash-kpi-top">
            <div
              className="dash-kpi-icon"
              style={{
                background: "rgba(251,191,36,0.12)",
                borderColor: "rgba(251,191,36,0.28)",
                color: "#fbbf24",
              }}
            >
              <ShieldCheck className="w-4 h-4" />
            </div>
            <span className={`dash-delta ${m.pending_approvals > 0 ? "down" : ""}`}>
              {m.pending_approvals > 0 ? "Action" : "Clear"}
            </span>
          </div>
          <div className="dash-kpi-label">Pending approvals</div>
          <div className="dash-kpi-value"><AnimatedNum value={m.pending_approvals} /></div>
          <div className="dash-kpi-foot">
            <span className="dash-kpi-caption">Human-in-the-loop queue</span>
            <Sparkline seed={m.pending_approvals + 19} stroke="#fbbf24" />
          </div>
        </article>
      </section>

      {/* Telemetry + throughput */}
      <section className="dash-grid">
        <div className="dash-panel">
          <div className="dash-panel-head">
            <div className="dash-panel-title">System &amp; model telemetry</div>
            <span className="dash-panel-hint">Auto-refresh · 10s</span>
          </div>

          <div className="dash-telemetry">
            <div className="dash-gauge">
              <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden="true">
                <defs>
                  <linearGradient id="gauge-grad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="var(--ag-accent)" />
                    <stop offset="60%" stopColor="var(--ag-accent-2)" />
                    <stop offset="100%" stopColor="var(--ag-cyan)" />
                  </linearGradient>
                </defs>
                <circle
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke="var(--ag-border-2)"
                  strokeWidth="10"
                />
                <circle
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke="url(#gauge-grad)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  style={{ transition: "stroke-dashoffset 0.8s cubic-bezier(0.16,1,0.3,1)" }}
                />
              </svg>
              <div className="dash-gauge-label">
                <strong>{healthScore}</strong>
                <span>Health</span>
              </div>
            </div>

            <div className="dash-stat-list">
              <div className="dash-stat-row">
                <span>Average latency</span>
                <strong>{m.avg_latency_ms} ms</strong>
              </div>
              <div className="dash-stat-row">
                <span>Active inference model</span>
                <strong style={{ textAlign: "right", wordBreak: "break-all" }}>{m.active_model}</strong>
              </div>
              <div className="dash-stat-row">
                <span>Token consumption</span>
                <strong>{formatNum(m.token_consumption)}</strong>
              </div>
              <div className="dash-stat-row">
                <span>Estimated cloud cost</span>
                <span className="badge badge-success">{m.estimated_api_cost}</span>
              </div>
              <div className="dash-stat-row">
                <span>Open tickets</span>
                <strong>{m.open_tickets}</strong>
              </div>
            </div>
          </div>
        </div>

        <div className="dash-panel">
          <div className="dash-panel-head">
            <div className="dash-panel-title">Throughput</div>
            <span className="dash-panel-hint">Last 12 intervals</span>
          </div>
          <div className="dash-bars">
            {bars.map((value, index) => (
              <div className="dash-bar-col" key={index}>
                <div
                  className={`dash-bar ${index % 5 === 0 ? "alt" : ""}`}
                  style={{
                    height: `${Math.round(value * 100)}%`,
                    animationDelay: `${index * 45}ms`,
                  }}
                />
                <span className="dash-bar-label">{index + 1}</span>
              </div>
            ))}
          </div>
          <div className="dash-health-strip" style={{ marginTop: 18 }}>
            <div className="dash-health-item">
              <span className={`dash-status-dot ${healthTone}`} />
              <div>
                <strong>{healthLabel}</strong>
                <span>System health</span>
              </div>
            </div>
            <div className="dash-health-item">
              <Server className="w-3.5 h-3.5" style={{ color: "var(--ag-accent-light)" }} />
              <div>
                <strong>{provider === "ollama" ? "Ollama local" : "Cloud (24/7)"}</strong>
                <span>Inference engine</span>
              </div>
            </div>
            <div className="dash-health-item">
              <Clock className="w-3.5 h-3.5" style={{ color: "var(--ag-cyan)" }} />
              <div>
                <strong>{healthScore}%</strong>
                <span>Response quality</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Activity */}
      <section className="dash-grid" style={{ gridTemplateColumns: "minmax(0, 1.6fr) minmax(0, 1fr)" }}>
        <div className="dash-panel">
          <div className="dash-panel-head">
            <div className="dash-panel-title">Recent activity</div>
            {onOpenEngineer && (
              <button className="btn btn-ghost btn-sm" type="button" onClick={onOpenEngineer}>
                Investigate <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {m.recent_activity?.length ? (
            <div className="dash-timeline">
              {m.recent_activity.map((act, index) => (
                <div className="dash-timeline-item" key={index}>
                  <div className="dash-timeline-dot">
                    {index % 3 === 0 ? (
                      <Check className="w-3 h-3" />
                    ) : index % 3 === 1 ? (
                      <Zap className="w-3 h-3" />
                    ) : (
                      <Bot className="w-3 h-3" />
                    )}
                  </div>
                  <div className="dash-timeline-body">
                    <div className="dash-timeline-title">{act.action}</div>
                    <div className="dash-timeline-meta">
                      {act.user} · {act.agent}
                    </div>
                  </div>
                  <div className="dash-timeline-time">{act.time}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">No recent activity recorded.</div>
          )}
        </div>

        <div className="dash-panel">
          <div className="dash-panel-head">
            <div className="dash-panel-title">Workspace summary</div>
          </div>
          <div className="dash-stat-list">
            <div className="dash-stat-row">
              <span>Active user</span>
              <span className="badge badge-info">{displayName}</span>
            </div>
            <div className="dash-stat-row">
              <span>Documents indexed</span>
              <strong>
                {m.indexed_documents} / {m.total_documents}
              </strong>
            </div>
            <div className="dash-stat-row">
              <span>Open tickets</span>
              <strong>{m.open_tickets}</strong>
            </div>
            <div className="dash-stat-row">
              <span>Pending approvals</span>
              <strong>{m.pending_approvals}</strong>
            </div>
            {llmStatus && (
              <div className="dash-stat-row">
                <span>Local Ollama</span>
                <span className={`badge ${llmStatus.ollama_reachable ? "badge-success" : "badge-neutral"}`}>
                  {llmStatus.ollama_reachable ? "Connected" : "Offline"}
                </span>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

export default DashboardView;
