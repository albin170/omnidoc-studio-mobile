import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Bell,
  CheckCheck,
  Mail,
  Megaphone,
  MessageSquarePlus,
  RefreshCw,
  Reply,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/apiClient';
import { DirectMessageItem, NotificationItem } from '../types';

export const NotificationsScreen: React.FC<{
  onUnreadChange: (count: number) => void;
  onToast: (type: 'info' | 'success' | 'error', message: string) => void;
}> = ({ onUnreadChange, onToast }) => {
  const { isOnline } = useAuth();
  const [section, setSection] = useState<'notifications' | 'inbox' | 'support'>('notifications');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [inbox, setInbox] = useState<DirectMessageItem[]>([]);
  const [supportThread, setSupportThread] = useState<DirectMessageItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<NotificationItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const loadNotifications = useCallback(async () => {
    if (!isOnline) return;
    setLoading(true);
    try {
      const [notifRes, annRes] = await Promise.all([
        apiClient.listNotifications({ status: filter, limit: 50 }),
        apiClient.getActiveAnnouncements().catch(() => ({ items: [] })),
      ]);
      setItems(notifRes.items);
      onUnreadChange(notifRes.unread_count);
      setAnnouncements(annRes.items || []);
    } catch (err: any) {
      onToast('error', err?.message || 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, [filter, isOnline, onToast, onUnreadChange]);

  const loadInbox = useCallback(async () => {
    if (!isOnline) return;
    setLoading(true);
    try {
      const res = await apiClient.getInbox();
      const rows = Array.isArray(res) ? res : Array.isArray((res as any)?.items) ? (res as any).items : [];
      setInbox(rows as DirectMessageItem[]);
    } catch (err: any) {
      onToast('error', err?.message || 'Failed to load inbox');
    } finally {
      setLoading(false);
    }
  }, [isOnline, onToast]);

  const loadSupportThread = useCallback(async () => {
    if (!isOnline) return;
    setLoading(true);
    try {
      const res = await apiClient.getSupportThread();
      const rows = Array.isArray(res) ? res : Array.isArray(res?.items) ? res.items : Array.isArray(res?.messages) ? res.messages : [];
      setSupportThread(rows as DirectMessageItem[]);
    } catch {
      setSupportThread([]);
    } finally {
      setLoading(false);
    }
  }, [isOnline]);

  useEffect(() => {
    if (section === 'notifications') void loadNotifications();
    else if (section === 'inbox') void loadInbox();
    else void loadSupportThread();
  }, [section, loadNotifications, loadInbox, loadSupportThread]);

  const handleMarkAllRead = async () => {
    try {
      await apiClient.markAllNotificationsRead();
      onUnreadChange(0);
      await loadNotifications();
      onToast('success', 'All notifications marked as read.');
    } catch (err: any) {
      onToast('error', err?.message || 'Action failed');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient.deleteNotification(deleteTarget.id);
      setDeleteTarget(null);
      await loadNotifications();
      onToast('success', 'Notification deleted.');
    } catch (err: any) {
      onToast('error', err?.message || 'Delete failed');
    } finally {
      setDeleting(false);
    }
  };

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) return;
    try {
      await apiClient.sendSupportMessage(subject.trim(), body.trim());
      setSubject('');
      setBody('');
      onToast('success', 'Support message sent to administrator.');
      await loadSupportThread();
    } catch (err: any) {
      onToast('error', err?.message || 'Could not send message');
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl glass-card text-xs font-semibold">
        {(
          [
            ['notifications', 'Alerts'],
            ['inbox', 'Inbox'],
            ['support', 'Support'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`py-2 rounded-lg ${section === id ? 'glass-btn-primary' : 'text-[var(--text-secondary)]'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {section === 'notifications' && (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="grid grid-cols-2 gap-1 flex-1 glass-card p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`py-2 rounded-lg text-xs font-semibold ${filter === 'all' ? 'bg-sky-600 text-white' : 'text-[var(--text-secondary)]'}`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`py-2 rounded-lg text-xs font-semibold ${filter === 'unread' ? 'bg-sky-600 text-white' : 'text-[var(--text-secondary)]'}`}
              >
                Unread
              </button>
            </div>
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="h-10 px-3 rounded-xl glass-card text-xs font-medium flex items-center gap-1"
            >
              <CheckCheck className="w-4 h-4 text-emerald-400" /> Read All
            </button>
            <button
              type="button"
              onClick={loadNotifications}
              aria-label="Refresh notifications"
              className="w-10 h-10 rounded-xl glass-card flex items-center justify-center"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {announcements.map((a) => (
            <div key={a.id} className="glass-liquid rounded-2xl p-3.5 space-y-1 border border-sky-500/35">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                  <Megaphone className="w-4 h-4" /> {a.title}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await apiClient.dismissAnnouncement(a.id);
                    setAnnouncements((prev) => prev.filter((x) => x.id !== a.id));
                  }}
                  className="text-[11px] text-[var(--text-secondary)]"
                >
                  Dismiss
                </button>
              </div>
              <p className="text-xs">{a.body}</p>
            </div>
          ))}

          <div className="space-y-2">
            {items.length === 0 ? (
              <div className="glass-card rounded-2xl p-6 text-center text-xs text-[var(--text-secondary)]">
                <Bell className="w-6 h-6 mx-auto mb-2 text-[var(--text-muted)]" />
                {isOnline ? 'No notifications in this view.' : 'Connect to the internet to load notifications.'}
              </div>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  onClick={async () => {
                    if (!n.is_read) {
                      await apiClient.markNotificationRead(n.id);
                      await loadNotifications();
                    }
                  }}
                  className={`rounded-2xl p-3.5 glass-card border space-y-1 cursor-pointer ${
                    n.is_read ? 'border-[var(--glass-border)]' : 'border-sky-500/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold">{n.title}</p>
                    <button
                      type="button"
                      aria-label={`Delete notification ${n.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(n);
                      }}
                      className="text-[var(--text-muted)] hover:text-rose-400 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{n.body}</p>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    {n.category} · {new Date(n.created_at).toLocaleString()}
                  </p>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {section === 'inbox' && (
        <div className="space-y-2.5">
          {inbox.length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-center text-xs text-[var(--text-secondary)]">
              <Mail className="w-6 h-6 mx-auto mb-2 text-[var(--text-muted)]" />
              {isOnline ? 'Your direct message inbox is empty.' : 'Connect to view direct messages.'}
            </div>
          ) : (
            inbox.map((m) => (
              <div key={m.id} className="glass-card rounded-2xl p-3.5 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold truncate">{m.subject}</p>
                    <p className="text-[10px] text-[var(--text-muted)]">
                      {m.sender_name || m.sender_email || 'Administrator'} · {new Date(m.created_at).toLocaleString()}
                    </p>
                  </div>
                  {!m.is_read && <span className="px-2 py-0.5 rounded-full glass-pill-active text-[9px] font-bold">NEW</span>}
                </div>
                <p className="text-[var(--text-secondary)] whitespace-pre-wrap">{m.body}</p>
                <div className="flex items-center gap-2 pt-1">
                  {!m.is_read && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiClient.markMessageRead(m.id);
                        await loadInbox();
                      }}
                      className="px-2.5 py-1 rounded-lg glass-crystal text-[11px] font-semibold"
                    >
                      Mark Read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTargetId(replyTargetId === m.id ? null : m.id);
                      setReplyBody('');
                    }}
                    className="px-2.5 py-1 rounded-lg glass-crystal text-[11px] font-semibold flex items-center gap-1 text-sky-400"
                  >
                    <Reply className="w-3 h-3" /> Reply
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiClient.archiveMessage(m.id);
                      onToast('success', 'Message archived.');
                      await loadInbox();
                    }}
                    className="px-2.5 py-1 rounded-lg glass-crystal text-[11px] font-semibold flex items-center gap-1 text-[var(--text-secondary)]"
                  >
                    <Archive className="w-3 h-3" /> Archive
                  </button>
                </div>
                {replyTargetId === m.id && (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={replyBody}
                      onChange={(e) => setReplyBody(e.target.value)}
                      placeholder="Write a reply..."
                      className="flex-1 h-9 px-3 rounded-xl glass-crystal text-xs"
                    />
                    <button
                      type="button"
                      disabled={!replyBody.trim()}
                      onClick={async () => {
                        try {
                          await apiClient.replyToMessage(m.id, replyBody.trim());
                          setReplyTargetId(null);
                          setReplyBody('');
                          onToast('success', 'Reply sent.');
                          await loadInbox();
                        } catch (err: any) {
                          onToast('error', err?.message || 'Reply failed.');
                        }
                      }}
                      className="px-3 h-9 rounded-xl glass-btn-primary text-xs font-semibold disabled:opacity-50"
                    >
                      Send
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {section === 'support' && (
        <div className="space-y-3">
          {supportThread.length > 0 && (
            <div className="space-y-2">
              {supportThread.map((msg) => (
                <div key={msg.id} className="glass-card rounded-2xl p-3.5 text-xs space-y-1">
                  <p className="font-bold">{msg.subject}</p>
                  <p className="text-[var(--text-secondary)] whitespace-pre-wrap">{msg.body}</p>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    {msg.sender_name || msg.sender_email || 'You'} · {new Date(msg.created_at).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}

          {isOnline ? (
            <form onSubmit={handleSupportSubmit} className="glass-card rounded-2xl p-3.5 space-y-2.5">
              <h4 className="text-xs font-semibold flex items-center gap-1.5">
                <MessageSquarePlus className="w-4 h-4 text-sky-400" /> Message Administrator
              </h4>
              <div>
                <label htmlFor="support-subject" className="sr-only">
                  Support subject
                </label>
                <input
                  id="support-subject"
                  name="supportSubject"
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject"
                  className="w-full h-10 px-3 rounded-xl glass-crystal text-xs"
                />
              </div>
              <div>
                <label htmlFor="support-body" className="sr-only">
                  Support message body
                </label>
                <textarea
                  id="support-body"
                  name="supportBody"
                  rows={2}
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Describe your request..."
                  className="w-full p-3 rounded-xl glass-crystal text-xs"
                />
              </div>
              <button type="submit" className="w-full h-10 rounded-xl glass-btn-primary text-xs font-semibold">
                Send Support Message
              </button>
            </form>
          ) : (
            <div className="glass-card rounded-2xl p-5 text-center text-xs text-[var(--text-secondary)]">
              Connect to send a support message.
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Notification?"
        message={deleteTarget ? `Remove "${deleteTarget.title}" from your notification inbox?` : ''}
        confirmLabel="Delete"
        danger
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
};
