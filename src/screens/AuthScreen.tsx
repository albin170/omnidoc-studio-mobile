import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Mail, Server, ShieldAlert, UserPlus } from 'lucide-react';
import { AuronEmblem, AuronWordmark, SoulframeMark } from '../components/AuronBrand';
import { AURON_BRAND } from '../services/brandConfig';
import { DEFAULT_URLS, envManager } from '../config/env';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/apiClient';
import { isNativePlatform, openInAppAuthUrl } from '../services/nativeBridge';
import { AppEnvironment } from '../types';

type AuthMode = 'login' | 'register' | 'reset';

export const AuthScreen: React.FC = () => {
  const { login, register, sessionNotice, clearSessionNotice } = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [adminMode, setAdminMode] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [orgName, setOrgName] = useState('');

  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [aiConsent, setAiConsent] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);

  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetRequested, setResetRequested] = useState(false);

  const [showEnvConfig, setShowEnvConfig] = useState(false);
  const [selectedEnv, setSelectedEnv] = useState<AppEnvironment>(envManager.getEnvironment());
  const [customUrl, setCustomUrl] = useState(envManager.getApiBaseUrl());
  const [healthText, setHealthText] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    apiClient
      .getGoogleAuthStatus()
      .then((res) => setGoogleEnabled(Boolean(res.enabled)))
      .catch(() => setGoogleEnabled(false));
  }, []);

  const handleGoogleSignIn = async () => {
    setError(null);
    setBusy(true);
    try {
      let mobileRedirectUri: string | undefined;
      if (isNativePlatform()) {
        mobileRedirectUri = 'omnidoc://auth/callback';
      } else if (typeof window !== 'undefined') {
        const origin = window.location.origin;
        if (
          origin === 'https://omnidoc-studio-mobile.vercel.app' ||
          origin === 'http://localhost:5173'
        ) {
          mobileRedirectUri = `${origin}/mobile/auth/callback`;
        }
      }
      const res = await apiClient.startGoogleOAuth(adminMode ? 'admin' : 'user', mobileRedirectUri);
      if (res.authorization_url) {
        await openInAppAuthUrl(res.authorization_url);
      } else {
        throw new Error('Google sign-in URL was not returned by the server.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to start Google authentication.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    clearSessionNotice();
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email, password, adminMode);
      } else if (mode === 'register') {
        if (!termsAccepted || !privacyAccepted) {
          throw new Error('Please accept the Terms of Service and Privacy Policy to create an account.');
        }
        await register({
          email,
          password,
          full_name: fullName.trim() || email.split('@')[0],
          organization_name: orgName.trim() || undefined,
          terms_accepted: termsAccepted,
          privacy_accepted: privacyAccepted,
          ai_consent: aiConsent,
          marketing_consent: marketingConsent,
        });
      } else {
        if (!resetRequested) {
          const res = await apiClient.forgotPassword(email);
          setInfo(res.message);
          setResetRequested(true);
        } else {
          const res = await apiClient.resetPassword(resetToken, newPassword);
          setInfo(res.message);
          setMode('login');
          setResetRequested(false);
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication request failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEnv = async () => {
    setError(null);
    setHealthText(null);
    try {
      const normalized = await envManager.setConfiguration(selectedEnv, customUrl);
      setCustomUrl(normalized);
      const health = await apiClient.getHealth(normalized);
      setHealthText(`Connected (${health.status})`);
    } catch (err: any) {
      setError(err?.message || 'Failed to validate API URL');
    }
  };

  return (
    <div className="min-h-full omnidoc-canvas text-[var(--text-primary)] px-5 pt-safe pb-safe flex flex-col justify-center">
      <div className="w-full max-w-md mx-auto space-y-4 py-4 auron-auth-wrap">
        {/* AURON Brand Hero */}
        <div className="text-center space-y-2 flex flex-col items-center">
          <div className="p-3 rounded-2xl auron-surface border inline-flex items-center justify-center">
            <AuronEmblem size={46} animated />
          </div>
          <div className="space-y-1 flex flex-col items-center">
            <h1 className="sr-only">AURON</h1>
            <AuronWordmark height={22} />
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] auron-accent-text">
              {AURON_BRAND.techCategory}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {AURON_BRAND.tagline}
            </p>
          </div>
        </div>

        {(sessionNotice || error || info) && (
          <div
            role="alert"
            className={`p-3.5 rounded-xl text-xs border ${error || sessionNotice
                ? 'bg-rose-950/75 border-rose-500/45 text-rose-200'
                : 'bg-emerald-950/75 border-emerald-500/45 text-emerald-200'
              }`}
          >
            {error || sessionNotice || info}
          </div>
        )}

        {/* Mode Tabs */}
        <div
          className="grid grid-cols-3 gap-1 glass-card p-1 rounded-2xl"
          role="tablist"
          aria-label="Authentication mode"
        >
          {[
            { id: 'login', label: 'Sign In' },
            { id: 'register', label: 'Register' },
            { id: 'reset', label: 'Reset' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={mode === t.id}
              onClick={() => {
                setMode(t.id as AuthMode);
                setError(null);
                setInfo(null);
              }}
              className={`min-h-[44px] py-2 text-xs font-semibold rounded-xl transition-all ${
                mode === t.id ? 'glass-btn-primary' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Auth Form */}
        <form onSubmit={handleSubmit} className="glass-liquid rounded-2xl p-4 space-y-3.5">
          {mode === 'login' && (
            <div className="flex items-center justify-between glass-crystal px-3 py-2.5 rounded-xl">
              <span className="text-xs font-medium flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                Admin Portal Sign-In
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={adminMode}
                onClick={() => setAdminMode((v) => !v)}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 ${adminMode ? 'bg-amber-500' : 'bg-slate-700'
                  }`}
                aria-label="Toggle admin login mode"
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${adminMode ? 'translate-x-5' : 'translate-x-0'
                    }`}
                />
              </button>
            </div>
          )}

          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="auth-full-name" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Full Name
                </label>
                <input
                  id="auth-full-name"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Albin Binu"
                  className="w-full h-11 px-3.5 rounded-xl glass-input text-sm"
                />
              </div>
              <div>
                <label htmlFor="auth-org-name" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Workspace / Organization (Optional)
                </label>
                <input
                  id="auth-org-name"
                  name="organizationName"
                  type="text"
                  autoComplete="organization"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="My Workspace"
                  className="w-full h-11 px-3.5 rounded-xl glass-input text-sm"
                />
              </div>
            </>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-3.5" />
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full h-11 pl-10 pr-3.5 rounded-xl glass-input text-sm"
              />
            </div>
          </div>

          {(mode === 'login' || mode === 'register') && (
            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-3.5" />
                <input
                  id="auth-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 pl-10 pr-11 rounded-xl glass-input text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1.5 w-8 h-8 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {mode === 'register' && (
            <div className="space-y-2.5 pt-1 text-xs">
              <label htmlFor="auth-terms" className="flex items-center gap-2.5 cursor-pointer min-h-[32px]">
                <input
                  id="auth-terms"
                  name="termsAccepted"
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-950 text-blue-500"
                />
                <span>Accept Terms of Service (v2026.1) — Required</span>
              </label>
              <label htmlFor="auth-privacy" className="flex items-center gap-2.5 cursor-pointer min-h-[32px]">
                <input
                  id="auth-privacy"
                  name="privacyAccepted"
                  type="checkbox"
                  checked={privacyAccepted}
                  onChange={(e) => setPrivacyAccepted(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-950 text-blue-500"
                />
                <span>Accept Privacy Policy (v2026.1) — Required</span>
              </label>
              <label htmlFor="auth-ai-consent" className="flex items-center gap-2.5 cursor-pointer min-h-[32px]">
                <input
                  id="auth-ai-consent"
                  name="aiConsent"
                  type="checkbox"
                  checked={aiConsent}
                  onChange={(e) => setAiConsent(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-950 text-blue-500"
                />
                <span>Consent to AI Document Processing (v2026.1) (Optional)</span>
              </label>
              <label htmlFor="auth-marketing-consent" className="flex items-center gap-2.5 text-[var(--text-secondary)] cursor-pointer min-h-[32px]">
                <input
                  id="auth-marketing-consent"
                  name="marketingConsent"
                  type="checkbox"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-950 text-blue-500"
                />
                <span>Receive product updates (Optional)</span>
              </label>
            </div>
          )}

          {mode === 'reset' && resetRequested && (
            <>
              <div>
                <label htmlFor="auth-reset-token" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  Reset Token
                </label>
                <input
                  id="auth-reset-token"
                  name="resetToken"
                  type="text"
                  autoComplete="one-time-code"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste token from email"
                  className="w-full h-11 px-3.5 rounded-xl glass-input text-sm"
                />
              </div>
              <div>
                <label htmlFor="auth-new-password" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  New Password (min 8 chars)
                </label>
                <input
                  id="auth-new-password"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 px-3.5 rounded-xl glass-input text-sm"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[46px] rounded-xl glass-btn-primary text-sm flex items-center justify-center gap-2"
          >
            {mode === 'register' ? <UserPlus className="w-4 h-4" /> : <KeyRound className="w-4 h-4" />}
            {busy
              ? 'Authenticating...'
              : mode === 'login'
                ? adminMode
                  ? 'Sign In as Administrator'
                  : 'Sign In to AURON'
                : mode === 'register'
                  ? 'Create Shared Account'
                  : resetRequested
                    ? 'Confirm Password Reset'
                    : 'Send Reset Instructions'}
          </button>

          {googleEnabled && mode !== 'reset' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGoogleSignIn()}
              className="w-full min-h-[44px] rounded-xl glass-btn-secondary text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Mail className="w-4 h-4 text-sky-400" />
              <span>Continue with Google</span>
            </button>
          )}
        </form>

        <div className="flex items-center justify-center pt-1">
          <SoulframeMark size={14} showPrefix />
        </div>

        {/* Backend Environment Selector */}
        <div className="glass-card rounded-2xl p-3">
          <button
            type="button"
            onClick={() => setShowEnvConfig((v) => !v)}
            className="w-full min-h-[36px] flex items-center justify-between text-xs text-[var(--text-secondary)]"
          >
            <span className="flex items-center gap-2">
              <Server className="w-4 h-4 text-sky-400" />
              Backend: <strong className="uppercase text-[var(--text-primary)]">{selectedEnv}</strong>
            </span>
            <span className="text-sky-400 font-semibold">{showEnvConfig ? 'Hide' : 'Configure'}</span>
          </button>

          {showEnvConfig && (
            <div className="mt-3 space-y-2.5 pt-3 border-t border-white/10">
              <div className="grid grid-cols-3 gap-1.5">
                {(['production', 'staging', 'development'] as AppEnvironment[]).map((env) => (
                  <button
                    key={env}
                    type="button"
                    onClick={() => {
                      setSelectedEnv(env);
                      setCustomUrl(DEFAULT_URLS[env]);
                    }}
                    className={`min-h-[40px] py-2 rounded-xl text-[11px] font-semibold capitalize transition-all ${
                      selectedEnv === env ? 'glass-pill-active' : 'glass-pill'
                    }`}
                  >
                    {env}
                  </button>
                ))}
              </div>
              <div>
                <label htmlFor="auth-api-url" className="block text-[11px] text-[var(--text-secondary)] mb-1">
                  API Base URL
                </label>
                <input
                  id="auth-api-url"
                  name="apiUrl"
                  type="url"
                  autoComplete="url"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl glass-input text-xs font-mono-code"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleSaveEnv}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl glass-btn-secondary text-xs"
                >
                  Apply &amp; Test Connection
                </button>
                {healthText && <span className="text-[11px] text-emerald-400 font-medium">{healthText}</span>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
