import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Gift, Search, Sparkles, X, Zap } from "lucide-react";
import type { FreeModelInfo } from "../api";

interface ModelPickerProps {
  models: FreeModelInfo[];
  value: string | null;
  defaultModel?: string;
  loading?: boolean;
  onChange: (id: string) => void;
  /** `chip` for the titlebar, `field` for the composer toolbar. */
  variant?: "chip" | "field";
  disabled?: boolean;
}

const RECENT_KEY = "opspilot_recent_models";

function readRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function writeRecent(id: string) {
  try {
    const next = [id, ...readRecent().filter(item => item !== id)].slice(0, 4);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {}
}

function shortName(model: FreeModelInfo | undefined, fallback = "Free model") {
  if (!model) return fallback;
  return model.name.replace(/\s*\(free\)\s*$/i, "").replace(/^.*?:\s*/, "");
}

function contextLabel(value: number | null) {
  if (!value) return null;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 1)}M ctx`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}K ctx`;
  return `${value} ctx`;
}

export const ModelPicker: React.FC<ModelPickerProps> = ({
  models,
  value,
  defaultModel,
  loading = false,
  onChange,
  variant = "field",
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>(() => readRecent());
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const query = window.matchMedia("(max-width: 768px)");
    const onChange = (event: MediaQueryListEvent) => setIsMobile(event.matches);
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, []);

  const selected = useMemo(
    () => models.find(model => model.id === value) ?? models.find(model => model.id === defaultModel),
    [models, value, defaultModel]
  );

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    const timer = window.setTimeout(() => searchRef.current?.focus(), 40);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [open]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return models;
    return models.filter(model =>
      `${model.name} ${model.id} ${model.description}`.toLowerCase().includes(needle)
    );
  }, [models, query]);

  const recentModels = useMemo(
    () =>
      recent
        .map(id => models.find(model => model.id === id))
        .filter((model): model is FreeModelInfo => Boolean(model))
        .slice(0, 4),
    [recent, models]
  );

  const choose = (model: FreeModelInfo) => {
    onChange(model.id);
    const next = [model.id, ...recent.filter(id => id !== model.id)].slice(0, 4);
    setRecent(next);
    writeRecent(model.id);
    setOpen(false);
  };

  const triggerLabel = selected ? shortName(selected) : "Choose free model";

  const renderPanel = () => (
    <div className="mp-panel" ref={panelRef} role="dialog" aria-label="Select a free AI model">
      <div className="mp-panel-head">
        <div>
          <div className="mp-panel-title">Free AI models</div>
          <div className="mp-panel-sub">Zero-cost inference · $0.00 per token</div>
        </div>
        <button type="button" className="mp-close" onClick={() => setOpen(false)} aria-label="Close model picker">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="mp-search">
        <Search className="w-3.5 h-3.5" />
        <input
          ref={searchRef}
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="Search models, providers…"
          aria-label="Search models"
        />
      </div>

      <div className="mp-scroll">
        {recentModels.length > 0 && !query && (
          <div className="mp-group">
            <div className="mp-group-label">Recent</div>
            {recentModels.map(model => (
              <ModelRow key={`recent-${model.id}`} model={model} active={model.id === selected?.id} onSelect={choose} recent />
            ))}
          </div>
        )}

        <div className="mp-group">
          <div className="mp-group-label">
            All free models
            <span className="mp-group-count">{models.length}</span>
          </div>
          {loading ? (
            <div className="mp-empty">
              <span className="mp-spinner" /> Loading the live catalog…
            </div>
          ) : filtered.length === 0 ? (
            <div className="mp-empty">No free models match “{query}”.</div>
          ) : (
            filtered.map(model => (
              <ModelRow
                key={model.id}
                model={model}
                active={model.id === selected?.id}
                isDefault={model.id === defaultModel}
                onSelect={choose}
              />
            ))
          )}
        </div>
      </div>

      <div className="mp-panel-foot">
        <Zap className="w-3 h-3" />
        <span>OpsPilot only routes to models priced at $0.00 — you can never be charged.</span>
      </div>
    </div>
  );

  return (
    <div className={`mp-root ${variant} ${open ? "open" : ""}`} ref={rootRef}>
      <button
        type="button"
        className={`mp-trigger ${variant}`}
        onClick={() => setOpen(prev => !prev)}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={selected ? `${selected.name} · $0.00` : "Choose a free AI model"}
      >
        <span className="mp-trigger-icon">
          <Sparkles className="w-3.5 h-3.5" />
        </span>
        <span className="mp-trigger-name">{loading ? "Loading models…" : triggerLabel}</span>
        <span className="mp-free-pill">
          <Gift className="w-2.5 h-2.5" /> Free
        </span>
        <ChevronDown className={`w-3.5 h-3.5 mp-chevron ${open ? "flip" : ""}`} />
      </button>

      {open && (isMobile
        ? createPortal(
            <>
              <div className="mp-backdrop" onClick={() => setOpen(false)} />
              {renderPanel()}
            </>,
            document.body
          )
        : renderPanel())}
    </div>
  );
};

function ModelRow({
  model,
  active,
  isDefault,
  recent,
  onSelect,
}: {
  model: FreeModelInfo;
  active: boolean;
  isDefault?: boolean;
  recent?: boolean;
  onSelect: (model: FreeModelInfo) => void;
}) {
  const provider = model.id.split("/")[0];
  const ctx = contextLabel(model.context_length);
  return (
    <button type="button" className={`mp-row ${active ? "active" : ""}`} onClick={() => onSelect(model)}>
      <span className="mp-row-icon">{provider.slice(0, 2).toUpperCase()}</span>
      <span className="mp-row-body">
        <span className="mp-row-name">
          {shortName(model)}
          {isDefault && <span className="mp-default-tag">Default</span>}
          {recent && <span className="mp-recent-tag">Recent</span>}
        </span>
        <span className="mp-row-meta">
          <span className="mp-row-provider">{provider}</span>
          {ctx && <span>·</span>}
          {ctx && <span>{ctx}</span>}
          <span className="mp-row-free">$0.00</span>
        </span>
      </span>
      {active ? <Check className="w-4 h-4 mp-row-check" /> : null}
    </button>
  );
}

export default ModelPicker;
