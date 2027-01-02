import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  CreditCard,
  Mail,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { MobileReleaseManagerSection } from '../components/MobileReleaseManagerSection';
import { useAuth } from '../context/AuthContext';
import { formatFileSize } from '../engines/formatDetector';
import { apiClient, ApiError } from '../services/apiClient';
import {
  AdminAnnouncementItem,
  AdminFeatureFlagItem,
  DirectMessageItem,
  UserEntitlements,
} from '../types';

export const AdminScreen: React.FC<{ onToast: (type: 'info' | 'success' | 'error', message: string) => void }> = ({
  onToast,
}) => {
  const { isAdmin, isOnline } = useAuth();
  const [serverDenied, setServerDenied] = useState(false);
  const [verifiedAdminEmail, setVerifiedAdminEmail] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [features, setFeatures] = useState<AdminFeatureFlagItem[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<AdminAnnouncementItem[]>([]);
  const [messageHistory, setMessageHistory] = useState<DirectMessageItem[]>([]);
  const [search, setSearch] = useState('');
  const [banner, setBanner] = useState('');
  const [maintenance, setMaintenance] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeAdminTab, setActiveAdminTab] = useState<'overview' | 'announcements' | 'messages' | 'releases'>(
    'overview'
  );
  const [suspendTarget, setSuspendTarget] = useState<any | null>(null);
  const [suspending, setSuspending] = useState(false);
  const [inspectingUser, setInspectingUser] = useState<any | null>(null);
  const [inspectedEntitlements, setInspectedEntitlements] = useState<UserEntitlements | null>(null);

  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState('user');
  const [newUserPlan, setNewUserPlan] = useState('free');

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annSeverity, setAnnSeverity] = useState('info');

  const [msgRecipientId, setMsgRecipientId] = useState('');
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');

  const loadAdminData = useCallback(async () => {
    if (!isAdmin || !isOnline) return;
    setLoading(true);
    try {
      const adminProfile = await apiClient.verifyAdminSession();
      setVerifiedAdminEmail(adminProfile?.email || null);
      setServerDenied(false);

      const [tel, usr, cfg, audit, planList, featList] = await Promise.all([
        apiClient.getAdminTelemetry(),
        apiClient.getAdminUsers(search),
        apiClient.getAdminUiConfig().catch(() => null),
        apiClient.getAdminAuditLogs(20).catch(() => []),
        apiClient.listAdminPlans().catch(() => []),
        typeof apiClient.getAdminFeatures === 'function'
          ? apiClient.getAdminFeatures().catch(() => [])
          : Promise.resolve([]),
      ]);
      setTelemetry(tel);
      setUsers(usr);
      if (usr[0]) setMsgRecipientId((prev) => prev || usr[0].id);
      setLogs(audit);
      setPlans(planList);
      setFeatures(featList as AdminFeatureFlagItem[]);
      if (cfg) {
        setBanner(cfg.announcement_banner || '');
        setMaintenance(Boolean(cfg.maintenance_mode));
      }
    } catch (err: any) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setServerDenied(true);
        return;
      }
      onToast('error', err?.message || 'Failed to load admin telemetry');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isOnline, onToast, search]);

  const loadAnnouncements = useCallback(async () => {
    if (!isAdmin || !isOnline) return;
    try {
      const res = await apiClient.getAdminAnnouncements({ include_archived: false, limit: 30 });
      setAnnouncements((res.items || []) as AdminAnnouncementItem[]);
    } catch {
      setAnnouncements([]);
    }
  }, [isAdmin, isOnline]);

  const loadMessageHistory = useCallback(async () => {
    if (!isAdmin || !isOnline) return;
    try {
      const res = await apiClient.getAdminMessageHistory({ limit: 30 });
      setMessageHistory((res.items || []) as DirectMessageItem[]);
    } catch {
      setMessageHistory([]);
    }
  }, [isAdmin, isOnline]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  useEffect(() => {
    if (activeAdminTab === 'announcements') void loadAnnouncements();
    else if (activeAdminTab === 'messages') void loadMessageHistory();
  }, [activeAdminTab, loadAnnouncements, loadMessageHistory]);

  const handleConfirmSuspend = async () => {
    if (!suspendTarget) return;
    setSuspending(true);
    try {
      await apiClient.suspendUser(suspendTarget.id, 'Suspended from mobile admin console');
      onToast('success', `Suspended ${suspendTarget.email}.`);
      setSuspendTarget(null);
      await loadAdminData();
    } catch (err: any) {
      onToast('error', err?.message || 'Failed to suspend user');
    } finally {
      setSuspending(false);
    }
  };

  if (!isAdmin || serverDenied) {
    return (
      <div className="bg-rose-950/50 border border-rose-500/40 rounded-2xl p-6 text-center space-y-2">
        <ShieldAlert className="w-10 h-10 mx-auto text-rose-400" />
        <p className="text-sm font-bold text-rose-200">403 Forbidden — Administrator Privileges Required</p>
        <p className="text-xs text-rose-300/80">
          This route is restricted to server-verified administrator and superadministrator accounts (/admin/me).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <div
        className="grid grid-cols-4 gap-1 bg-slate-900 border border-slate-800 rounded-xl p-1"
        role="tablist"
        aria-label="Admin console sections"
      >
        {(
          [
            ['overview', 'Users', 'Telemetry & Users', Activity],
            ['announcements', 'Notices', 'Notices & Announcements', Megaphone],
            ['messages', 'Inbox', 'Inbox & Messages', Mail],
            ['releases', 'Releases', 'Mobile Releases', Smartphone],
          ] as const
        ).map(([id, label, ariaLabel, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-label={ariaLabel}
            aria-selected={activeAdminTab === id}
            onClick={() => setActiveAdminTab(id)}
            className={`min-h-[38px] rounded-lg text-[10px] font-semibold flex flex-col items-center justify-center gap-0.5 ${
              activeAdminTab === id ? 'bg-amber-600 text-white' : 'text-slate-300'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {activeAdminTab === 'releases' ? (
        <MobileReleaseManagerSection onToast={onToast} />
      ) : activeAdminTab === 'announcements' ? (
        <div className="space-y-3">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!annTitle.trim() || !annBody.trim()) return;
              try {
                await apiClient.createAnnouncement({
                  title: annTitle.trim(),
                  body: annBody.trim(),
                  severity: annSeverity,
                });
                setAnnTitle('');
                setAnnBody('');
                onToast('success', 'Announcement published.');
                await loadAnnouncements();
              } catch (err: any) {
                onToast('error', err?.message || 'Failed to publish announcement');
              }
            }}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-2.5"
          >
            <h3 className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <Megaphone className="w-4 h-4" /> Publish Announcement
            </h3>
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Announcement title"
              className="w-full h-10 px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100"
            />
            <textarea
              rows={2}
              required
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder="Announcement message..."
              className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100"
            />
            <div className="flex gap-2">
              <select
                value={annSeverity}
                onChange={(e) => setAnnSeverity(e.target.value)}
                className="h-9 px-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100"
              >
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </select>
              <button type="submit" className="flex-1 h-9 rounded-xl bg-amber-600 text-xs font-semibold text-white">
                Publish
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {announcements.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-center text-xs text-slate-400">
                No active announcements.
              </div>
            ) : (
              announcements.map((a) => (
                <div key={a.id} className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-1 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-slate-100">{a.title}</p>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiClient.archiveAnnouncement(a.id);
                          onToast('info', 'Announcement archived.');
                          await loadAnnouncements();
                        } catch (err: any) {
                          onToast('error', err?.message || 'Archive failed');
                        }
                      }}
                      aria-label={`Archive ${a.title}`}
                      className="px-2 py-1 rounded bg-slate-800 text-slate-300 text-[10px] flex items-center gap-1"
                    >
                      <Archive className="w-3 h-3" /> Archive
                    </button>
                  </div>
                  <p className="text-slate-300">{a.body}</p>
                </div>
              ))
            )}
          </div>
        </div>
      ) : activeAdminTab === 'messages' ? (
        <div className="space-y-3">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!msgRecipientId || !msgSubject.trim() || !msgBody.trim()) return;
              try {
                await apiClient.sendDirectMessage({
                  recipient_id: msgRecipientId,
                  subject: msgSubject.trim(),
                  body: msgBody.trim(),
                });
                setMsgSubject('');
                setMsgBody('');
                onToast('success', 'Direct message sent.');
                await loadMessageHistory();
              } catch (err: any) {
                onToast('error', err?.message || 'Send failed');
              }
            }}
            className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-2.5"
          >
            <h3 className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
              <Send className="w-4 h-4" /> Send Direct Message
            </h3>
            <select
              aria-label="Recipient user"
              value={msgRecipientId}
              onChange={(e) => setMsgRecipientId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name || u.email} ({u.email})
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={msgSubject}
              onChange={(e) => setMsgSubject(e.target.value)}
              placeholder="Message subject"
              className="w-full h-10 px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100"
            />
            <textarea
              rows={2}
              required
              value={msgBody}
              onChange={(e) => setMsgBody(e.target.value)}
              placeholder="Write direct message..."
              className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100"
            />
            <button type="submit" className="w-full h-9 rounded-xl bg-sky-600 text-xs font-semibold text-white">
              Send Message
            </button>
          </form>

          <div className="space-y-2">
            {messageHistory.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-center text-xs text-slate-400">
                No sent messages recorded.
              </div>
            ) : (
              messageHistory.map((m) => (
                <div key={m.id} className="bg-slate-900 border border-slate-800 rounded-xl p-3 text-xs space-y-1">
                  <p className="font-bold text-slate-100">{m.subject}</p>
                  <p className="text-[10px] text-slate-400">
                    To: {m.recipient_email || m.recipient_user_id} · {new Date(m.created_at).toLocaleString()}
                  </p>
                  <p className="text-slate-300">{m.body}</p>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2 text-amber-300">
                <Activity className="w-4 h-4" /> Platform Telemetry
              </h2>
              {verifiedAdminEmail && (
                <p className="text-[10px] text-emerald-400">Server-verified session: {verifiedAdminEmail}</p>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowCreateUser((v) => !v)}
                className="h-9 px-2.5 rounded-xl bg-sky-600/25 border border-sky-500/40 text-sky-200 text-[11px] font-semibold flex items-center gap-1"
              >
                <UserPlus className="w-3.5 h-3.5" /> New User
              </button>
              <button
                type="button"
                onClick={loadAdminData}
                aria-label="Refresh admin telemetry"
                className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-200"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {showCreateUser && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiClient.createAdminUser({
                    email: newUserEmail.trim(),
                    full_name: newUserName.trim(),
                    password: newUserPassword,
                    role: newUserRole,
                    plan_tier: newUserPlan,
                  });
                  setNewUserEmail('');
                  setNewUserName('');
                  setNewUserPassword('');
                  setShowCreateUser(false);
                  onToast('success', 'User created successfully.');
                  await loadAdminData();
                } catch (err: any) {
                  onToast('error', err?.message || 'User creation failed');
                }
              }}
              className="bg-slate-900 border border-sky-500/40 rounded-2xl p-3.5 space-y-2 text-xs"
            >
              <p className="font-bold text-sky-300 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" /> Create Organization User
              </p>
              <input
                type="text"
                required
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                placeholder="Full name"
                className="w-full h-9 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
              />
              <input
                type="email"
                required
                value={newUserEmail}
                onChange={(e) => setNewUserEmail(e.target.value)}
                placeholder="Email address"
                className="w-full h-9 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newUserPassword}
                onChange={(e) => setNewUserPassword(e.target.value)}
                placeholder="Initial password (min 8 chars)"
                className="w-full h-9 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value)}
                  className="h-9 px-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
                >
                  <option value="user">user</option>
                  <option value="staff">staff</option>
                  <option value="auditor">auditor</option>
                  <option value="admin">admin</option>
                </select>
                <select
                  value={newUserPlan}
                  onChange={(e) => setNewUserPlan(e.target.value)}
                  className="h-9 px-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-100"
                >
                  <option value="free">free</option>
                  <option value="starter">starter</option>
                  <option value="pro">pro</option>
                  <option value="enterprise">enterprise</option>
                </select>
              </div>
              <button type="submit" className="w-full h-9 rounded-xl bg-sky-600 text-white font-semibold">
                Create User
              </button>
            </form>
          )}

          {telemetry && (
            <div className="grid grid-cols-2 gap-2.5 text-center">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3">
                <p className="text-lg font-bold text-slate-100">{telemetry.total_users}</p>
                <p className="text-[11px] text-slate-400">Users ({telemetry.active_users} active)</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3">
                <p className="text-lg font-bold text-slate-100">{telemetry.total_documents}</p>
                <p className="text-[11px] text-slate-400">{formatFileSize(telemetry.total_storage_bytes)}</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3">
                <p className="text-lg font-bold text-slate-100">{telemetry.total_jobs}</p>
                <p className="text-[11px] text-slate-400">Jobs ({telemetry.failed_jobs} failed)</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3">
                <p className="text-lg font-bold uppercase text-cyan-300">{telemetry.environment}</p>
                <p className="text-[11px] text-slate-400">Backend Env</p>
              </div>
            </div>
          )}

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-300">Global Announcement &amp; Maintenance</h3>
            <input
              id="admin-banner"
              name="announcementBanner"
              type="text"
              value={banner}
              onChange={(e) => setBanner(e.target.value)}
              placeholder="System-wide banner text"
              className="w-full h-10 px-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100"
            />
            <label htmlFor="admin-maintenance" className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
              <span>Maintenance Mode</span>
              <input
                id="admin-maintenance"
                name="maintenanceMode"
                type="checkbox"
                checked={maintenance}
                onChange={(e) => setMaintenance(e.target.checked)}
              />
            </label>
            <button
              type="button"
              onClick={async () => {
                try {
                  await apiClient.updateAdminUiConfig({ announcement_banner: banner, maintenance_mode: maintenance });
                  onToast('success', 'Global UI configuration updated.');
                } catch (err: any) {
                  onToast('error', err?.message || 'Update failed');
                }
              }}
              className="w-full h-10 rounded-xl bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white"
            >
              Publish System Config
            </button>
          </div>

          {plans.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-2">
              <h3 className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-cyan-400" /> Subscription Plans ({plans.length})
              </h3>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {plans.map((p) => (
                  <div key={p.id || p.slug} className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 shrink-0 text-[11px]">
                    <p className="font-semibold text-slate-100">{p.name}</p>
                    <p className="text-slate-400 uppercase font-mono">{p.slug}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                id="admin-user-search"
                name="userSearch"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter users by email..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-100"
              />
            </div>

            {users.map((u) => (
              <div key={u.id} className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-100 truncate">{u.email}</p>
                    <p className="text-[11px] text-slate-400">
                      {u.role} · {u.plan_tier} · {u.documents_count} docs
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const ent = await apiClient.getAdminUserEntitlements(u.id);
                          setInspectingUser(u);
                          setInspectedEntitlements(ent);
                        } catch (err: any) {
                          onToast('error', err?.message || 'Failed to load entitlements');
                        }
                      }}
                      className="px-2 py-1.5 rounded-lg bg-slate-800 text-cyan-300 text-[11px]"
                    >
                      Entitlements
                    </button>
                    {u.is_active ? (
                      <button
                        type="button"
                        onClick={() => setSuspendTarget(u)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 text-[11px] flex items-center gap-1"
                      >
                        <UserX className="w-3.5 h-3.5" /> Suspend
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiClient.reactivateUser(u.id);
                            onToast('success', `Reactivated ${u.email}.`);
                            await loadAdminData();
                          } catch (err: any) {
                            onToast('error', err?.message || 'Failed to reactivate user');
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 text-[11px] flex items-center gap-1"
                      >
                        <UserCheck className="w-3.5 h-3.5" /> Activate
                      </button>
                    )}
                  </div>
                </div>

                {u.org_id && (
                  <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-slate-800/70">
                    <span className="text-slate-400">Org Subscription Tier:</span>
                    <select
                      aria-label={`Subscription tier for ${u.email}`}
                      defaultValue={u.plan_tier || 'free'}
                      onChange={async (e) => {
                        try {
                          await apiClient.updateOrgSubscription(u.org_id, e.target.value);
                          onToast('success', `Updated org plan tier to ${e.target.value}.`);
                          await loadAdminData();
                        } catch (err: any) {
                          onToast('error', err?.message || 'Subscription update failed');
                        }
                      }}
                      className="h-7 px-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 uppercase text-[10px]"
                    >
                      <option value="free">free</option>
                      <option value="starter">starter</option>
                      <option value="pro">pro</option>
                      <option value="enterprise">enterprise</option>
                    </select>
                  </div>
                )}
              </div>
            ))}
          </div>

          {inspectingUser && inspectedEntitlements && (
            <div className="bg-slate-900 border border-cyan-500/40 rounded-2xl p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-cyan-200 truncate">Entitlements: {inspectingUser.email}</h3>
                <button
                  type="button"
                  onClick={() => {
                    setInspectingUser(null);
                    setInspectedEntitlements(null);
                  }}
                  className="text-slate-400 hover:text-white text-[11px]"
                >
                  Close
                </button>
              </div>
              <p className="text-slate-300">
                Plan: <strong>{inspectedEntitlements.plan_name}</strong> · Storage:{' '}
                {formatFileSize(inspectedEntitlements.storage_quota_bytes)} · Max File:{' '}
                {formatFileSize(inspectedEntitlements.max_file_size_bytes)}
              </p>

              <div className="space-y-1.5 max-h-52 overflow-y-auto">
                {(features.length > 0
                  ? features
                  : [
                      { key: 'pdf_tools', name: 'PDF Tools' },
                      { key: 'docx_studio', name: 'Word Studio' },
                      { key: 'sheet_studio', name: 'Excel Sheets' },
                      { key: 'slide_studio', name: 'PowerPoint Slides' },
                      { key: 'conversion_hub', name: 'Conversion Hub' },
                      { key: 'ocr_engine', name: 'OCR Engine' },
                      { key: 'workflows', name: 'Workflows' },
                      { key: 'autonomous_agent', name: 'Autonomous Agent' },
                    ]
                ).map((feat) => {
                  const key = feat.key;
                  const enabled = (inspectedEntitlements.enabled_features || []).includes(key);
                  return (
                    <label
                      key={key}
                      className="flex items-center justify-between p-2 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer"
                    >
                      <span className="truncate">{feat.name || key}</span>
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={async (e) => {
                          const nextVal = e.target.checked;
                          try {
                            const updated = await apiClient.updateAdminUserEntitlements(inspectingUser.id, {
                              feature_overrides: [{ feature_key: key, is_enabled: nextVal }],
                              admin_notes: `Toggled ${key}=${nextVal} from mobile admin console`,
                            });
                            if (updated?.entitlements) {
                              setInspectedEntitlements(updated.entitlements);
                            }
                            onToast('success', `${feat.name || key} ${nextVal ? 'enabled' : 'disabled'}.`);
                          } catch (err: any) {
                            onToast('error', err?.message || 'Failed to update entitlement');
                          }
                        }}
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 space-y-2">
            <h3 className="text-xs font-semibold text-slate-300">Recent Audit Logs</h3>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {logs.map((ev, idx) => (
                <div key={ev.id || idx} className="text-[11px] border-b border-slate-800/70 pb-1.5">
                  <span className="font-mono text-cyan-300">{ev.action}</span> ·{' '}
                  <span className="text-slate-400">{ev.target_type}</span>
                </div>
              ))}
            </div>
          </div>

          <ConfirmDialog
            open={Boolean(suspendTarget)}
            title="Suspend User Account?"
            message={
              suspendTarget
                ? `Suspend ${suspendTarget.email}? They will immediately lose access to the AURON backend until reactivated.`
                : ''
            }
            confirmLabel="Suspend User"
            danger
            busy={suspending}
            onConfirm={handleConfirmSuspend}
            onCancel={() => !suspending && setSuspendTarget(null)}
          />
        </>
      )}
    </div>
  );
};
