import React, { useState } from "react";
import {
  Sparkles,
  Terminal,
  Code2,
  FileText,
  ShieldCheck,
  Cpu,
  ArrowRight,
  HelpCircle,
  X,
  CheckCircle2,
  BookOpen,
} from "lucide-react";

interface QuickstartGuideProps {
  onNavigate: (tab: string) => void;
  userName?: string;
}

export const QuickstartGuide: React.FC<QuickstartGuideProps> = ({
  onNavigate,
  userName = "Developer",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);

  const toggleStep = (id: string) => {
    setCompletedSteps(prev =>
      prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]
    );
  };

  const steps = [
    {
      id: "ai-engineer",
      title: "1. Ask the AI Engineer",
      desc: "Chat with the multi-agent system. It plans code changes, investigates incidents, and generates architectural solutions.",
      actionLabel: "Open AI Engineer",
      tab: "engineer",
      icon: <Sparkles className="w-5 h-5 text-indigo-400" />,
      color: "var(--indigo)",
    },
    {
      id: "code-studio",
      title: "2. Inspect Code Studio",
      desc: "Browse production blueprints (FastAPI async, Docker multi-stage, pgvector) with instant AST dry-run checks.",
      actionLabel: "Open Code Studio",
      tab: "code",
      icon: <Code2 className="w-5 h-5 text-blue-400" />,
      color: "var(--info)",
    },
    {
      id: "terminal-probes",
      title: "3. Run Live Terminal Probes",
      desc: "Execute platform health checks, inspect active migrations, and test API latency in an interactive browser shell.",
      actionLabel: "Open Terminal",
      tab: "terminal",
      icon: <Terminal className="w-5 h-5 text-emerald-400" />,
      color: "var(--success)",
    },
    {
      id: "agent-workspace",
      title: "4. Explore Agent Workspace",
      desc: "See how the AI plans tasks with the live context window meter, step execution checklist, and audited tool logs.",
      actionLabel: "Open Workspace",
      tab: "workspace",
      icon: <Cpu className="w-5 h-5 text-purple-400" />,
      color: "var(--violet)",
    },
    {
      id: "knowledge-rag",
      title: "5. Ground with Documents (RAG)",
      desc: "Upload or index internal playbooks, guidelines, and manuals to give the agent company-grounded answers.",
      actionLabel: "Open Knowledge",
      tab: "knowledge",
      icon: <FileText className="w-5 h-5 text-amber-400" />,
      color: "var(--warning)",
    },
    {
      id: "approvals-gate",
      title: "6. Security & Approvals Gate",
      desc: "Review consequential operations before execution. Zero unauthorized pushes, deployments, or file edits.",
      actionLabel: "Open Approvals",
      tab: "approvals",
      icon: <ShieldCheck className="w-5 h-5 text-rose-400" />,
      color: "var(--error)",
    },
  ];

  return (
    <>
      {/* Sleek Floating Quickstart Trigger Button for Newbies */}
      <button
        type="button"
        className="quickstart-trigger-btn"
        onClick={() => setIsOpen(true)}
        title="Open Beginner Guide & Interactive Tour"
      >
        <HelpCircle className="w-4 h-4" />
        <span className="quickstart-trigger-label">Newbie Guide</span>
        <span className="quickstart-badge">
          {completedSteps.length}/{steps.length}
        </span>
      </button>

      {/* Modern Slide-over / Modal Tour Sheet */}
      {isOpen && (
        <div className="quickstart-overlay" onClick={() => setIsOpen(false)}>
          <div
            className="quickstart-sheet"
            onClick={e => e.stopPropagation()}
            role="dialog"
            aria-label="OpsPilot Beginner Guide"
          >
            {/* Header */}
            <div className="quickstart-header">
              <div className="flex items-center gap-3">
                <div className="quickstart-icon-wrap">
                  <BookOpen className="w-6 h-6 text-indigo-400" />
                </div>
                <div>
                  <h2 className="quickstart-title">Welcome to OpsPilot, {userName}!</h2>
                  <p className="quickstart-subtitle">
                    Interactive quickstart guide to understand and navigate the platform in 2 minutes.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setIsOpen(false)}
                aria-label="Close guide"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Progress Bar */}
            <div className="quickstart-progress-bar">
              <div className="row-between" style={{ fontSize: 12, marginBottom: 6 }}>
                <span className="muted">Tour Checklist Progress:</span>
                <strong>
                  {completedSteps.length} of {steps.length} completed (
                  {Math.round((completedSteps.length / steps.length) * 100)}%)
                </strong>
              </div>
              <div className="quickstart-progress-track">
                <div
                  className="quickstart-progress-fill"
                  style={{
                    width: `${(completedSteps.length / steps.length) * 100}%`,
                  }}
                />
              </div>
            </div>

            {/* Steps Cards List */}
            <div className="quickstart-steps-list">
              {steps.map(step => {
                const isDone = completedSteps.includes(step.id);
                return (
                  <div
                    key={step.id}
                    className={`quickstart-card ${isDone ? "is-completed" : ""}`}
                  >
                    <div className="quickstart-card-header">
                      <button
                        type="button"
                        className="quickstart-check-btn"
                        onClick={() => toggleStep(step.id)}
                        title={isDone ? "Mark incomplete" : "Mark completed"}
                      >
                        <CheckCircle2
                          className={`w-5 h-5 ${
                            isDone ? "text-emerald-400" : "text-slate-500"
                          }`}
                        />
                      </button>
                      <div className="quickstart-card-icon" style={{ color: step.color }}>
                        {step.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="quickstart-card-title">{step.title}</div>
                        <div className="quickstart-card-desc">{step.desc}</div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm quickstart-jump-btn"
                        onClick={() => {
                          toggleStep(step.id);
                          onNavigate(step.tab);
                          setIsOpen(false);
                        }}
                      >
                        <span>{step.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5 ml-1 inline" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div className="quickstart-footer">
              <span className="muted" style={{ fontSize: 12 }}>
                💡 Tip: You can reopen this guide anytime using the <strong>Newbie Guide</strong> pill in the bottom corner.
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setIsOpen(false)}
              >
                Got It, Let's Build!
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default QuickstartGuide;
