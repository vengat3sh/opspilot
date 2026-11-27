import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Bot,
  Check,
  Eye,
  EyeOff,
  GitBranch,
  Gift,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
  Zap,
} from "lucide-react";
import {
  adminLogin,
  errorMessage,
  userLogin,
  userRegister,
  type AuthUser,
} from "../api";

type AuthView = "user-login" | "user-signup" | "admin-login";

interface AuthGateProps {
  onAuthenticated: (user: AuthUser) => void;
}

const FEATURES = [
  { Icon: Gift, title: "Free AI models, enforced", text: "Only $0.00 routes — the safety guard blocks paid models." },
  { Icon: GitBranch, title: "Repository-aware answers", text: "Grounded context from your indexed projects and docs." },
  { Icon: ShieldCheck, title: "Approvals before risk", text: "Destructive operations pause for human review." },
];

export default function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [view, setView] = useState<AuthView>("user-login");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    confirm_password: "",
    remember_me: true,
    terms: false,
  });

  const isSignup = view === "user-signup";
  const isAdmin = view === "admin-login";

  const passwordStrength = useMemo(() => {
    const p = form.password;
    let score = 0;
    if (p.length >= 8) score++;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) score++;
    if (/\d/.test(p)) score++;
    if (/[^A-Za-z0-9]/.test(p)) score++;
    const labels = ["Very weak", "Weak", "Fair", "Good", "Strong"];
    const colors = ["#fb7185", "#fb923c", "#facc15", "#60a5fa", "#34d399"];
    return { score, label: labels[score], color: colors[score], pct: (score / 4) * 100 };
  }, [form.password]);

  function switchView(next: AuthView) {
    setErr(null);
    setView(next);
  }

  async function submitUserLogin(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    try {
      const res = await userLogin({ email: form.email, password: form.password, remember_me: form.remember_me });
      onAuthenticated(res.user);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  async function submitAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setLoading(true);
    try {
      const res = await adminLogin({ email: form.email, password: form.password, remember_me: form.remember_me });
      onAuthenticated(res.user);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  async function submitUserSignup(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!form.full_name.trim()) { setErr("Full name is required"); return; }
    if (form.password.length < 8) { setErr("Password must be at least 8 characters"); return; }
    if (form.password !== form.confirm_password) { setErr("Passwords do not match"); return; }
    if (!form.terms) { setErr("You must accept the terms to create an account"); return; }
    setLoading(true);
    try {
      const res = await userRegister({
        full_name: form.full_name.trim(),
        email: form.email,
        password: form.password,
        confirm_password: form.confirm_password,
        terms_accepted: true,
      });
      onAuthenticated(res.user);
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="authx">
      <div className="authx-aurora" aria-hidden="true">
        <span className="authx-blob b1" />
        <span className="authx-blob b2" />
        <span className="authx-blob b3" />
        <span className="authx-grid" />
      </div>

      <div className="authx-shell">
        <aside className="authx-brand">
          <div className="authx-brand-top">
            <span className="authx-orb">
              <Sparkles className="w-4 h-4" />
            </span>
            <span className="authx-wordmark">OpsPilot</span>
            <span className="authx-version">STUDIO</span>
          </div>

          <div className="authx-brand-copy">
            <div className="authx-eyebrow">
              <span className="authx-live-dot" /> AI-native engineering cockpit
            </div>
            <h1 className="authx-headline">
              Plan, build, and operate
              <span className="authx-gradient-text"> at the speed of thought.</span>
            </h1>
            <p className="authx-lede">
              One workspace for repositories, agents, deployments, and incident response —
              grounded in your code and guarded at every step.
            </p>
          </div>

          <ul className="authx-features">
            {FEATURES.map(({ Icon, title, text }, index) => (
              <li key={title} className="authx-feature" style={{ animationDelay: `${120 + index * 90}ms` }}>
                <span className="authx-feature-icon"><Icon className="w-4 h-4" /></span>
                <span>
                  <strong>{title}</strong>
                  <span>{text}</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="authx-brand-foot">
            <span className="authx-chip"><Zap className="w-3 h-3" /> Free-tier inference</span>
            <span className="authx-chip"><Bot className="w-3 h-3" /> Multi-agent routing</span>
            <span className="authx-chip"><Lock className="w-3 h-3" /> Session secured</span>
          </div>
        </aside>

        <section className="authx-panel">
          <div className="authx-mobile-brand">
            <span className="authx-orb">
              <Sparkles className="w-4 h-4" />
            </span>
            <span className="authx-wordmark">OpsPilot</span>
            <span className="authx-version">STUDIO</span>
          </div>

          <div className="authx-card" key={view}>
            <div className="authx-card-head">
              <div className="authx-card-title">
                {isAdmin ? "Administrator access" : isSignup ? "Create your workspace" : "Welcome back"}
              </div>
              <p className="authx-card-sub">
                {isAdmin
                  ? "Restricted to platform administrators. All access is audited."
                  : isSignup
                    ? "Start with a standard account — upgrade roles later."
                    : "Sign in to continue to your engineering cockpit."}
              </p>
            </div>

            {!isAdmin && (
              <div className="authx-tabs" role="tablist" aria-label="Authentication mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={!isSignup}
                  className={`authx-tab ${!isSignup ? "active" : ""}`}
                  onClick={() => switchView("user-login")}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSignup}
                  className={`authx-tab ${isSignup ? "active" : ""}`}
                  onClick={() => switchView("user-signup")}
                >
                  Create account
                </button>
                <span className={`authx-tab-glider ${isSignup ? "right" : "left"}`} aria-hidden="true" />
              </div>
            )}

            <form
              className="authx-form"
              onSubmit={isAdmin ? submitAdminLogin : isSignup ? submitUserSignup : submitUserLogin}
            >
              {isSignup && (
                <label className="authx-field">
                  <span className="authx-field-label">Full name</span>
                  <span className="authx-input-wrap">
                    <User className="authx-input-icon w-4 h-4" />
                    <input
                      required
                      value={form.full_name}
                      onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))}
                      placeholder="Jane Doe"
                      autoComplete="name"
                    />
                  </span>
                </label>
              )}

              <label className="authx-field">
                <span className="authx-field-label">Work email</span>
                <span className="authx-input-wrap">
                  <Mail className="authx-input-icon w-4 h-4" />
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                    placeholder="you@company.com"
                    autoComplete="email"
                  />
                </span>
              </label>

              <label className="authx-field">
                <span className="authx-field-label">
                  Password
                  {!isSignup && <button type="button" className="authx-inline-link" onClick={() => switchView("admin-login")}>Admin?</button>}
                </span>
                <span className="authx-input-wrap">
                  <Lock className="authx-input-icon w-4 h-4" />
                  <input
                    required
                    type={showPassword ? "text" : "password"}
                    minLength={8}
                    value={form.password}
                    onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                    placeholder={isSignup ? "At least 8 characters" : "Enter your password"}
                    autoComplete={isSignup ? "new-password" : "current-password"}
                  />
                  <button
                    type="button"
                    className="authx-eye"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword(s => !s)}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </span>
              </label>

              {isSignup && (
                <>
                  {form.password && (
                    <div className="authx-strength">
                      <div className="authx-strength-track">
                        <span style={{ width: `${passwordStrength.pct}%`, background: passwordStrength.color }} />
                      </div>
                      <span style={{ color: passwordStrength.color }}>{passwordStrength.label}</span>
                    </div>
                  )}
                  <label className="authx-field">
                    <span className="authx-field-label">Confirm password</span>
                    <span className="authx-input-wrap">
                      <Lock className="authx-input-icon w-4 h-4" />
                      <input
                        required
                        type={showPassword ? "text" : "password"}
                        minLength={8}
                        value={form.confirm_password}
                        onChange={e => setForm(f => ({ ...f, confirm_password: e.target.value }))}
                        placeholder="Re-enter password"
                        autoComplete="new-password"
                      />
                    </span>
                  </label>
                </>
              )}

              {!isSignup ? (
                <div className="authx-row">
                  <label className="authx-check">
                    <input
                      type="checkbox"
                      checked={form.remember_me}
                      onChange={e => setForm(f => ({ ...f, remember_me: e.target.checked }))}
                    />
                    <span>Keep me signed in</span>
                  </label>
                  <span className="authx-muted">Session cookies only</span>
                </div>
              ) : (
                <label className="authx-check authx-check-terms">
                  <input
                    type="checkbox"
                    checked={form.terms}
                    onChange={e => setForm(f => ({ ...f, terms: e.target.checked }))}
                  />
                  <span>I accept the terms and agree to use OpsPilot responsibly.</span>
                </label>
              )}

              {err && (
                <div className="authx-error" role="alert">
                  <span className="authx-error-dot" /> {err}
                </div>
              )}

              <button type="submit" className="authx-submit" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 spin" />
                    {isSignup ? "Creating account…" : "Signing in…"}
                  </>
                ) : (
                  <>
                    {isAdmin ? "Enter admin console" : isSignup ? "Create account" : "Sign in"}
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {isAdmin && (
                <button type="button" className="authx-back" onClick={() => switchView("user-login")}>
                  Back to user sign in
                </button>
              )}
            </form>

            <div className="authx-card-foot">
              <span><Check className="w-3 h-3" /> TLS in transit</span>
              <span><ShieldCheck className="w-3 h-3" /> SOC2 safety guard</span>
              <span><Gift className="w-3 h-3" /> $0.00 models</span>
            </div>
          </div>

          <p className="authx-legal">
            By continuing you agree to the acceptable-use policy. OpsPilot never routes requests
            to paid models without an explicit administrator override.
          </p>
        </section>
      </div>
    </div>
  );
}
