import React, { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import {
  Activity,
  ArrowUpRight,
  Bell,
  Bot,
  BrainCircuit,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  Code2,
  Copy,
  Cpu,
  FolderGit2,
  GitBranch,
  GitPullRequest,
  Gift,
  History,
  Layers,
  LayoutDashboard,
  Library,
  LogOut,
  Moon,
  Menu,
  PanelLeftClose,
  Plus,
  Rocket,
  RotateCcw,
  Search,
  Send,
  Server,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Square,
  Sun,
  Terminal,
  Ticket,
  TriangleAlert,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type {
  ConversationItem,
  ProjectItem,
  StreamMeta,
  AuthUser,
  FreeModelInfo,
} from "../api";
import ModelPicker from "./ModelPicker";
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

export interface StudioNotification {
  text: string;
  tone: "warning" | "error" | "info";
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
  models: FreeModelInfo[];
  selectedModel: string | null;
  defaultModel?: string;
  modelsLoading?: boolean;
  onSelectModel: (id: string) => void;
  onRegenerate?: () => void;
  onSignOut: () => void;
  onOpenTab: (tab: string) => void;
  /** The destination currently rendered by App. */
  activeTab: string;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onOpenCommandPalette: () => void;
  notifications?: StudioNotification[];
  notificationCount?: number;
  approvalsCount?: number;
  incidentsCount?: number;
  children?: React.ReactNode;
}

interface NavPage {
  id: string;
  label: string;
  Icon: LucideIcon;
  badge?: "approvals" | "incidents";
}

interface NavSection {
  id: string;
  label: string;
  Icon: LucideIcon;
  pages: NavPage[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    id: "studio",
    label: "Studio",
    Icon: Sparkles,
    pages: [
      { id: "studio", label: "Studio Chat", Icon: Sparkles },
      { id: "overview", label: "Overview", Icon: LayoutDashboard },
      { id: "analytics", label: "Analytics", Icon: Activity },
    ],
  },
  {
    id: "build",
    label: "Build",
    Icon: Code2,
    pages: [
      { id: "projects", label: "Projects", Icon: FolderGit2 },
      { id: "connect", label: "Connect Repo", Icon: Wrench },
      { id: "code", label: "Code Studio", Icon: Code2 },
      { id: "terminal", label: "Terminal", Icon: Terminal },
      { id: "engineer", label: "AI Engineer", Icon: Bot },
      { id: "workspace", label: "Agent Workspace", Icon: Cpu },
      { id: "git", label: "Git Ops", Icon: GitBranch },
      { id: "prs", label: "Pull Requests", Icon: GitPullRequest },
    ],
  },
  {
    id: "deliver",
    label: "Deliver",
    Icon: Rocket,
    pages: [
      { id: "cloud", label: "Cloud", Icon: Cloud },
      { id: "infra", label: "Infrastructure", Icon: Server },
      { id: "build", label: "Build & Deploy", Icon: Rocket },
      { id: "history", label: "Deploy History", Icon: History },
    ],
  },
  {
    id: "operate",
    label: "Operate",
    Icon: Activity,
    pages: [
      { id: "monitoring", label: "Monitoring", Icon: Activity },
      { id: "incidents", label: "Incidents", Icon: TriangleAlert, badge: "incidents" },
      { id: "approvals", label: "Approvals", Icon: ShieldCheck, badge: "approvals" },
      { id: "tickets", label: "Tickets", Icon: Ticket },
    ],
  },
  {
    id: "intelligence",
    label: "Intelligence",
    Icon: BrainCircuit,
    pages: [
      { id: "knowledge", label: "Knowledge", Icon: Library },
      { id: "agents", label: "Agents", Icon: Bot },
    ],
  },
  {
    id: "system",
    label: "System",
    Icon: SettingsIcon,
    pages: [
      { id: "models", label: "AI Models", Icon: Gift },
      { id: "settings", label: "Settings", Icon: SettingsIcon },
    ],
  },
];

const ALL_PAGES = NAV_SECTIONS.flatMap(section => section.pages);

function findSectionForTab(tab: string): NavSection {
  return (
    NAV_SECTIONS.find(section => section.pages.some(page => page.id === tab)) ??
    NAV_SECTIONS[0]
  );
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
  models,
  selectedModel,
  defaultModel,
  modelsLoading = false,
  onSelectModel,
  onRegenerate,
  onSignOut,
  onOpenTab,
  activeTab,
  theme,
  onToggleTheme,
  onOpenCommandPalette,
  notifications = [],
  notificationCount = 0,
  approvalsCount = 0,
  incidentsCount = 0,
  children,
}) => {
  const isDesktop = () => typeof window !== "undefined" && window.innerWidth > 768;
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(() => isDesktop());
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const mobileDrawerHistoryRef = useRef(false);
  const mobileDrawerOpenRef = useRef(false);
  useEffect(() => { mobileDrawerOpenRef.current = mobileDrawerOpen; }, [mobileDrawerOpen]);
  // Unified: sidebarOpen means "panel visible" for current viewport
  const sidebarOpen = isDesktop() ? desktopSidebarOpen : mobileDrawerOpen;
  const [projectsExpanded, setProjectsExpanded] = useState(true);
  const [convsExpanded, setConvsExpanded] = useState(true);
  const [conversationFilter, setConversationFilter] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const titlebarRightRef = useRef<HTMLDivElement>(null);

  const isStudio = activeTab === "studio";
  const activeSection = findSectionForTab(activeTab);
  const activePage = ALL_PAGES.find(page => page.id === activeTab) ?? ALL_PAGES[0];

  useEffect(() => {
    if (isStudio) chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, isStudio]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [input]);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!titlebarRightRef.current) return;
      if (!titlebarRightRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  // Keep sidebar/drawer in browser history so Back closes it first.
  const panelHistoryRef = useRef(false);
  const panelMountSkipRef = useRef(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (panelMountSkipRef.current) {
      panelMountSkipRef.current = false;
      return;
    }
    const mobile = window.innerWidth <= 768;
    const panelOpen = mobile ? mobileDrawerOpen : desktopSidebarOpen;
    if (panelOpen && !panelHistoryRef.current) {
      window.history.pushState({ agSidebar: "panel" }, "");
      panelHistoryRef.current = true;
    }
  }, [mobileDrawerOpen, desktopSidebarOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => {
      const state = window.history.state;
      // Skip orphan agSidebar entries left by silent-close navigation.
      if (state?.agSidebar === "panel" && !panelHistoryRef.current && !mobileDrawerOpenRef.current) {
        (window as any).__agDrawerPop = true;
        setTimeout(() => { (window as any).__agDrawerPop = false; }, 0);
        window.history.back();
        return;
      }
      if (panelHistoryRef.current || mobileDrawerOpenRef.current) {
        if (panelHistoryRef.current) {
          (window as any).__agDrawerPop = true;
          setTimeout(() => { (window as any).__agDrawerPop = false; }, 0);
        }
        panelHistoryRef.current = false;
        mobileDrawerHistoryRef.current = false;
        setMobileDrawerOpen(false);
        if (window.innerWidth > 768) setDesktopSidebarOpen(false);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const closeMobileDrawer = (fromHistory = false) => {
    if (!fromHistory && panelHistoryRef.current && typeof window !== "undefined" && window.history.state?.agSidebar === "panel") {
      panelHistoryRef.current = false;
      mobileDrawerHistoryRef.current = false;
      setMobileDrawerOpen(false);
      window.history.back();
      return;
    }
    panelHistoryRef.current = false;
    mobileDrawerHistoryRef.current = false;
    setMobileDrawerOpen(false);
  };

  const closeDesktopSidebar = () => {
    if (panelHistoryRef.current && typeof window !== "undefined" && window.history.state?.agSidebar === "panel") {
      panelHistoryRef.current = false;
      setDesktopSidebarOpen(false);
      window.history.back();
      return;
    }
    panelHistoryRef.current = false;
    setDesktopSidebarOpen(false);
  };

  // Close drawer/sidebar on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (profileOpen) { setProfileOpen(false); return; }
      if (notifOpen) { setNotifOpen(false); return; }
      if (window.innerWidth <= 768) {
        if (mobileDrawerOpenRef.current) closeMobileDrawer();
      } else {
        if (desktopSidebarOpen) closeDesktopSidebar();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [profileOpen, notifOpen, desktopSidebarOpen]);

  // Prevent body scroll when mobile drawer is open
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mobile = window.innerWidth <= 768;
    if (mobile && mobileDrawerOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = prev; };
    }
  }, [mobileDrawerOpen]);

  // Sync on resize across breakpoint
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia("(max-width: 768px)");
    const onChange = (e: MediaQueryListEvent | MediaQueryList) => {
      if (e.matches) {
        // entering mobile: close desktop panel state, keep drawer closed
        setMobileDrawerOpen(false);
        mobileDrawerHistoryRef.current = false;
        panelHistoryRef.current = false;
      } else {
        // entering desktop: close mobile drawer without back if history state
        if (panelHistoryRef.current && window.history.state?.agSidebar === "panel") {
          panelHistoryRef.current = false;
          mobileDrawerHistoryRef.current = false;
          setMobileDrawerOpen(false);
          window.history.back();
        } else {
          setMobileDrawerOpen(false);
          mobileDrawerHistoryRef.current = false;
          panelHistoryRef.current = false;
        }
      }
    };
    mql.addEventListener("change", onChange as any);
    return () => mql.removeEventListener("change", onChange as any);
  }, []);

  const toggleSidebar = () => {
    setNotifOpen(false);
    setProfileOpen(false);
    if (window.innerWidth <= 768) {
      if (mobileDrawerOpenRef.current) closeMobileDrawer();
      else setMobileDrawerOpen(true);
    } else {
      if (desktopSidebarOpen) closeDesktopSidebar();
      else setDesktopSidebarOpen(true);
    }
  };

  const handleRailClick = (section: NavSection) => {
    setNotifOpen(false);
    setProfileOpen(false);
    const mobile = window.innerWidth <= 768;
    const isActiveSection = section.id === activeSection.id;
    if (mobile) {
      if (mobileDrawerOpen && isActiveSection) {
        closeMobileDrawer();
        return;
      }
      onOpenTab(section.pages[0].id);
      setMobileDrawerOpen(true);
      return;
    }
    // desktop
    if (desktopSidebarOpen && isActiveSection) {
      closeDesktopSidebar();
      return;
    }
    onOpenTab(section.pages[0].id);
    setDesktopSidebarOpen(true);
  };

  const navigate = (tab: string) => {
    setNotifOpen(false);
    setProfileOpen(false);
    const mobile = window.innerWidth <= 768;
    const isSame = tab === activeTab;
    if (isSame) {
      // Toggle panel closed on same-icon click
      if (mobile) {
        if (mobileDrawerOpenRef.current) closeMobileDrawer();
        else setMobileDrawerOpen(true);
      } else {
        if (desktopSidebarOpen) closeDesktopSidebar();
        else setDesktopSidebarOpen(true);
      }
      return;
    }
    onOpenTab(tab);
    if (mobile) {
      // Close drawer without history.back() to avoid popping the tab we just pushed.
      mobileDrawerHistoryRef.current = false;
      setMobileDrawerOpen(false);
    }
  };

  const activeConv = conversations.find(c => c.id === activeConversationId);
  const activeProj = projects.find(p => p.id === selectedProjectId);
  const visibleConversations = useMemo(() => {
    const needle = conversationFilter.trim().toLowerCase();
    if (!needle) return conversations;
    return conversations.filter(c => (c.title || "").toLowerCase().includes(needle));
  }, [conversations, conversationFilter]);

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

  const openConversation = (conv: ConversationItem) => {
    onOpenConversation(conv);
    if (!isStudio) onOpenTab("studio");
    if (typeof window !== "undefined" && window.innerWidth <= 768) { mobileDrawerHistoryRef.current = false; panelHistoryRef.current = false; setMobileDrawerOpen(false); }
  };

  const startConversation = () => {
    onNewConversation();
    if (!isStudio) onOpenTab("studio");
    if (typeof window !== "undefined" && window.innerWidth <= 768) { mobileDrawerHistoryRef.current = false; panelHistoryRef.current = false; setMobileDrawerOpen(false); }
  };

  const badgeFor = (badge?: "approvals" | "incidents") => {
    if (badge === "approvals") return approvalsCount;
    if (badge === "incidents") return incidentsCount;
    return 0;
  };

  const initials = (user.full_name || "U")
    .trim()
    .split(/\s+/)
    .map(part => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="ag-shell" data-view={isStudio ? "studio" : "view"}>
      {/* Top Application Window Bar */}
      <header className="ag-titlebar">
        <div className="ag-titlebar-left">
          <button
            type="button"
            className={`ag-btn-icon ag-menu-toggle ${sidebarOpen ? "is-open" : ""}`}
            onClick={toggleSidebar}
            title={sidebarOpen ? "Close sidebar" : "Open sidebar"}
            aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
            aria-expanded={sidebarOpen}
            aria-controls="ag-sidebar-panel"
          >
            <span className="ag-menu-toggle-icon">
              {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </span>
          </button>

          <button
            type="button"
            className="ag-titlebar-brand"
            onClick={() => navigate("studio")}
            title="OpsPilot Studio"
            style={{ border: "none", background: "transparent", cursor: "pointer" }}
          >
            <span className="ag-brand-orb">
              <Sparkles className="w-3 h-3" />
            </span>
            <span className="ag-brand-gradient">OpsPilot</span>
          </button>

          <div className="ag-menu-items desktop-only">
            {NAV_SECTIONS.slice(0, 5).map(section => (
              <span
                key={section.id}
                className={`ag-menu-item ${section.id === activeSection.id ? "active" : ""}`}
                onClick={() => navigate(section.pages[0].id)}
              >
                {section.label}
              </span>
            ))}
          </div>
        </div>

        <div className="ag-titlebar-center desktop-only">
          <span className="ag-breadcrumbs">
            {activeSection.label}
            <span className="ag-bread-slash">/</span>
            <span className="ag-bread-active">{activePage.label}</span>
            {isStudio && (
              <>
                <span className="ag-bread-slash">/</span>
                <span>{activeConv ? activeConv.title : "New conversation"}</span>
              </>
            )}
            {!isStudio && activeProj && (
              <>
                <span className="ag-bread-slash">·</span>
                <span>{activeProj.name}</span>
              </>
            )}
          </span>
        </div>

        <div className="ag-titlebar-right" ref={titlebarRightRef}>
          {provider === "cloud" ? (
            <ModelPicker
              models={models}
              value={selectedModel}
              defaultModel={defaultModel}
              loading={modelsLoading}
              onChange={onSelectModel}
              variant="chip"
            />
          ) : (
            <div
              className="ag-engine-badge"
              onClick={() => onSwitchProvider("cloud")}
              title="Switch to free cloud models"
              role="button"
              tabIndex={0}
              onKeyDown={e => {
                if (e.key === "Enter" || e.key === " ") onSwitchProvider("cloud");
              }}
            >
              <span className="ag-dot green" />
              <span className="ag-engine-label">Ollama · local</span>
            </div>
          )}

          <div className="ag-titlebar-actions">
            <button
              type="button"
              className="ag-action-icon"
              onClick={onOpenCommandPalette}
              title="Search & commands (Ctrl+K)"
              aria-label="Search and commands"
            >
              <Search className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              className="ag-action-icon"
              onClick={onToggleTheme}
              title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              className="ag-action-icon"
              onClick={() => {
                setNotifOpen(open => !open);
                setProfileOpen(false);
              }}
              title="Notifications"
              aria-label="Notifications"
            >
              <Bell className="w-3.5 h-3.5" />
              {notificationCount > 0 && (
                <span className="ag-action-dot">{notificationCount > 9 ? "9+" : notificationCount}</span>
              )}
            </button>

            <button
              type="button"
              className="ag-avatar-btn"
              onClick={() => {
                setProfileOpen(open => !open);
                setNotifOpen(false);
              }}
              title="Account"
              aria-label="Account menu"
            >
              {initials}
            </button>
          </div>

          {notifOpen && (
            <div className="ag-popover" role="dialog" aria-label="Notifications">
              <div className="ag-popover-head">
                <span>Notifications</span>
                <span className="badge badge-info" style={{ fontSize: 10 }}>
                  {notificationCount} new
                </span>
              </div>
              {notifications.length === 0 ? (
                <div className="ag-popover-item">You&apos;re all caught up.</div>
              ) : (
                notifications.map((item, index) => (
                  <div key={index} className="ag-popover-item">
                    <span
                      className={`ag-dot ${
                        item.tone === "error" ? "red" : item.tone === "warning" ? "amber" : "blue"
                      }`}
                      style={{ marginTop: 5 }}
                    />
                    <span>{item.text}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {profileOpen && (
            <div className="ag-popover" role="dialog" aria-label="Account menu">
              <div className="ag-popover-user">
                <div className="ag-avatar-btn">{initials}</div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, color: "var(--ag-text-strong)", fontSize: 12.5 }}>
                    {user.full_name}
                  </div>
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--ag-muted)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {user.email}
                  </div>
                </div>
              </div>
              <div className="ag-popover-item">
                <ShieldCheck className="w-3.5 h-3.5" style={{ marginTop: 1 }} />
                <span>Roles: {user.roles.join(", ") || "Standard user"}</span>
              </div>
              <div className="ag-popover-foot">
                <button type="button" className="ag-mini-action" onClick={() => navigate("settings")}>
                  <SettingsIcon className="w-3.5 h-3.5" /> Workspace settings
                </button>
                <button type="button" className="ag-mini-action danger" onClick={onSignOut}>
                  <LogOut className="w-3.5 h-3.5" /> Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main Container */}
      <div className="ag-body">
        {/* Section Rail */}
        <nav className="ag-rail" aria-label="Workspace sections">
          {NAV_SECTIONS.map((section, index) => {
            const { Icon } = section;
            const isActive = section.id === activeSection.id;
            return (
              <React.Fragment key={section.id}>
                {index > 0 && <span className="ag-rail-sep" aria-hidden="true" />}
                <button
                  type="button"
                  className={`ag-rail-btn ${isActive ? "active" : ""}`}
                  onClick={() => handleRailClick(section)}
                  title={section.label}
                  aria-label={`${section.label}${isActive && sidebarOpen ? " (close panel)" : ""}`}
                  aria-expanded={isActive ? sidebarOpen : undefined}
                >
                  <Icon className="w-4 h-4" />
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        <div
          className={`ag-sidebar-backdrop ${mobileDrawerOpen ? "open" : ""}`}
          onClick={() => closeMobileDrawer()}
          aria-hidden={!mobileDrawerOpen}
        />

        {/* Left IDE Sidebar */}
        <aside
          id="ag-sidebar-panel"
          className={`ag-sidebar ${sidebarOpen ? "open" : "collapsed"}`}
          aria-label="Sidebar navigation"
          aria-hidden={!sidebarOpen}
        >
          <div className="ag-sidebar-top">
            <button type="button" className="ag-new-chat-btn" onClick={startConversation}>
              <Plus className="w-4 h-4" />
              <span>New Conversation</span>
            </button>

            {isStudio && (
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
            )}

            <div className="ag-sidebar-section-label">{activeSection.label}</div>
            <div className="ag-sidebar-pages">
              {activeSection.pages.map(page => {
                const { Icon } = page;
                const badge = badgeFor(page.badge);
                return (
                  <button
                    key={page.id}
                    type="button"
                    className={`ag-sidebar-page ${page.id === activeTab ? "active" : ""}`}
                    onClick={() => navigate(page.id)}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{page.label}</span>
                    {badge > 0 && <span className="ag-page-badge">{badge}</span>}
                  </button>
                );
              })}
            </div>

            {isStudio && (
              <div className="ag-sidebar-nav">
                <button type="button" className="ag-nav-pill" onClick={() => navigate("workspace")}>
                  <Cpu className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Automations &amp; Swarm</span>
                </button>
                <button type="button" className="ag-nav-pill" onClick={() => navigate("knowledge")}>
                  <Layers className="w-3.5 h-3.5 text-purple-400" />
                  <span>Customizations &amp; RAG</span>
                </button>
              </div>
            )}
          </div>

          <div className="ag-sidebar-scroll">
            {isStudio ? (
              <>
                {/* Projects Section */}
                <div className="ag-section">
                  <div className="ag-section-header" onClick={() => setProjectsExpanded(expanded => !expanded)}>
                    <div className="flex items-center gap-1.5">
                      {projectsExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                      <span>Projects</span>
                    </div>
                    <button
                      type="button"
                      className="ag-mini-btn"
                      onClick={e => {
                        e.stopPropagation();
                        navigate("connect");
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
                        onClick={() => {
                          onSelectProject(null);
                          if (typeof window !== "undefined" && window.innerWidth <= 768) { mobileDrawerHistoryRef.current = false; panelHistoryRef.current = false; setMobileDrawerOpen(false); }
                        }}
                      >
                        <FolderGit2 className="w-3.5 h-3.5 text-blue-400" />
                        <span className="truncate">Default workspace</span>
                      </div>
                      {projects.map(project => (
                        <div
                          key={project.id}
                          className={`ag-project-item ${selectedProjectId === project.id ? "active" : ""}`}
                          onClick={() => {
                            onSelectProject(project.id);
                            if (typeof window !== "undefined" && window.innerWidth <= 768) { mobileDrawerHistoryRef.current = false; panelHistoryRef.current = false; setMobileDrawerOpen(false); }
                          }}
                        >
                          <FolderGit2 className="w-3.5 h-3.5 text-slate-400" />
                          <span className="truncate">{project.name}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Conversations Section */}
                <div className="ag-section">
                  <div className="ag-section-header" onClick={() => setConvsExpanded(expanded => !expanded)}>
                    <div className="flex items-center gap-1.5">
                      {convsExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                      <span>Conversations</span>
                    </div>
                    <button
                      type="button"
                      className="ag-mini-btn"
                      onClick={e => {
                        e.stopPropagation();
                        startConversation();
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
                        visibleConversations.map(conversation => (
                          <div
                            key={conversation.id}
                            className={`ag-conv-item ${activeConversationId === conversation.id ? "active" : ""}`}
                            onClick={() => openConversation(conversation)}
                          >
                            <span className="truncate flex-1">
                              {conversation.title || "Untitled Conversation"}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="ag-section">
                  <div className="ag-section-header">
                    <span>Recent conversations</span>
                  </div>
                  <div className="ag-item-list">
                    {conversations.length === 0 ? (
                      <div className="ag-empty-note">No conversations yet</div>
                    ) : (
                      conversations.slice(0, 8).map(conversation => (
                        <div
                          key={conversation.id}
                          className={`ag-conv-item ${activeConversationId === conversation.id ? "active" : ""}`}
                          onClick={() => openConversation(conversation)}
                        >
                          <span className="truncate flex-1">
                            {conversation.title || "Untitled Conversation"}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="ag-section">
                  <div className="ag-section-header">
                    <span>Projects</span>
                  </div>
                  <div className="ag-item-list">
                    <div
                      className={`ag-project-item ${selectedProjectId === null ? "active" : ""}`}
                      onClick={() => {
                        onSelectProject(null);
                        if (typeof window !== "undefined" && window.innerWidth <= 768) { mobileDrawerHistoryRef.current = false; panelHistoryRef.current = false; setMobileDrawerOpen(false); }
                      }}
                    >
                      <FolderGit2 className="w-3.5 h-3.5 text-blue-400" />
                      <span className="truncate">Default workspace</span>
                    </div>
                    {projects.map(project => (
                      <div
                        key={project.id}
                        className={`ag-project-item ${selectedProjectId === project.id ? "active" : ""}`}
                        onClick={() => {
                          onSelectProject(project.id);
                          if (typeof window !== "undefined" && window.innerWidth <= 768) { mobileDrawerHistoryRef.current = false; panelHistoryRef.current = false; setMobileDrawerOpen(false); }
                        }}
                      >
                        <FolderGit2 className="w-3.5 h-3.5 text-slate-400" />
                        <span className="truncate">{project.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Sidebar Footer */}
          <div className="ag-sidebar-footer">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="ag-user-avatar">{(user.full_name || "U").charAt(0).toUpperCase()}</div>
              <div className="flex-1 min-w-0">
                <div className="ag-user-name truncate">{user.full_name || "Developer"}</div>
                <div className="ag-user-role truncate">{user.email}</div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="ag-btn-icon"
                onClick={() => navigate("settings")}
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
          {isStudio ? (
            <>
              <div className="ag-chat-scroll">
                {turns.length === 0 ? (
                  <div className="ag-zero-state">
                    <div className="ag-zero-logo">⚡</div>
                    <h1 className="ag-zero-title">OpsPilot AI Engineer</h1>
                    <p className="ag-zero-desc">
                      Autonomous enterprise engineering, context window reasoning, code modifications,
                      and incident triage — all inside one IDE.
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
                          <div className="ag-turn-avatar">
                            {isUser ? (
                              <div className="ag-avatar-user">
                                {(user.full_name || "U").charAt(0).toUpperCase()}
                              </div>
                            ) : (
                              <div className="ag-avatar-bot">
                                <Bot className="w-4 h-4 text-indigo-300" />
                              </div>
                            )}
                          </div>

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
                                                onClick={() =>
                                                  handleCopy(`${index}-${codeStr.slice(0, 10)}`, codeStr)
                                                }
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
                                              customStyle={{
                                                margin: 0,
                                                padding: 12,
                                                fontSize: "0.82rem",
                                                background: "#090d16",
                                              }}
                                              {...props}
                                            >
                                              {codeStr}
                                            </SyntaxHighlighter>
                                          </div>
                                        );
                                      }
                                      return (
                                        <code className="ag-inline-code" {...props}>
                                          {children}
                                        </code>
                                      );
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

                                <div className="ag-turn-actions">
                                  <button
                                    type="button"
                                    className="ag-action-btn"
                                    onClick={() => handleCopy(`turn-${index}`, turn.content)}
                                  >
                                    {copiedId === `turn-${index}` ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                    <span>Copy</span>
                                  </button>
                                  {index === turns.length - 1 && !isPending && onRegenerate && (
                                    <button type="button" className="ag-action-btn" onClick={onRegenerate}>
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
                    <div className="ag-composer-tools">
                    {provider === "cloud" ? (
                      <ModelPicker
                        models={models}
                        value={selectedModel}
                        defaultModel={defaultModel}
                        loading={modelsLoading}
                        onChange={onSelectModel}
                        variant="field"
                      />
                    ) : (
                      <button
                        type="button"
                        className="mp-trigger field"
                        onClick={() => onSwitchProvider("cloud")}
                        title="Switch to free cloud models"
                      >
                        <span className="mp-trigger-icon"><Cpu className="w-3.5 h-3.5" /></span>
                        <span className="mp-trigger-name">Local Qwen3</span>
                        <span className="mp-free-pill">Local</span>
                      </button>
                    )}

                    <button
                      type="button"
                      className="ag-tool-icon"
                      onClick={() => onSwitchProvider(provider === "cloud" ? "ollama" : "cloud")}
                      title={provider === "cloud" ? "Switch to local Ollama" : "Switch to free cloud models"}
                      aria-label="Switch AI engine"
                    >
                      {provider === "cloud" ? <Cpu className="w-3.5 h-3.5" /> : <Cloud className="w-3.5 h-3.5" />}
                    </button>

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
            </>
          ) : (
            <div className="ag-view-scroll">
              <div className="ag-view-inner" key={activeTab}>
                {children ?? (
                  <div className="ag-view-placeholder">
                    <div className="ag-zero-logo">
                      <ArrowUpRight className="w-5 h-5" />
                    </div>
                    <div style={{ fontWeight: 700, color: "var(--ag-text-strong)" }}>
                      {activePage.label}
                    </div>
                    <div style={{ fontSize: 12.5 }}>This workspace is getting wired up.</div>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Floating Newbie Quickstart Tour Pill */}
      <QuickstartGuide onNavigate={navigate} userName={user.full_name} />
    </div>
  );
};

export default OpsPilotStudio;
