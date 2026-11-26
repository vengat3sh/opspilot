import React, { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import {
  Activity,
  ArrowUpRight,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Cpu,
  FolderGit2,
  Layers,
  LayoutDashboard,
  LogOut,
  PanelLeft,
  PanelLeftClose,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Square,
  Terminal,
  Ticket,
} from "lucide-react";
import type {
  ConversationItem,
  ProjectItem,
  StreamMeta,
  AuthUser,
} from "../api";
import QuickstartGuide from "./QuickstartGuide";

export interface Turn {
  id?: string;
  role: "user" | "assistant";
  content: string;
  meta?: StreamMeta;
  error?: boolean;
  streaming?: boolean;
  interrupted?: boolean;
  createdAt?: string;
  status?: string;
}

interface OpsPilotStudioProps {
  user: AuthUser;
  turns: Turn[];
  input: string;
  setInput: (v: string) => void;
  isPending: boolean;
  onSend: (text: string) => void;
  onCancel?: () => void;
  conversations: ConversationItem[];
  activeConversationId: string | null;
  onNewConversation: () => void;
  onOpenConversation: (conv: ConversationItem) => void;
  projects: ProjectItem[];
  selectedProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  provider: "ollama" | "cloud";
  onSwitchProvider: (p: "ollama" | "cloud") => void;
  selectedAgent: string;
  onSelectAgent: (agent: string) => void;
  onRegenerate?: () => void;
  onSignOut: () => void;
  onOpenTab: (tab: string) => void;
}

export const OpsPilotStudio: React.FC<OpsPilotStudioProps> = ({
  user,
  turns,
  input,
  setInput,
  isPending,
  onSend,
  onCancel,
  conversations,
  activeConversationId,
  onNewConversation,
  onOpenConversation,
  projects,
  selectedProjectId,
  onSelectProject,
  provider,
  onSwitchProvider,
  selectedAgent,
  onSelectAgent,
  onRegenerate,
  onSignOut,
  onOpenTab,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(() => (typeof window === "undefined" ? true : window.innerWidth > 768));
  const [projectsExpanded, setProjectsExpanded] = useState(true);
  const [convsExpanded, setConvsExpanded] = useState(true);
  const [conversationFilter, setConversationFilter] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [input]);

  const closeSidebarOnMobile = () => {
    if (typeof window !== "undefined" && window.innerWidth <= 768) setSidebarOpen(false);
  };

  const activeConv = conversations.find(c => c.id === activeConversationId);
  const activeProj = projects.find(p => p.id === selectedProjectId);
  const visibleConversations = useMemo(() => {
    const needle = conversationFilter.trim().toLowerCase();
    if (!needle) return conversations;
    return conversations.filter(c => (c.title || "").toLowerCase().includes(needle));
  }, [conversations, conversationFilter]);

  const railItems = useMemo(
    () => [
      { id: "studio", label: "Studio", Icon: Sparkles },
      { id: "overview", label: "Overview", Icon: LayoutDashboard },
      { id: "projects", label: "Projects", Icon: FolderGit2 },
      { id: "workspace", label: "Agent Workspace", Icon: Cpu },
      { id: "engineer", label: "AI Engineer", Icon: Bot },
      { id: "code", label: "Code Studio", Icon: Code2 },
      { id: "terminal", label: "Terminal", Icon: Terminal },
      { id: "monitoring", label: "Monitoring", Icon: Activity },
      { id: "approvals", label: "Approvals", Icon: ShieldCheck },
      { id: "tickets", label: "Tickets", Icon: Ticket },
      { id: "settings", label: "Settings", Icon: SettingsIcon },
    ],
    [],
  );

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {}
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isPending && input.trim()) {
        onSend(input);
      }
    }
  };

  return (
    <div className="ag-shell">
      {/* Top Application Window Bar */}
      <header className="ag-titlebar">
        <div className="ag-titlebar-left">
          <button
            type="button"
            className="ag-btn-icon"
            onClick={() => setSidebarOpen(s => !s)}
            title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          >
            {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeft className="w-4 h-4" />}
          </button>
          <div className="ag-menu-items desktop-only">
            <span className="ag-menu-item active" onClick={() => onOpenTab("studio")}>OpsPilot</span>
            <span className="ag-menu-item" onClick={() => onOpenTab("overview")}>Overview</span>
            <span className="ag-menu-item" onClick={() => onOpenTab("projects")}>Projects</span>
            <span className="ag-menu-item" onClick={() => onOpenTab("code")}>Code Studio</span>
            <span className="ag-menu-item" onClick={() => onOpenTab("terminal")}>Terminal</span>
            <span className="ag-menu-item" onClick={() => onOpenTab("monitoring")}>Monitoring</span>
          </div>
        </div>

        <div className="ag-titlebar-center desktop-only">
          <span className="ag-breadcrumbs">
            {activeProj ? activeProj.name : "Default workspace"}
            <span className="ag-bread-slash">/</span>
            <span className="ag-bread-active">{activeConv ? activeConv.title : "New conversation"}</span>
          </span>
        </div>

        <div className="ag-titlebar-right">
          <div
            className="ag-engine-badge"
            onClick={() => onSwitchProvider(provider === "cloud" ? "ollama" : "cloud")}
            title="Switch model provider"
            role="button"
            tabIndex={0}
            onKeyDown={e => { if (e.key === "Enter" || e.key === " ") onSwitchProvider(provider === "cloud" ? "ollama" : "cloud"); }}
          >
            <span className={`ag-dot ${provider === "ollama" ? "green" : "blue"}`} />
            <span>{provider === "ollama" ? "Ollama (local)" : "Cloud model"}</span>
          </div>
          <button
            type="button"
            className="ag-btn-ghost text-xs"
            onClick={() => onOpenTab("code")}
            title="Open the full code workspace"
          >
            <span className="ag-btn-ghost-label">Open IDE</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div className="ag-body">
        {/* Icon Rail */}
        <nav className="ag-rail" aria-label="Workspace navigation">
          {railItems.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`ag-rail-btn ${id === "studio" ? "active" : ""}`}
              onClick={() => onOpenTab(id)}
              title={label}
              aria-label={label}
              aria-current={id === "studio" ? "page" : undefined}
            >
              <Icon className="w-4 h-4" />
            </button>
          ))}
        </nav>

        {sidebarOpen && <div className="ag-sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}

        {/* Left IDE Sidebar */}
        <aside className={`ag-sidebar ${sidebarOpen ? "open" : "collapsed"}`}>
          <div className="ag-sidebar-top">
            <button type="button" className="ag-new-chat-btn" onClick={() => { onNewConversation(); closeSidebarOnMobile(); }}>
              <Plus className="w-4 h-4" />
              <span>New Conversation</span>
            </button>

            <div className="ag-sidebar-search">
              <Search className="w-3.5 h-3.5" />
              <input
                type="text"
                value={conversationFilter}
                onChange={e => setConversationFilter(e.target.value)}
                placeholder="Filter conversations"
                aria-label="Filter conversations"
              />
            </div>

            <div className="ag-sidebar-nav">
              <button type="button" className="ag-nav-pill" onClick={() => { onOpenTab("workspace"); closeSidebarOnMobile(); }}>
                <Cpu className="w-3.5 h-3.5 text-indigo-400" />
                <span>Automations &amp; Swarm</span>
              </button>
              <button type="button" className="ag-nav-pill" onClick={() => { onOpenTab("knowledge"); closeSidebarOnMobile(); }}>
                <Layers className="w-3.5 h-3.5 text-purple-400" />
                <span>Customizations &amp; RAG</span>
              </button>
            </div>
          </div>

          <div className="ag-sidebar-scroll">
            {/* Projects Section */}
            <div className="ag-section">
              <div
                className="ag-section-header"
                onClick={() => setProjectsExpanded(e => !e)}
              >
                <div className="flex items-center gap-1.5">
                  {projectsExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  <span>Projects</span>
                </div>
                <button
                  type="button"
                  className="ag-mini-btn"
                  onClick={e => {
                    e.stopPropagation();
                    onOpenTab("connect");
                  }}
                  title="Connect project"
                  aria-label="Connect project"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              {projectsExpanded && (
                <div className="ag-item-list">
                  <div
                    className={`ag-project-item ${selectedProjectId === null ? "active" : ""}`}
                    onClick={() => { onSelectProject(null); closeSidebarOnMobile(); }}
                  >
                    <FolderGit2 className="w-3.5 h-3.5 text-blue-400" />
                    <span className="truncate">Default workspace</span>
                  </div>
                  {projects.map(p => (
                    <div
                      key={p.id}
                      className={`ag-project-item ${selectedProjectId === p.id ? "active" : ""}`}
                      onClick={() => { onSelectProject(p.id); closeSidebarOnMobile(); }}
                    >
                      <FolderGit2 className="w-3.5 h-3.5 text-slate-400" />
                      <span className="truncate">{p.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Conversations Section */}
            <div className="ag-section">
              <div
                className="ag-section-header"
                onClick={() => setConvsExpanded(e => !e)}
              >
                <div className="flex items-center gap-1.5">
                  {convsExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  <span>Conversations</span>
                </div>
                <button
                  type="button"
                  className="ag-mini-btn"
                  onClick={e => {
                    e.stopPropagation();
                    onNewConversation();
                  }}
                  title="New conversation"
                  aria-label="New conversation"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              {convsExpanded && (
                <div className="ag-item-list">
                  {visibleConversations.length === 0 ? (
                    <div className="ag-empty-note">
                      {conversationFilter.trim() ? "No matching conversations" : "No conversations yet"}
                    </div>
                  ) : (
                    visibleConversations.map(c => (
                      <div
                        key={c.id}
                        className={`ag-conv-item ${activeConversationId === c.id ? "active" : ""}`}
                        onClick={() => { onOpenConversation(c); closeSidebarOnMobile(); }}
                      >
                        <span className="truncate flex-1">{c.title || "Untitled Conversation"}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Sidebar Footer */}
          <div className="ag-sidebar-footer">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="ag-user-avatar">
                {(user.full_name || "U").charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="ag-user-name truncate">{user.full_name || "Developer"}</div>
                <div className="ag-user-role truncate">{user.email}</div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="ag-btn-icon"
                onClick={() => onOpenTab("settings")}
                title="Settings"
                aria-label="Settings"
              >
                <SettingsIcon className="w-4 h-4 text-slate-400" />
              </button>
              <button
                type="button"
                className="ag-btn-icon"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4 text-slate-400" />
              </button>
            </div>
          </div>
        </aside>

        {/* Central Workspace Pane */}
        <main className="ag-main-viewport">
          <div className="ag-chat-scroll">
            {turns.length === 0 ? (
              <div className="ag-zero-state">
                <div className="ag-zero-logo">⚡</div>
                <h1 className="ag-zero-title">OpsPilot AI Engineer</h1>
                <p className="ag-zero-desc">
                  Autonomous enterprise engineering, context window reasoning, code modifications, and incident triage.
                </p>

                <div className="ag-prompt-chips">
                  {[
                    "Add JWT authentication to this FastAPI backend",
                    "Optimize PostgreSQL pgvector query performance",
                    "Create multi-stage production Dockerfile",
                    "Review active human-in-the-loop security queue",
                  ].map(prompt => (
                    <button
                      key={prompt}
                      type="button"
                      className="ag-chip"
                      onClick={() => onSend(prompt)}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                      <span>{prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="ag-messages-wrap">
                {turns.map((turn, index) => {
                  const isUser = turn.role === "user";
                  return (
                    <div key={turn.id || index} className={`ag-turn ${isUser ? "user" : "assistant"}`}>
                      {/* Avatar */}
                      <div className="ag-turn-avatar">
                        {isUser ? (
                          <div className="ag-avatar-user">{(user.full_name || "U").charAt(0).toUpperCase()}</div>
                        ) : (
                          <div className="ag-avatar-bot">
                            <Bot className="w-4 h-4 text-indigo-300" />
                          </div>
                        )}
                      </div>

                      {/* Content Box */}
                      <div className="ag-turn-content">
                        {isUser ? (
                          <div className="ag-user-bubble">{turn.content}</div>
                        ) : (
                          <div className="ag-assistant-bubble">
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              components={{
                                code({ className, children, ...props }: any) {
                                  const match = /language-(\w+)/.exec(className || "");
                                  const codeStr = String(children).replace(/\n$/, "");
                                  if (match) {
                                    return (
                                      <div className="ag-code-card">
                                        <div className="ag-code-card-header">
                                          <span>{match[1]}</span>
                                          <button
                                            type="button"
                                            className="ag-code-copy"
                                            onClick={() => handleCopy(`${index}-${codeStr.slice(0, 10)}`, codeStr)}
                                          >
                                            {copiedId === `${index}-${codeStr.slice(0, 10)}` ? (
                                              <>
                                                <Check className="w-3 h-3 text-emerald-400" />
                                                <span>Copied</span>
                                              </>
                                            ) : (
                                              <>
                                                <Copy className="w-3 h-3" />
                                                <span>Copy</span>
                                              </>
                                            )}
                                          </button>
                                        </div>
                                        <SyntaxHighlighter
                                          style={oneDark}
                                          language={match[1]}
                                          PreTag="div"
                                          customStyle={{ margin: 0, padding: 12, fontSize: "0.82rem", background: "#090d16" }}
                                          {...props}
                                        >
                                          {codeStr}
                                        </SyntaxHighlighter>
                                      </div>
                                    );
                                  }
                                  return <code className="ag-inline-code" {...props}>{children}</code>;
                                },
                              }}
                            >
                              {turn.content}
                            </ReactMarkdown>

                            {turn.streaming && (
                              <div className="flex items-center gap-1.5 mt-2 text-indigo-400 text-xs">
                                <span className="typing-cursor" />
                                <span>Generating thoughts &amp; code...</span>
                              </div>
                            )}

                            {/* Assistant Metadata Footer */}
                            <div className="ag-turn-actions">
                              <button
                                type="button"
                                className="ag-action-btn"
                                onClick={() => handleCopy(`turn-${index}`, turn.content)}
                              >
                                {copiedId === `turn-${index}` ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>Copy</span>
                              </button>
                              {index === turns.length - 1 && !isPending && onRegenerate && (
                                <button
                                  type="button"
                                  className="ag-action-btn"
                                  onClick={onRegenerate}
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Retry</span>
                                </button>
                              )}
                              {turn.meta?.latency_ms ? (
                                <span className="ag-meta-pill">⚡ {turn.meta.latency_ms} ms</span>
                              ) : null}
                              {turn.meta?.model ? (
                                <span className="ag-meta-pill">{turn.meta.model}</span>
                              ) : null}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={chatBottomRef} />
              </div>
            )}
          </div>

          {/* Floating Input Dock */}
          <div className="ag-input-dock">
            <div className="ag-input-card">
              <textarea
                ref={textareaRef}
                className="ag-textarea"
                rows={1}
                placeholder="Ask OpsPilot to build, debug, or operate…"
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isPending}
              />

              <div className="ag-input-toolbar">
                <div className="flex items-center gap-2">
                  <select
                    className="ag-select-engine"
                    value={provider}
                    onChange={e => onSwitchProvider(e.target.value as "ollama" | "cloud")}
                    aria-label="Model provider"
                  >
                    <option value="cloud">Cloud model</option>
                    <option value="ollama">Ollama Qwen3 (local)</option>
                  </select>

                  <select
                    className="ag-select-agent"
                    value={selectedAgent}
                    onChange={e => onSelectAgent(e.target.value)}
                    aria-label="Agent"
                  >
                    <option value="auto">Default Orchestrator</option>
                    <option value="knowledge">Knowledge Agent</option>
                    <option value="research">Research Agent</option>
                    <option value="operations">Operations Agent</option>
                    <option value="analytics">Analytics Agent</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  {isPending ? (
                    <button
                      type="button"
                      className="ag-stop-btn"
                      onClick={onCancel}
                      title="Stop generating"
                    >
                      <Square className="w-3.5 h-3.5" />
                      <span>Stop</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ag-send-btn"
                      onClick={() => onSend(input)}
                      disabled={!input.trim()}
                      title="Send message"
                      aria-label="Send message"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Floating Newbie Quickstart Tour Pill */}
      <QuickstartGuide onNavigate={onOpenTab} userName={user.full_name} />
    </div>
  );
};

export default OpsPilotStudio;
