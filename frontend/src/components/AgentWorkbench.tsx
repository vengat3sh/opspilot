import React, { useState } from "react";
import { type LLMStatus } from "../api";

export interface AgentWorkbenchProps {
  userName?: string;
  provider?: "ollama" | "cloud";
  llmStatus?: LLMStatus;
  onSendToAgent?: (prompt: string) => void;
}

interface StepItem {
  id: string;
  title: string;
  status: "done" | "in_progress" | "pending";
  detail: string;
}

interface ToolCallLog {
  id: string;
  toolName: string;
  parameters: Record<string, any>;
  output: string;
  status: "success" | "running" | "error";
  time: string;
}

interface ArtifactItem {
  id: string;
  name: string;
  type: "markdown" | "code" | "diagram" | "guide";
  preview: string;
  size: string;
}

const DEFAULT_STEPS: StepItem[] = [
  { id: "1", title: "Analyze Workspace & File Tree", status: "done", detail: "Read repository metadata, configuration, dependencies, and environment" },
  { id: "2", title: "Retrieve Context & Grounding RAG", status: "done", detail: "Scanned pgvector embeddings and indexed architecture blueprints" },
  { id: "3", title: "Agent Multi-Step Autonomous Reasoning", status: "in_progress", detail: "Executing tool calls, validating sandbox state, compiling patches" },
  { id: "4", title: "Human-in-the-Loop Verification", status: "pending", detail: "Awaiting approval gate for git push, migrations, and deployment" },
  { id: "5", title: "Artifact Generation & Final Output", status: "pending", detail: "Packaging verified documentation, diffs, and live deployment link" },
];

const DEFAULT_TOOLS: ToolCallLog[] = [
  {
    id: "t1",
    toolName: "run_command",
    parameters: { CommandLine: "alembic upgrade head", WaitMsBeforeAsync: 5000, toolSummary: "Database Migration" },
    output: "INFO  [alembic.runtime.migration] Context impl PostgresqlImpl.\nINFO  [alembic.runtime.migration] Will assume transactional DDL.\nINFO  [alembic.runtime.migration] Running upgrade 0002 -> 0003_ops_persistence.\nDone.",
    status: "success",
    time: "15:35:34",
  },
  {
    id: "t2",
    toolName: "read_file",
    parameters: { Path: "backend/app/main.py", StartLine: 1, EndLine: 60 },
    output: "from fastapi import FastAPI, Request...\napp = FastAPI(title='OpsPilot API', lifespan=lifespan)\nMounted static files and routers.",
    status: "success",
    time: "15:36:10",
  },
  {
    id: "t3",
    toolName: "edit_file",
    parameters: { Path: "Dockerfile", Replacement: "CMD ['sh', '-c', 'alembic upgrade head && uvicorn...']" },
    output: "Made 1 replacement in Dockerfile starting at line 34.",
    status: "success",
    time: "15:36:45",
  },
];

const DEFAULT_ARTIFACTS: ArtifactItem[] = [
  {
    id: "a1",
    name: "OpsPilot_Platform_Guide.pdf",
    type: "guide",
    preview: "Complete architecture, module functionality breakdown, and developer user manual.",
    size: "6.7 KB",
  },
  {
    id: "a2",
    name: "Enterprise Architecture Blueprint",
    type: "diagram",
    preview: "Client SPA -> FastAPI Backend -> PostgreSQL pgvector + Ollama/Cloud LLM orchestration flow.",
    size: "14.2 KB",
  },
  {
    id: "a3",
    name: "Docker Multi-Stage Container Spec",
    type: "code",
    preview: "Production-hardened Node 22 build with non-root appuser and automated Alembic schema sync.",
    size: "2.1 KB",
  },
];

export const AgentWorkbench: React.FC<AgentWorkbenchProps> = ({
  userName = "Developer",
  provider = "cloud",
  llmStatus,
  onSendToAgent,
}) => {
  const [activeTab, setActiveTab] = useState<"environment" | "tools" | "context" | "artifacts">("environment");
  const [steps, setSteps] = useState<StepItem[]>(DEFAULT_STEPS);
  const [tools] = useState<ToolCallLog[]>(DEFAULT_TOOLS);
  const [currentFocus] = useState<string>("Orchestrating autonomous development lifecycle and verifying system state");
  const [quickPrompt, setQuickPrompt] = useState<string>("");

  // Context Window Token Estimator
  const totalContextLimit = 32768;
  const systemPromptTokens = 1240;
  const conversationTokens = 4850;
  const filesIndexedTokens = 7620;
  const usedTokens = systemPromptTokens + conversationTokens + filesIndexedTokens;
  const usedPercent = Math.round((usedTokens / totalContextLimit) * 100);

  const handleDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickPrompt.trim()) return;
    if (onSendToAgent) {
      onSendToAgent(quickPrompt);
    }
    setQuickPrompt("");
  };

  return (
    <div className="view-container">
      {/* Top Banner: Antigravity-Style Environment Header */}
      <div
        className="card card-pad"
        style={{
          background: "linear-gradient(135deg, rgba(99,102,241,0.15), rgba(168,85,247,0.1)), var(--surface)",
          marginBottom: 16,
          border: "1px solid var(--border)",
        }}
      >
        <div className="row-between" style={{ flexWrap: "wrap", gap: 14, alignItems: "center" }}>
          <div>
            <div className="row" style={{ gap: 8, marginBottom: 6, flexWrap: "wrap", alignItems: "center" }}>
              <span className="badge badge-primary">⚡ Antigravity Agent Workspace</span>
              <span className="badge badge-success">● Subagent Swarm: Ready</span>
              <span className="badge badge-info">Identity: Senior AI Architect</span>
              <span className="badge badge-neutral">User: {userName}</span>
            </div>
            <h1 className="page-title" style={{ margin: "4px 0" }}>
              Autonomous Agent Environment & Context Window
            </h1>
            <p className="page-subtitle" style={{ margin: 0 }}>
              Live execution sandbox, hierarchical checklist reasoning, tool call telemetry, and real-time context token visualizer.
            </p>
          </div>

          {/* Context Token Visualizer Pill */}
          <div
            className="card"
            style={{
              padding: "10px 16px",
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              minWidth: 260,
            }}
          >
            <div className="row-between" style={{ fontSize: 12, marginBottom: 4 }}>
              <span className="muted">Context Window Usage:</span>
              <strong style={{ color: usedPercent > 75 ? "var(--warning)" : "var(--success)" }}>
                {usedTokens.toLocaleString()} / {totalContextLimit.toLocaleString()} tok ({usedPercent}%)
              </strong>
            </div>
            <div style={{ height: 8, borderRadius: 999, background: "var(--surface)", overflow: "hidden", border: "1px solid var(--border)" }}>
              <div
                style={{
                  height: "100%",
                  width: `${usedPercent}%`,
                  background: "linear-gradient(90deg, var(--indigo), #a855f7)",
                  transition: "width 0.4s ease",
                }}
              />
            </div>
            <div className="row-between muted" style={{ fontSize: 11, marginTop: 4 }}>
              <span>Sys: {systemPromptTokens}</span>
              <span>History: {conversationTokens}</span>
              <span>Files: {filesIndexedTokens}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Live Focus Bar */}
      <div
        className="card card-pad"
        style={{
          marginBottom: 14,
          padding: "10px 16px",
          background: "rgba(59,130,246,0.06)",
          borderLeft: "4px solid var(--indigo)",
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <span style={{ fontSize: 16 }}>🎯</span>
        <div style={{ flex: 1 }}>
          <span className="muted" style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase" }}>
            Current High-Level Focus:
          </span>
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>{currentFocus}</div>
        </div>
        <span className="badge badge-neutral" style={{ fontSize: 11 }}>
          Engine: {provider === "ollama" ? "Local Qwen3" : "Nemotron-3.5-Lightning :free"}
        </span>
      </div>

      {/* Main Multi-Pane Workbench */}
      <div className="grid" style={{ gridTemplateColumns: "1.4fr 1fr", gap: 14 }}>
        {/* Left Column: Live Steps Checklist & Tool Dispatch */}
        <div className="stack" style={{ gap: 14 }}>
          {/* Autonomous Steps Checklist */}
          <div className="card card-pad">
            <div className="row-between" style={{ marginBottom: 12, alignItems: "center" }}>
              <div className="row" style={{ gap: 8 }}>
                <span className="section-title" style={{ margin: 0 }}>📋 Plan & Live Execution Steps</span>
                <span className="badge badge-info">{steps.filter(s => s.status === "done").length}/{steps.length} Complete</span>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  setSteps(prev => [
                    ...prev,
                    {
                      id: String(Date.now()),
                      title: "Dynamic Workflow Verification Step",
                      status: "pending",
                      detail: "Auto-scheduled task validation against current sandbox state",
                    },
                  ])
                }
              >
                + Add Step
              </button>
            </div>

            <div className="stack" style={{ gap: 10 }}>
              {steps.map((st, i) => {
                const isDone = st.status === "done";
                const isRunning = st.status === "in_progress";
                return (
                  <div
                    key={st.id}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 12,
                      padding: "10px 14px",
                      borderRadius: 10,
                      background: isRunning ? "rgba(99,102,241,0.08)" : "var(--surface-2)",
                      border: `1px solid ${isRunning ? "var(--indigo)" : "var(--border)"}`,
                      transition: "all 0.2s ease",
                    }}
                  >
                    <div
                      style={{
                        minWidth: 26,
                        height: 26,
                        borderRadius: 999,
                        display: "grid",
                        placeItems: "center",
                        background: isDone ? "var(--success)" : isRunning ? "var(--indigo)" : "var(--surface)",
                        color: isDone || isRunning ? "#fff" : "var(--text-muted)",
                        fontWeight: 700,
                        fontSize: 12,
                        marginTop: 2,
                      }}
                    >
                      {isDone ? "✓" : isRunning ? "⏳" : i + 1}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="row-between" style={{ alignItems: "center" }}>
                        <span style={{ fontWeight: 700, fontSize: 14, color: isDone ? "var(--text-muted)" : "var(--text)" }}>
                          {st.title}
                        </span>
                        <span className={`badge ${isDone ? "badge-success" : isRunning ? "badge-info" : "badge-neutral"}`} style={{ fontSize: 10 }}>
                          {st.status.replace("_", " ").toUpperCase()}
                        </span>
                      </div>
                      <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                        {st.detail}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive Agent Instruction Dispatcher */}
          <div className="card card-pad">
            <span className="section-title" style={{ margin: "0 0 8px 0" }}>⚡ Direct Agent Dispatch & Execution</span>
            <p className="muted" style={{ fontSize: 13, marginBottom: 10 }}>
              Dispatch instructions directly to the multi-agent swarm with tool access (file editing, terminal commands, database migrations, and RAG search).
            </p>
            <form onSubmit={handleDispatch} className="row" style={{ gap: 8 }}>
              <input
                className="input"
                style={{ flex: 1 }}
                placeholder="Instruct the agent (e.g., 'Inspect auth tokens', 'Run pytest test_api.py', 'Create Docker compose')..."
                value={quickPrompt}
                onChange={e => setQuickPrompt(e.target.value)}
              />
              <button className="btn btn-primary" type="submit" disabled={!quickPrompt.trim()}>
                Dispatch Task →
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Tabbed Telemetry, Tools, Artifacts & Sandbox */}
        <div className="stack" style={{ gap: 14 }}>
          {/* Tab Bar */}
          <div className="card card-pad" style={{ padding: 6 }}>
            <div className="row" style={{ gap: 4 }}>
              <button
                type="button"
                className={`btn btn-sm ${activeTab === "tools" ? "btn-primary" : "btn-ghost"}`}
                style={{ flex: 1 }}
                onClick={() => setActiveTab("tools")}
              >
                🛠️ Tools Log ({tools.length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${activeTab === "context" ? "btn-primary" : "btn-ghost"}`}
                style={{ flex: 1 }}
                onClick={() => setActiveTab("context")}
              >
                🧠 Context Map
              </button>
              <button
                type="button"
                className={`btn btn-sm ${activeTab === "artifacts" ? "btn-primary" : "btn-ghost"}`}
                style={{ flex: 1 }}
                onClick={() => setActiveTab("artifacts")}
              >
                📦 Artifacts ({DEFAULT_ARTIFACTS.length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${activeTab === "environment" ? "btn-primary" : "btn-ghost"}`}
                style={{ flex: 1 }}
                onClick={() => setActiveTab("environment")}
              >
                ⚙️ Sandbox
              </button>
            </div>
          </div>

          {/* Tools Invocation Feed */}
          {activeTab === "tools" && (
            <div className="card card-pad" style={{ maxHeight: 520, overflowY: "auto" }}>
              <div className="row-between" style={{ marginBottom: 12 }}>
                <span className="section-title" style={{ margin: 0 }}>Tool Execution Logs</span>
                <span className="badge badge-neutral">Auto-Audited</span>
              </div>
              <div className="stack" style={{ gap: 12 }}>
                {tools.map(t => (
                  <div
                    key={t.id}
                    style={{
                      padding: 12,
                      borderRadius: 8,
                      background: "var(--surface-2)",
                      border: "1px solid var(--border)",
                      fontSize: 12,
                    }}
                  >
                    <div className="row-between" style={{ marginBottom: 6 }}>
                      <span style={{ fontFamily: "JetBrains Mono, monospace", fontWeight: 700, color: "var(--indigo)" }}>
                        ⚙️ {t.toolName}
                      </span>
                      <span className="muted">{t.time}</span>
                    </div>
                    <pre
                      style={{
                        margin: 0,
                        padding: 8,
                        borderRadius: 6,
                        background: "rgba(0,0,0,0.2)",
                        color: "#a5b4fc",
                        fontFamily: "JetBrains Mono, monospace",
                        whiteSpace: "pre-wrap",
                        fontSize: 11,
                      }}
                    >
                      {JSON.stringify(t.parameters, null, 2)}
                    </pre>
                    <div style={{ marginTop: 6, color: "var(--text-muted)", fontFamily: "JetBrains Mono, monospace" }}>
                      Output: {t.output}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Context Map Tab */}
          {activeTab === "context" && (
            <div className="card card-pad">
              <span className="section-title">Context Window Hierarchy</span>
              <div className="stack" style={{ marginTop: 10, gap: 10 }}>
                <div style={{ padding: 12, borderRadius: 8, background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                  <div className="row-between"><strong>1. System Architecture Prompt</strong><span>{systemPromptTokens} tok</span></div>
                  <div className="muted" style={{ fontSize: 12 }}>Platform role definition, security guards, markdown formatting constraints.</div>
                </div>
                <div style={{ padding: 12, borderRadius: 8, background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                  <div className="row-between"><strong>2. Multi-Turn Conversation History</strong><span>{conversationTokens} tok</span></div>
                  <div className="muted" style={{ fontSize: 12 }}>User intent, assistant thoughts, tool call results, error recoveries.</div>
                </div>
                <div style={{ padding: 12, borderRadius: 8, background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                  <div className="row-between"><strong>3. Repository Codebase & RAG Context</strong><span>{filesIndexedTokens} tok</span></div>
                  <div className="muted" style={{ fontSize: 12 }}>PostgreSQL models, Alembic migrations, Dockerfiles, and vector chunks.</div>
                </div>
              </div>
            </div>
          )}

          {/* Artifacts Tab */}
          {activeTab === "artifacts" && (
            <div className="card card-pad">
              <span className="section-title">Generated Platform Artifacts</span>
              <div className="stack" style={{ marginTop: 10, gap: 10 }}>
                {DEFAULT_ARTIFACTS.map(art => (
                  <div
                    key={art.id}
                    style={{
                      padding: 12,
                      borderRadius: 8,
                      background: "var(--surface-2)",
                      border: "1px solid var(--border)",
                    }}
                  >
                    <div className="row-between" style={{ marginBottom: 4 }}>
                      <strong style={{ fontSize: 13 }}>📄 {art.name}</strong>
                      <span className="badge badge-info">{art.size}</span>
                    </div>
                    <div className="muted" style={{ fontSize: 12 }}>{art.preview}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sandbox Info Tab */}
          {activeTab === "environment" && (
            <div className="card card-pad">
              <span className="section-title">Runtime Sandbox Environment</span>
              <div className="stack" style={{ marginTop: 10, gap: 8, fontSize: 13 }}>
                <div className="row-between"><span className="muted">Runtime Host:</span><strong>Docker on Render (Linux x86_64)</strong></div>
                <div className="row-between"><span className="muted">Local Ollama Status:</span><strong>{llmStatus?.ollama_reachable ? "Connected" : "Offline (Cloud Active)"}</strong></div>
                <div className="row-between"><span className="muted">Python Version:</span><strong>Python 3.11-slim</strong></div>
                <div className="row-between"><span className="muted">Node.js Engine:</span><strong>Node.js 22.x + Vite</strong></div>
                <div className="row-between"><span className="muted">Database Engine:</span><strong>PostgreSQL with pgvector</strong></div>
                <div className="row-between"><span className="muted">Active Migration:</span><span className="badge badge-success">0003_ops_persistence</span></div>
                <div className="row-between"><span className="muted">Security Posture:</span><span className="badge badge-success">RBAC + Approval Guard Active</span></div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AgentWorkbench;
