import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ToastComponent, useAppToast } from "./components/Toast";

import {
  authLogout,
  authMe,
  cancelAssistantGeneration,
  deleteConversation,
  editUserMessage,
  errorMessage,
  getApprovals,
  getIncidents,
  getLLMModels,
  getLLMStatus,
  getMessages,
  getProjects,
  getToolOperations,
  listConversations,
  streamChat,
  updateConversation,
  type AuthUser,
  type ChatMessage,
  type ConversationItem,
  type FreeModelInfo,
  type MessageItem,
  type Provider,
  type StreamMeta,
  type TicketItem,
  type ToolOperation,
} from "./api";

import AIEngineerView from "./components/AIEngineerView";
import AgentsView from "./components/AgentsView";
import ApprovalsView from "./components/ApprovalsView";
import DashboardView from "./components/DashboardView";
import DeveloperCommandCenter, { CommandPalette } from "./components/DeveloperCommandCenter";
import DocumentsView from "./components/DocumentsView";
import TicketsView from "./components/TicketsView";
import CodeStudio from "./components/CodeStudio";
import TerminalWorkbench from "./components/TerminalWorkbench";
import AgentWorkbench from "./components/AgentWorkbench";
import OpsPilotStudio from "./components/OpsPilotStudio";
import ModelsView from "./components/ModelsView";
import AuthGate from "./components/AuthGate";

type NavTab =
  | "studio" | "overview" | "workspace" | "projects" | "connect" | "engineer" | "code" | "terminal" | "git" | "prs"
  | "cloud" | "infra" | "build" | "history" | "monitoring" | "incidents"
  | "approvals" | "knowledge" | "analytics" | "settings" | "agents" | "tickets" | "models"
  | "build-section" | "connect-section" | "code-section" | "terminal-section" | "engineer-section"
  | "workspace-section" | "git-section" | "prs-section";

interface Turn {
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
function getInitialTheme(): "light" | "dark" {
  try {
    const saved = localStorage.getItem("opspilot_theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {}
  return "dark";
}

function getInitialModel(): string | null {
  try {
    const saved = localStorage.getItem("opspilot_model");
    return saved && saved.endsWith(":free") ? saved : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [theme, setTheme] = useState<"light" | "dark">(getInitialTheme);
  const toastApi = useAppToast();
  const { toast } = toastApi;

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try { localStorage.setItem("opspilot_theme", theme); } catch {}
  }, [theme]);

  useEffect(() => {
    let mounted = true;
    authMe().then(res => { if (mounted) setCurrentUser(res.user); }).catch(() => {}).finally(() => { if (mounted) setAuthLoading(false); });
    return () => { mounted = false; };
  }, []);

  if (authLoading) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "var(--bg)", color: "var(--text-muted)" }}>
        <div style={{ textAlign: "center" }}>
          <div className="brand-mark" style={{ margin: "0 auto 12px" }}>⚡</div>
          <div style={{ fontWeight: 600 }}>Loading secure session…</div>
        </div>
      </div>
    );
  }

  return (
    <>
      {!currentUser ? (
        <AuthGate
          onAuthenticated={user => {
            setCurrentUser(user);
            toast({
              title: "Welcome to OpsPilot",
              description: `Signed in as ${user.email}`,
              variant: "success",
            });
          }}
        />
      ) : (
        <AuthenticatedApp
          user={currentUser}
          theme={theme}
          setTheme={setTheme}
          onSignOut={async () => {
            try { await authLogout(); } catch {}
            setCurrentUser(null);
            toast({ title: "Signed out", description: "You have been signed out securely.", variant: "info" });
          }}
        />
      )}
      <ToastComponent api={toastApi} />
    </>
  );
}

function AuthenticatedApp({ user, theme, setTheme, onSignOut }: { user: AuthUser; theme: "light" | "dark"; setTheme: (t: "light" | "dark") => void; onSignOut: () => Promise<void> }) {
  const queryClient = useQueryClient();
  const VALID_TABS = useMemo(() => new Set<string>([
    "studio","overview","workspace","projects","connect","engineer","code","terminal","git","prs",
    "cloud","infra","build","history","monitoring","incidents","approvals","knowledge","analytics","settings","agents","tickets","models"
  ]), []);
  const tabFromHash = (): NavTab => {
    if (typeof window === "undefined") return "studio";
    const h = window.location.hash.replace(/^#\/?/, "");
    return VALID_TABS.has(h) ? (h as NavTab) : "studio";
  };
  const [activeTab, setActiveTabState] = useState<NavTab>(() => tabFromHash());
  const [, setTabHistory] = useState<NavTab[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<string>("auto");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [provider, setProvider] = useState<Provider>("cloud");
  const [selectedModel, setSelectedModelState] = useState<string | null>(getInitialModel);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [search] = useState("");
  const isPendingRef = useRef(false);
  const [isPendingUI, setIsPendingUI] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [lastAssistantId, setLastAssistantId] = useState<string | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [conversationSearch, setConversationSearch] = useState("");
  const [conversationPage, setConversationPage] = useState(1);
  const [showArchived, setShowArchived] = useState(false);
  const [olderCursor, setOlderCursor] = useState<number | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [toolOps, setToolOps] = useState<ToolOperation[]>([]);
  const [contextNotice, setContextNotice] = useState<string | null>(null);

  const status = useQuery({ queryKey: ["llm-status"], queryFn: getLLMStatus, refetchInterval: 15_000 });
  const modelsQuery = useQuery({
    queryKey: ["llm-models"],
    queryFn: getLLMModels,
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
    retry: 1,
  });
  const freeModels: FreeModelInfo[] = modelsQuery.data?.models ?? [];
  const defaultModel = modelsQuery.data?.default_model ?? status.data?.cloud_model ?? null;
  const activeModel = selectedModel ?? defaultModel;

  const selectModel = (id: string) => {
    setSelectedModelState(id);
    try { localStorage.setItem("opspilot_model", id); } catch {}
  };
  const refreshModels = () => { void modelsQuery.refetch(); };
  const approvalsQuery = useQuery({ queryKey: ["approvals"], queryFn: getApprovals, refetchInterval: 15_000 });
  const incidentsQuery = useQuery({ queryKey: ["incidents"], queryFn: () => getIncidents(), refetchInterval: 20_000 });
  const projectsQuery = useQuery({ queryKey: ["projects"], queryFn: getProjects, refetchInterval: 30_000 });
  const conversationsQuery = useQuery({
    queryKey: ["conversations", conversationSearch, conversationPage, showArchived],
    queryFn: () => listConversations({ q: conversationSearch || undefined, archived: showArchived, page: conversationPage, limit: 30 }),
    refetchInterval: 20_000,
  });
  const toolOpsQuery = useQuery({
    queryKey: ["tool-ops", activeConversationId, selectedProjectId],
    queryFn: () => getToolOperations({ conversationId: activeConversationId || undefined, projectId: selectedProjectId || undefined }),
    enabled: Boolean(activeConversationId || selectedProjectId),
    refetchInterval: 10_000,
  });

  useEffect(() => { if (status.data) { if (!status.data.ollama_reachable) setProvider("cloud"); else if (status.data.provider) setProvider(status.data.provider as Provider); } }, [status.data]);
  useEffect(() => { if (toolOpsQuery.data) setToolOps(toolOpsQuery.data); }, [toolOpsQuery.data]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setCmdkOpen(v => !v); }
      if (e.key === "Escape") { setCmdkOpen(false); }
    };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncFromHash = () => {
      if ((window as any).__agDrawerPop) return;
      if (window.history.state?.agSidebar) return;
      const next = tabFromHash();
      setActiveTabState(prev => (prev === next ? prev : next));
    };
    const onPopState = () => {
      // Defer so child drawer handler can mark drawer-close pops.
      setTimeout(syncFromHash, 0);
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("hashchange", syncFromHash);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("hashchange", syncFromHash);
    };
  }, [VALID_TABS]);

  function setActiveTab(next: NavTab) {
    setActiveTabState(prev => {
      if (prev !== next) setTabHistory(h => [...h, prev].slice(-12));
      return next;
    });
    if (typeof window !== "undefined") {
      const nextHash = `#${next}`;
      if (window.location.hash !== nextHash) window.history.pushState(null, "", nextHash);
    }
  }
  function setPending(v: boolean) { isPendingRef.current = v; setIsPendingUI(v); }
  function refreshConversations() { void queryClient.invalidateQueries({ queryKey: ["conversations"] }); }
  function refreshTools() { void queryClient.invalidateQueries({ queryKey: ["tool-ops"] }); }
  function startNewChat(options?: { keepTab?: boolean }) {
    abortRef.current?.abort();
    setActiveConversationId(null);
    setTurns([]);
    setInput("");
    setEditingIndex(null);
    setLastAssistantId(null);
    setOlderCursor(null);
    setHasOlder(false);
    setContextNotice(null);
    setPending(false);
    if (!options?.keepTab) setActiveTab("engineer");
  }

  function messageToTurn(m: MessageItem): Turn | null {
    if (m.role !== "user" && m.role !== "assistant") return null;
    const meta: StreamMeta | undefined = m.role === "assistant" ? {
      provider: m.provider || "",
      model: m.model || "",
      latency_ms: m.latency_ms || 0,
      prompt_tokens: m.token_usage?.prompt_tokens ?? null,
      completion_tokens: m.token_usage?.completion_tokens ?? null,
      conversation_id: m.conversation_id,
      assistant_message_id: m.id,
      status: m.status,
    } : undefined;
    return {
      id: m.id,
      role: m.role,
      content: m.content || (m.status === "failed" ? (m.error_message || "Generation failed") : ""),
      meta,
      error: m.status === "failed",
      interrupted: m.status === "interrupted",
      streaming: m.status === "streaming",
      createdAt: m.created_at,
      status: m.status,
    };
  }

  async function openConversation(conv: ConversationItem, options?: { keepTab?: boolean }) {
    abortRef.current?.abort();
    setActiveConversationId(conv.id);
    setSelectedProjectId(conv.project_id || null);
    setInput("");
    setEditingIndex(null);
    setLastAssistantId(null);
    setContextNotice(null);
    setPending(false);
    if (!options?.keepTab) setActiveTab("engineer");
    setLoadingMessages(true);
    try {
      const page = await getMessages(conv.id, { limit: 50 });
      setTurns(page.items.map(messageToTurn).filter((t): t is Turn => Boolean(t)));
      setOlderCursor(page.next_before_sequence ?? null);
      setHasOlder(page.has_more);
      const lastAssistant = [...page.items].reverse().find(m => m.role === "assistant");
      setLastAssistantId(lastAssistant?.id ?? null);
    } catch (e) {
      setTurns([{ role: "assistant", content: errorMessage(e), error: true }]);
    } finally {
      setLoadingMessages(false);
    }
  }

  async function loadOlderMessages() {
    if (!activeConversationId || !olderCursor || loadingMessages) return;
    setLoadingMessages(true);
    try {
      const page = await getMessages(activeConversationId, { limit: 50, beforeSequence: olderCursor });
      const older = page.items.map(messageToTurn).filter((t): t is Turn => Boolean(t));
      setTurns(prev => [...older, ...prev]);
      setOlderCursor(page.next_before_sequence ?? null);
      setHasOlder(page.has_more);
    } catch (e) {
      setTurns(prev => [{ role: "assistant", content: errorMessage(e), error: true }, ...prev]);
    } finally {
      setLoadingMessages(false);
    }
  }

  async function handleSelectProject(id: string | null) {
    setSelectedProjectId(id);
    if (!activeConversationId) return;
    try {
      await updateConversation(activeConversationId, { project_id: id });
      refreshConversations();
      setContextNotice(id ? "Project linked to this conversation." : "Project context cleared for this conversation.");
    } catch (e) {
      setContextNotice(errorMessage(e));
    }
  }

  async function renameConversation(id: string, title: string) {    try { await updateConversation(id, { title }); refreshConversations(); } catch (e) { setContextNotice(errorMessage(e)); }
  }
  async function archiveConversation(id: string, archived: boolean) {
    try { await updateConversation(id, { archived }); if (archived && id === activeConversationId) startNewChat(); refreshConversations(); } catch (e) { setContextNotice(errorMessage(e)); }
  }
  async function removeConversation(id: string) {
    if (!window.confirm("Delete this conversation? This removes it from your history.")) return;
    try { await deleteConversation(id); if (id === activeConversationId) startNewChat(); refreshConversations(); } catch (e) { setContextNotice(errorMessage(e)); }
  }

  async function sendMessage(text: string, options?: { regenerate?: boolean; editIndex?: number | null }) {
    if (isPendingRef.current) return;
    if (!options?.regenerate && !text.trim()) return;
    abortRef.current?.abort();
    const editIndex = options?.editIndex ?? editingIndex;
    let baseTurns = turns;
    let shouldRegenerate = Boolean(options?.regenerate);
    if (editIndex != null) {
      baseTurns = turns.slice(0, editIndex);
      const edited = turns[editIndex];
      if (activeConversationId && edited?.id) {
        try {
          await editUserMessage(activeConversationId, edited.id, text.trim());
          shouldRegenerate = true;
          refreshConversations();
        } catch (e) {
          setContextNotice(errorMessage(e));
          return;
        }
      }
    }
    if (options?.regenerate) {
      const lastAssistant = [...baseTurns].reverse().findIndex(t => t.role === "assistant");
      if (lastAssistant >= 0) baseTurns = baseTurns.slice(0, baseTurns.length - 1 - lastAssistant);
    }
    const content = text.trim();
    const userTurn: Turn = { role: "user", content: content || (baseTurns.filter(t => t.role === "user").slice(-1)[0]?.content ?? ""), createdAt: new Date().toISOString() };
    const historyTurns = shouldRegenerate && editIndex == null ? baseTurns : [...baseTurns, userTurn];
    const messages: ChatMessage[] = historyTurns
      .filter(t => (t.role === "user" || t.role === "assistant") && t.content && !t.error)
      .map(t => ({ role: t.role, content: t.content }));
    if (!messages.length) return;
    const newTurns: Turn[] = [...historyTurns, { role: "assistant", content: "", streaming: true, createdAt: new Date().toISOString() }];
    setTurns(newTurns);
    setInput("");
    setEditingIndex(null);
    setPending(true);
    const idempotencyKey = (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`);
    let conversationId = activeConversationId;
    const updateLast = (patch: Partial<Turn>) => setTurns(prev => {
      const c = [...prev];
      const idx = c.length - 1;
      if (idx >= 0 && c[idx]?.role === "assistant") c[idx] = { ...c[idx], ...patch };
      return c;
    });
    abortRef.current = streamChat({
      messages,
      provider,
      model: activeModel,
      agent: selectedAgent,
      conversationId,
      projectId: selectedProjectId,
      idempotencyKey,
      regenerate: Boolean(options?.regenerate),
    }, {
      onStarted: meta => {
        if (meta.conversation_id) { conversationId = meta.conversation_id; setActiveConversationId(meta.conversation_id); refreshConversations(); }
        if (meta.assistant_message_id) setLastAssistantId(meta.assistant_message_id);
        setContextNotice(meta.provider ? `Streaming via ${meta.provider}` : null);
      },
      onContext: meta => {
        if (meta.project_id) setContextNotice(meta.repository_inspected ? "Project context retrieved from the repository index." : "Project selected, but no indexed files were inspected.");
      },
      onToken: token => setTurns(prev => {
        const c = [...prev];
        const idx = c.length - 1;
        if (idx >= 0 && c[idx]?.role === "assistant" && c[idx]?.streaming) c[idx] = { ...c[idx], content: (c[idx].content || "") + token };
        return c;
      }),
      onDone: meta => {
        updateLast({ streaming: false, meta, status: meta.status || "completed" });
        setPending(false);
        if (meta.assistant_message_id) setLastAssistantId(meta.assistant_message_id);
        refreshConversations();
        refreshTools();
      },
      onInterrupted: (partial, meta) => {
        updateLast({ streaming: false, interrupted: true, content: partial, meta, status: "interrupted" });
        setPending(false);
        refreshConversations();
      },
      onError: (msg, partial) => {
        updateLast({ streaming: false, error: true, content: partial ? `${partial}\n\n⚠️ ${msg}` : msg, status: "failed" });
        setPending(false);
        refreshConversations();
      },
    });
  }

  function handleRegenerate() {
    if (isPendingRef.current || !turns.some(t => t.role === "assistant")) return;
    if (!activeConversationId) {
      const userIndex = [...turns].map(t => t.role).lastIndexOf("user");
      const lastUser = userIndex >= 0 ? turns[userIndex] : null;
      if (lastUser) sendMessage(lastUser.content, { editIndex: userIndex });
      return;
    }
    sendMessage("", { regenerate: true });
  }
  function handleEditTurn(index: number) {
    const turn = turns[index];
    if (!turn || turn.role !== "user") return;
    setEditingIndex(index);
    setInput(turn.content);
  }
  function handleCancel() {
    abortRef.current?.abort();
    if (lastAssistantId) void cancelAssistantGeneration(lastAssistantId).catch(() => {});
    setTurns(prev => {
      const c = [...prev];
      const l = c[c.length - 1];
      if (l?.streaming) c[c.length - 1] = { ...l, streaming: false, interrupted: true, status: "interrupted", content: l.content || "Generation cancelled." };
      return c;
    });
    setPending(false);
    refreshConversations();
  }
  function handleSelectAgent(agentId: string) { const raw = agentId.replace("agent-", ""); setSelectedAgent(raw); setActiveTab("engineer"); sendMessage(`Operate as the ${raw.toUpperCase()} Agent and assist with the current project engineering workflow.`); }
  function handleInvestigateTicket(ticket: TicketItem) { setActiveTab("engineer"); sendMessage(`Investigate ticket ${ticket.id}: "${ticket.title}". Category: ${ticket.category}. Priority: ${ticket.priority}. Symptoms: ${ticket.description}. Provide root-cause analysis and remediation plan.`); }

  const pendingApprovals = approvalsQuery.data?.filter(a => a.status === "pending").length || 0;
  const openIncidents = incidentsQuery.data?.filter(i => i.status !== "resolved").length || 0;
  const notifCount = pendingApprovals + openIncidents;
  const notifications = useMemo(() => {
    const items: Array<{ text: string; tone: "warning" | "error" | "info" }> = [];
    (approvalsQuery.data || []).filter(a => a.status === "pending").slice(0, 4).forEach(a => items.push({ text: `Approval pending: ${a.title}`, tone: "warning" }));
    (incidentsQuery.data || []).filter(i => i.status !== "resolved").slice(0, 4).forEach(i => items.push({ text: `Incident: ${i.title}`, tone: "error" }));
    if (!items.length) items.push({ text: "You're all caught up.", tone: "info" });
    return items;
  }, [approvalsQuery.data, incidentsQuery.data]);

  const dccTabs = new Set<NavTab>(["overview", "projects", "connect", "git", "prs", "cloud", "infra", "build", "history", "monitoring", "incidents", "settings"]);

  const viewContent = (
    <>
      {dccTabs.has(activeTab) && (
        <DeveloperCommandCenter
          tab={activeTab as any}
          searchQuery={search}
          onConnectRepo={() => setActiveTab("connect")}
          onOpenEngineer={() => setActiveTab("engineer")}
          onSelectProject={(p) => { setSelectedProjectId(p.id); setActiveTab("projects"); }}
          userName={user.full_name || "User"}
          userEmail={user.email}
          userRoles={user.roles}
          provider={provider}
          onSwitchProvider={(p) => setProvider(p)}
        />
      )}
      {activeTab === "engineer" && (
        <AIEngineerView
          turns={turns}
          input={input}
          setInput={setInput}
          isPending={isPendingUI}
          onSend={sendMessage}
          onQuickPrompt={text => void sendMessage(text)}
          onCancel={handleCancel}
          conversations={conversationsQuery.data?.items ?? []}
          conversationsLoading={conversationsQuery.isLoading}
          conversationsTotal={conversationsQuery.data?.total ?? 0}
          activeConversationId={activeConversationId}
          onNewConversation={startNewChat}
          onOpenConversation={conv => void openConversation(conv)}
          onRenameConversation={renameConversation}
          onDeleteConversation={removeConversation}
          onArchiveConversation={archiveConversation}
          conversationSearch={conversationSearch}
          setConversationSearch={(v) => { setConversationSearch(v); setConversationPage(1); }}
          conversationPage={conversationPage}
          setConversationPage={setConversationPage}
          conversationsHasMore={conversationsQuery.data?.has_more ?? false}
          showArchived={showArchived}
          setShowArchived={(v) => { setShowArchived(v); setConversationPage(1); }}
          projects={projectsQuery.data ?? []}
          selectedProjectId={selectedProjectId}
          onSelectProject={id => void handleSelectProject(id)}
          toolOps={toolOps}
          onRegenerate={handleRegenerate}
          onEditTurn={handleEditTurn}
          onLoadOlder={() => void loadOlderMessages()}
          hasOlder={hasOlder}
          loadingMessages={loadingMessages}
          contextNotice={contextNotice}
          editingIndex={editingIndex}
          onCancelEdit={() => { setEditingIndex(null); setInput(""); }}
          userName={user.full_name || "User"}
          provider={provider}
          onSwitchProvider={(p) => setProvider(p)}
          selectedAgent={selectedAgent}
          onSelectAgent={setSelectedAgent}
          models={freeModels}
          selectedModel={activeModel}
          defaultModel={defaultModel ?? undefined}
          modelsLoading={modelsQuery.isLoading}
          onSelectModel={selectModel}
          onRefreshModels={refreshModels}
        />
      )}
      {activeTab === "code" && (
        <CodeStudio
          userName={user.full_name || "User"}
          onAskAI={(snippet, task) => {
            setActiveTab("engineer");
            void sendMessage(`\`\`\`\n${snippet}\n\`\`\`\n\nTask: ${task}`);
          }}
        />
      )}
      {activeTab === "workspace" && (
        <AgentWorkbench
          userName={user.full_name || "User"}
          provider={provider}
          llmStatus={status.data}
          onSendToAgent={(prompt) => {
            setActiveTab("engineer");
            void sendMessage(prompt);
          }}
        />
      )}
      {activeTab === "terminal" && (
        <TerminalWorkbench
          userName={user.full_name || "User"}
          provider={provider}
          llmStatus={status.data}
          onSendChatTask={(task) => {
            setActiveTab("engineer");
            void sendMessage(`Run operational command task: ${task}`);
          }}
        />
      )}
      {activeTab === "approvals" && <ApprovalsView userName={user.full_name || "User"} />}
      {activeTab === "knowledge" && (
        <DocumentsView
          userName={user.full_name || "User"}
          onOpenEngineerWithDoc={(doc) => {
            setActiveTab("engineer");
            void sendMessage(`Explain the document "${doc.filename}" and summarize its core operational directives.`);
          }}
        />
      )}
      {activeTab === "analytics" && (
        <DashboardView
          userName={user.full_name || "User"}
          userEmail={user.email}
          userRoles={user.roles}
          llmStatus={status.data}
          provider={provider}
          onSwitchProvider={(p) => setProvider(p)}
          onOpenEngineer={() => setActiveTab("engineer")}
        />
      )}
      {activeTab === "agents" && (
        <AgentsView
          onSelectAgent={handleSelectAgent}
          userName={user.full_name || "User"}
          provider={provider}
        />
      )}
      {activeTab === "tickets" && (
        <TicketsView
          onInvestigate={handleInvestigateTicket}
          userName={user.full_name || "User"}
        />
      )}
      {activeTab === "models" && (
        <ModelsView
          models={freeModels}
          defaultModel={defaultModel ?? undefined}
          selectedModel={activeModel}
          onSelectModel={selectModel}
          loading={modelsQuery.isLoading}
          onRefresh={refreshModels}
          llmStatus={status.data}
          provider={provider}
          onSwitchProvider={p => setProvider(p)}
        />
      )}
    </>
  );

  return (
    <>
      <OpsPilotStudio
        user={user}
        turns={turns}
        input={input}
        setInput={setInput}
        isPending={isPendingUI}
        onSend={(text) => void sendMessage(text)}
        onCancel={handleCancel}
        conversations={conversationsQuery.data?.items ?? []}
        activeConversationId={activeConversationId}
        onNewConversation={() => startNewChat({ keepTab: true })}
        onOpenConversation={(conv) => void openConversation(conv, { keepTab: true })}
        projects={projectsQuery.data ?? []}
        selectedProjectId={selectedProjectId}
        onSelectProject={(id) => void handleSelectProject(id)}
        provider={provider}
        onSwitchProvider={setProvider}
        selectedAgent={selectedAgent}
        onSelectAgent={setSelectedAgent}
        models={freeModels}
        selectedModel={activeModel}
        defaultModel={defaultModel ?? undefined}
        modelsLoading={modelsQuery.isLoading}
        onSelectModel={selectModel}
        onRegenerate={handleRegenerate}
        onSignOut={() => void onSignOut()}
        onOpenTab={(tab) => setActiveTab(tab as NavTab)}
        activeTab={activeTab}
        theme={theme}
        onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
        onOpenCommandPalette={() => setCmdkOpen(true)}
        notifications={notifications}
        notificationCount={notifCount}
        approvalsCount={pendingApprovals}
        incidentsCount={openIncidents}
      >
        {viewContent}
      </OpsPilotStudio>

      <CommandPalette open={cmdkOpen} onClose={() => setCmdkOpen(false)} onNavigate={(t) => setActiveTab(t as NavTab)} />
    </>
  );
}
