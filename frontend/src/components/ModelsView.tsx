import React, { useMemo, useState } from "react";
import {
  Check,
  Cpu,
  Gift,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import type { FreeModelInfo, LLMStatus } from "../api";

interface ModelsViewProps {
  models: FreeModelInfo[];
  defaultModel?: string;
  selectedModel: string | null;
  onSelectModel: (id: string) => void;
  loading?: boolean;
  onRefresh?: () => void;
  llmStatus?: LLMStatus;
  provider: "ollama" | "cloud";
  onSwitchProvider: (p: "ollama" | "cloud") => void;
}

function shortName(name: string) {
  // Strip a leading "Provider: " prefix — the provider is shown separately.
  return name.replace(/\s*\(free\)\s*$/i, "").replace(/^[^:]{1,24}:\s*/, "");
}

function ctxLabel(value: number | null) {
  if (!value) return "—";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 1)}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
  return String(value);
}

export const ModelsView: React.FC<ModelsViewProps> = ({
  models,
  defaultModel,
  selectedModel,
  onSelectModel,
  loading = false,
  onRefresh,
  llmStatus,
  provider,
  onSwitchProvider,
}) => {
  const [query, setQuery] = useState("");
  const activeModel = selectedModel || defaultModel || "";

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return models;
    return models.filter(model =>
      `${model.name} ${model.id} ${model.description}`.toLowerCase().includes(needle)
    );
  }, [models, query]);

  const providers = useMemo(
    () => new Set(models.map(model => model.id.split("/")[0])).size,
    [models]
  );

  return (
    <div className="mv-page">
      <section className="mv-hero">
        <div className="mv-hero-copy">
          <div className="mv-eyebrow">
            <Gift className="w-3.5 h-3.5" /> Zero-cost inference catalog
          </div>
          <h1 className="mv-title">Free AI models, wired into the workspace.</h1>
          <p className="mv-sub">
            Pick any model priced at $0.00 and every chat turn, agent run, and code review
            will route through it. The safety guard blocks paid models automatically.
          </p>
          <div className="mv-hero-actions">
            <button
              type="button"
              className="btn btn-primary mv-cta"
              onClick={() => onSelectModel(activeModel || models[0]?.id)}
              disabled={!models.length}
            >
              <Sparkles className="w-4 h-4" /> Use active model in chats
            </button>
            <button
              type="button"
              className={`btn btn-secondary mv-cta ${provider === "ollama" ? "is-on" : ""}`}
              onClick={() => onSwitchProvider(provider === "ollama" ? "cloud" : "ollama")}
            >
              <Cpu className="w-4 h-4" />
              {provider === "ollama" ? "Local engine active" : "Switch to local engine"}
            </button>
          </div>
        </div>
        <div className="mv-hero-stats">
          <div className="mv-stat">
            <span className="mv-stat-label">Free models</span>
            <span className="mv-stat-value">{models.length || "—"}</span>
            <span className="mv-stat-foot">$0.00 / token</span>
          </div>
          <div className="mv-stat">
            <span className="mv-stat-label">Providers</span>
            <span className="mv-stat-value">{providers || "—"}</span>
            <span className="mv-stat-foot">live catalog</span>
          </div>
          <div className="mv-stat">
            <span className="mv-stat-label">Safety guard</span>
            <span className="mv-stat-value mv-ok">
              <ShieldCheck className="w-5 h-5" /> On
            </span>
            <span className="mv-stat-foot">paid routes blocked</span>
          </div>
        </div>
      </section>

      <div className="mv-toolbar">
        <div className="mv-search">
          <Search className="w-4 h-4" />
          <input
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search free models…"
            aria-label="Search free models"
          />
        </div>
        <div className="mv-toolbar-meta">
          <span className="badge badge-success">
            <Zap className="w-3 h-3" /> {loading ? "Syncing…" : `${filtered.length} available`}
          </span>
          {defaultModel && (
            <span className="mv-default-chip" title="Workspace default">
              <Server className="w-3 h-3" /> Default: {defaultModel.split("/")[0]}
            </span>
          )}
          {onRefresh && (
            <button type="button" className="btn btn-ghost btn-sm mv-refresh" onClick={onRefresh} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "spin" : ""}`} /> Refresh
            </button>
          )}
        </div>
      </div>

      {loading && models.length === 0 ? (
        <div className="mv-grid">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="mv-card skeleton" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mv-empty">
          <Gift className="w-6 h-6" />
          <div className="mv-empty-title">No free models match that search.</div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQuery("")}>
            Clear search
          </button>
        </div>
      ) : (
        <div className="mv-grid">
          {filtered.map(model => {
            const active = model.id === activeModel;
            const providerName = model.id.split("/")[0];
            return (
              <article key={model.id} className={`mv-card ${active ? "active" : ""}`}>
                <div className="mv-card-head">
                  <div className="mv-card-icon">{providerName.slice(0, 2).toUpperCase()}</div>
                  <div className="mv-card-title-wrap">
                    <div className="mv-card-title">{shortName(model.name)}</div>
                    <div className="mv-card-provider">{providerName}</div>
                  </div>
                  {model.is_default && <span className="mv-tag">Default</span>}
                  {active && <span className="mv-tag mv-tag-active">In use</span>}
                </div>

                <p className="mv-card-desc">
                  {model.description
                    ? model.description.length > 150
                      ? `${model.description.slice(0, 150)}…`
                      : model.description
                    : "Free-tier chat model available through OpenRouter."}
                </p>

                <div className="mv-card-metrics">
                  <span className="mv-metric">
                    <Cpu className="w-3 h-3" /> {ctxLabel(model.context_length)} context
                  </span>
                  <span className="mv-metric">
                    <Gift className="w-3 h-3" /> $0.00
                  </span>
                </div>

                <div className="mv-card-foot">
                  <code className="mv-model-id" title={model.id}>{model.id}</code>
                  <button
                    type="button"
                    className={`btn btn-sm ${active ? "btn-secondary" : "btn-primary"}`}
                    onClick={() => onSelectModel(model.id)}
                    disabled={active}
                  >
                    {active ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Active
                      </>
                    ) : (
                      <>Use model</>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {llmStatus && (
        <div className="mv-status-strip">
          <div>
            <span className={`ag-dot ${llmStatus.ollama_reachable ? "green" : "blue"}`} />
            {llmStatus.ollama_reachable ? "Local Ollama reachable" : "Cloud inference active"}
          </div>
          <div className="mv-status-note">
            {llmStatus.cloud_configured
              ? "Cloud key configured · free routing enforced"
              : "Cloud key missing · add CLOUD_API_KEY to enable free models"}
            {llmStatus.cloud_model ? ` · ${llmStatus.cloud_model}` : ""}
          </div>
        </div>
      )}
    </div>
  );
};

export default ModelsView;
