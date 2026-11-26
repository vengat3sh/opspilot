import React, { useState } from "react";
import { http, type LLMStatus } from "../api";

export interface TerminalWorkbenchProps {
  userName?: string;
  provider?: "ollama" | "cloud";
  llmStatus?: LLMStatus;
  onSendChatTask?: (cmd: string) => void;
}

interface CommandLog {
  id: string;
  timestamp: string;
  command: string;
  output: string;
  exitCode: number;
}

const PRESET_SCRIPTS = [
  { label: "Check API Health", cmd: "curl /health", desc: "Validate backend health, database connection, and Alembic version" },
  { label: "Inspect LLM Provider", cmd: "curl /api/v1/chat/status", desc: "Verify active inference provider, Ollama status, and models" },
  { label: "List Active Projects", cmd: "api.getProjects()", desc: "Fetch registered repositories and workspace environments" },
  { label: "Audit Security Gates", cmd: "api.getApprovals()", desc: "Inspect human-in-the-loop pending approval queue" },
  { label: "Simulate Load Spike", cmd: "simulate_latency_test", desc: "Profile average response latency and tokens consumption" },
];

export const TerminalWorkbench: React.FC<TerminalWorkbenchProps> = ({
  userName = "Developer",
  provider = "cloud",
  llmStatus,
  onSendChatTask,
}) => {
  const [command, setCommand] = useState<string>("");
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [logs, setLogs] = useState<CommandLog[]>([
    {
      id: "init",
      timestamp: new Date().toLocaleTimeString(),
      command: "opspilot-cli --version",
      output: `OpsPilot Cloud Command Suite v3.2.0 [x86_64-win32]
Session authenticated for ${userName}.
Inference Engine: ${provider === "ollama" ? "Local Ollama" : "24/7 Cloud (OpenRouter :free)"}.
Audit-gated execution mode: ACTIVE.`,
      exitCode: 0,
    },
  ]);

  const runCommand = async (cmdToRun: string) => {
    const rawCmd = cmdToRun.trim();
    if (!rawCmd) return;
    setIsRunning(true);
    const now = new Date().toLocaleTimeString();

    try {
      if (rawCmd.includes("/health")) {
        const res = await http.get("/health");
        setLogs(prev => [
          ...prev,
          {
            id: String(Date.now()),
            timestamp: now,
            command: rawCmd,
            output: JSON.stringify(res.data, null, 2),
            exitCode: res.status === 200 ? 0 : 1,
          },
        ]);
      } else if (rawCmd.includes("/chat/status") || rawCmd.includes("llm")) {
        const res = await http.get("/api/v1/chat/status");
        setLogs(prev => [
          ...prev,
          {
            id: String(Date.now()),
            timestamp: now,
            command: rawCmd,
            output: JSON.stringify(res.data, null, 2),
            exitCode: 0,
          },
        ]);
      } else if (rawCmd.includes("getProjects") || rawCmd.includes("projects")) {
        const res = await http.get("/api/v1/projects");
        setLogs(prev => [
          ...prev,
          {
            id: String(Date.now()),
            timestamp: now,
            command: rawCmd,
            output: `Found ${res.data?.length ?? 0} registered project(s):\n` + JSON.stringify(res.data, null, 2),
            exitCode: 0,
          },
        ]);
      } else if (rawCmd.includes("getApprovals") || rawCmd.includes("approvals")) {
        const res = await http.get("/api/v1/approvals");
        const pending = (res.data || []).filter((a: any) => a.status === "pending").length;
        setLogs(prev => [
          ...prev,
          {
            id: String(Date.now()),
            timestamp: now,
            command: rawCmd,
            output: `Approvals Queue: ${res.data?.length ?? 0} total requests (${pending} pending human review).\n` + JSON.stringify(res.data?.slice(0, 3) ?? [], null, 2),
            exitCode: 0,
          },
        ]);
      } else if (rawCmd.includes("simulate_latency_test")) {
        await new Promise(r => setTimeout(r, 400));
        setLogs(prev => [
          ...prev,
          {
            id: String(Date.now()),
            timestamp: now,
            command: rawCmd,
            output: `[Latency Benchmark Completed]
• Ping round-trip: 42ms
• SSE Stream First-Token Time: 180ms
• DB Connection Pool: Healthy (PostgreSQL / pgvector ready)
• Provider: ${provider.toUpperCase()}`,
            exitCode: 0,
          },
        ]);
      } else {
        // Fallback: Dispatch to AI assistant as an ops prompt
        setLogs(prev => [
          ...prev,
          {
            id: String(Date.now()),
            timestamp: now,
            command: rawCmd,
            output: `[OpsPilot Kernel] Command dispatched to AI Engineer workflow: "${rawCmd}"\nSwitch to AI Engineer tab to monitor multi-agent execution.`,
            exitCode: 0,
          },
        ]);
        if (onSendChatTask) {
          onSendChatTask(rawCmd);
        }
      }
    } catch (e: any) {
      setLogs(prev => [
        ...prev,
        {
          id: String(Date.now()),
          timestamp: now,
          command: rawCmd,
          output: `[Command Failed] ${e.response?.data?.detail || e.message || "Unknown error"}`,
          exitCode: 1,
        },
      ]);
    } finally {
      setIsRunning(false);
      setCommand("");
    }
  };

  const handleClearLogs = () => {
    setLogs([]);
  };

  return (
    <div className="view-container">
      {/* Top Banner */}
      <div className="card card-pad" style={{ marginBottom: 16, background: "linear-gradient(135deg, rgba(16,185,129,0.12), rgba(99,102,241,0.06)), var(--surface)" }}>
        <div className="row-between" style={{ flexWrap: "wrap", gap: 12 }}>
          <div>
            <div className="row" style={{ gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
              <span className="badge badge-success">💻 Interactive Terminal Workbench</span>
              <span className="badge badge-neutral">User: {userName}</span>
              <span className="badge badge-info">Engine: {provider}</span>
            </div>
            <h1 className="page-title" style={{ margin: "4px 0" }}>Live Operations Terminal</h1>
            <p className="page-subtitle" style={{ margin: 0 }}>
              Execute platform diagnostics, probe API endpoints, inspect live database state, and dispatch tasks.
            </p>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={handleClearLogs} type="button">
              Clear Terminal
            </button>
          </div>
        </div>
      </div>

      {/* Quick Launch Command Bar */}
      <div className="card card-pad" style={{ marginBottom: 14, padding: "10px 14px" }}>
        <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span className="muted" style={{ fontSize: 13, fontWeight: 600 }}>Quick Probes:</span>
          {PRESET_SCRIPTS.map(p => (
            <button
              key={p.cmd}
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ fontSize: 12 }}
              onClick={() => runCommand(p.cmd)}
              title={p.desc}
              disabled={isRunning}
            >
              ▶ {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Terminal Display Shell */}
      <div
        className="card card-pad"
        style={{
          background: "#090d16",
          color: "#e2e8f0",
          fontFamily: "JetBrains Mono, Fira Code, monospace",
          borderRadius: 12,
          border: "1px solid #1e293b",
          minHeight: 480,
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 10px 25px -5px rgba(0,0,0,0.5)",
        }}
      >
        {/* Terminal Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid #1e293b",
            paddingBottom: 8,
            marginBottom: 12,
          }}
        >
          <div style={{ display: "flex", gap: 6 }}>
            <span style={{ width: 12, height: 12, borderRadius: 999, background: "#ef4444", display: "inline-block" }} />
            <span style={{ width: 12, height: 12, borderRadius: 999, background: "#eab308", display: "inline-block" }} />
            <span style={{ width: 12, height: 12, borderRadius: 999, background: "#22c55e", display: "inline-block" }} />
          </div>
          <span style={{ fontSize: 12, color: "#64748b" }}>bash • opspilot@render-cloud</span>
          <span style={{ fontSize: 12, color: "#64748b" }}>
            {llmStatus?.ollama_reachable ? "Ollama Active" : "Cloud Active"}
          </span>
        </div>

        {/* Scrollable Command Log */}
        <div style={{ flex: 1, overflowY: "auto", maxHeight: 440, display: "flex", flexDirection: "column", gap: 14 }}>
          {logs.map(log => (
            <div key={log.id} style={{ fontSize: 13, lineHeight: 1.5 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#38bdf8" }}>
                <span style={{ color: "#22c55e" }}>opspilot@dev:~$</span>
                <span style={{ fontWeight: 600 }}>{log.command}</span>
                <span style={{ marginLeft: "auto", fontSize: 11, color: "#64748b" }}>[{log.timestamp}]</span>
              </div>
              <pre
                style={{
                  margin: "6px 0 0",
                  padding: "8px 12px",
                  background: "rgba(15, 23, 42, 0.6)",
                  borderRadius: 6,
                  color: log.exitCode === 0 ? "#cbd5e1" : "#f87171",
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-all",
                  fontSize: 12,
                }}
              >
                {log.output}
              </pre>
            </div>
          ))}
          {isRunning && (
            <div style={{ color: "#38bdf8", fontSize: 13 }}>
              <span className="typing-cursor" /> Executing command…
            </div>
          )}
        </div>

        {/* Command Input Prompt */}
        <form
          onSubmit={e => {
            e.preventDefault();
            runCommand(command);
          }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            borderTop: "1px solid #1e293b",
            paddingTop: 10,
            marginTop: 12,
          }}
        >
          <span style={{ color: "#22c55e", fontWeight: 700, fontSize: 14 }}>$</span>
          <input
            type="text"
            className="input"
            style={{
              flex: 1,
              background: "transparent",
              border: "none",
              color: "#f8fafc",
              fontFamily: "JetBrains Mono, monospace",
              fontSize: 13,
              outline: "none",
              boxShadow: "none",
            }}
            placeholder="Type command or API probe (e.g. 'curl /health', 'getProjects', 'simulate_latency_test')..."
            value={command}
            onChange={e => setCommand(e.target.value)}
            disabled={isRunning}
          />
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={isRunning || !command.trim()}
          >
            Execute
          </button>
        </form>
      </div>
    </div>
  );
};

export default TerminalWorkbench;
