import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CommandPaletteModal } from '../components/CommandPaletteModal';
import { AdminScreen } from '../screens/AdminScreen';
import { IntelligenceHubScreen } from '../screens/IntelligenceHubScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { computeLineDiff, formatFilenameCase, OmniToolsScreen, parseCsvRows } from '../screens/OmniToolsScreen';
import { PlansScreen } from '../screens/PlansScreen';
import { TemplatesHubScreen } from '../screens/TemplatesHubScreen';
import { WorkflowStudioScreen } from '../screens/WorkflowStudioScreen';

const mockApi = vi.hoisted(() => ({
  listTemplates: vi.fn().mockResolvedValue([]),
  listProjects: vi.fn().mockResolvedValue([
    {
      id: 'p1',
      org_id: 'o1',
      owner_user_id: 'u1',
      title: 'Duplicate Doc',
      project_type: 'docx',
      version: 1,
      size_bytes: 2048,
      content_hash_sha256: 'abc',
      tags: ['work'],
      is_deleted: false,
      created_at: '2027-01-01T00:00:00Z',
      updated_at: '2027-01-01T00:00:00Z',
    },
    {
      id: 'p2',
      org_id: 'o1',
      owner_user_id: 'u1',
      title: 'Duplicate Doc',
      project_type: 'docx',
      version: 1,
      size_bytes: 2048,
      content_hash_sha256: 'abc',
      tags: [],
      is_deleted: false,
      created_at: '2027-01-01T00:00:00Z',
      updated_at: '2027-01-01T01:00:00Z',
    },
  ]),
  listDocuments: vi.fn().mockResolvedValue([
    {
      id: 'd1',
      org_id: 'o1',
      user_id: 'u1',
      filename: 'empty.pdf',
      file_size: 0,
      mime_type: 'application/pdf',
      format_type: 'pdf',
      content_hash_sha256: 'def',
      version: 1,
      created_at: '2027-01-01T00:00:00Z',
    },
  ]),
  deleteProject: vi.fn().mockResolvedValue({}),
  listWorkflows: vi.fn().mockResolvedValue([]),
  saveWorkflow: vi.fn().mockResolvedValue({}),
  getUsage: vi.fn().mockResolvedValue({
    storage_used_bytes: 1024,
    storage_quota_bytes: 1048576,
    documents_count: 1,
    jobs_count: 0,
    recent_jobs: [],
  }),
  getPublishedPlans: vi.fn().mockResolvedValue([
    {
      slug: 'pro',
      name: 'Pro Studio',
      description: 'Full document suite',
      monthly_price_cents: 1200,
      annual_price_cents: 11520,
      storage_quota_bytes: 1073741824,
      monthly_processing_quota: 500,
      ocr_quota: 200,
      ai_processing_quota: 300,
      features: ['pdf_tools', 'ocr_engine'],
    },
  ]),
  listNotifications: vi.fn().mockResolvedValue({ items: [], total: 0, unread_count: 0, page: 1, limit: 50 }),
  getActiveAnnouncements: vi.fn().mockResolvedValue({ items: [] }),
  getInbox: vi.fn().mockResolvedValue({
    items: [
      {
        id: 'm1',
        sender_name: 'Admin',
        subject: 'Welcome Notice',
        body: 'Hello from admin',
        is_read: false,
        created_at: '2027-01-01T00:00:00Z',
      },
    ],
    total: 1,
  }),
  replyToMessage: vi.fn().mockResolvedValue({}),
  archiveMessage: vi.fn().mockResolvedValue({}),
  markMessageRead: vi.fn().mockResolvedValue({}),
  getSupportThread: vi.fn().mockResolvedValue([]),
  sendSupportMessage: vi.fn().mockResolvedValue({}),
  verifyAdminSession: vi.fn().mockResolvedValue({ email: 'admin@omnidoc.test' }),
  getAdminTelemetry: vi.fn().mockResolvedValue({
    total_users: 3,
    active_users: 3,
    total_documents: 5,
    total_storage_bytes: 10240,
    total_jobs: 2,
    failed_jobs: 0,
    environment: 'production',
  }),
  getAdminUsers: vi.fn().mockResolvedValue([
    { id: 'u1', email: 'alice@test.com', full_name: 'Alice', role: 'user', plan_tier: 'free', is_active: true, documents_count: 1 },
  ]),
  getAdminUiConfig: vi.fn().mockResolvedValue({ announcement_banner: '', maintenance_mode: false }),
  getAdminAuditLogs: vi.fn().mockResolvedValue([]),
  listAdminPlans: vi.fn().mockResolvedValue([]),
  getAdminFeatures: vi.fn().mockResolvedValue([{ key: 'ocr_engine', name: 'OCR Engine' }]),
  getAdminAnnouncements: vi.fn().mockResolvedValue({
    items: [{ id: 'a1', title: 'Maintenance Window', body: 'Sunday 2 AM UTC', created_at: '2027-01-01T00:00:00Z' }],
    total: 1,
  }),
  createAnnouncement: vi.fn().mockResolvedValue({}),
  archiveAnnouncement: vi.fn().mockResolvedValue({}),
  getAdminMessageHistory: vi.fn().mockResolvedValue({ items: [], total: 0 }),
  sendDirectMessage: vi.fn().mockResolvedValue({}),
}));

vi.mock('../services/apiClient', () => ({
  apiClient: mockApi,
  ApiError: class ApiError extends Error {
    status: number;
    constructor(msg: string, status = 0) {
      super(msg);
      this.status = status;
    }
  },
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      userId: 'u1',
      orgId: 'o1',
      email: 'admin@omnidoc.test',
      fullName: 'Admin Tester',
      role: 'admin',
      planTier: 'free',
    },
    entitlements: {
      plan_name: 'Free',
      plan_slug: 'free',
      storage_quota_bytes: 1048576,
      enabled_features: ['pdf_tools'],
      disabled_features: [],
    },
    isAdmin: true,
    isOnline: true,
  }),
}));

vi.mock('../services/offlineStore', () => ({
  offlineStore: {
    getCachedDocuments: vi.fn().mockResolvedValue([]),
  },
}));

describe('Web-to-Mobile Feature Parity Modules', () => {
  it('computes filename casing, CSV rows, and line diffs cleanly', () => {
    expect(formatFilenameCase('My Final Report 2027.pdf', 'kebab')).toBe('my-final-report-2027.pdf');
    expect(formatFilenameCase('My Final Report.pdf', 'snake')).toBe('my_final_report.pdf');
    expect(formatFilenameCase('hello world.txt', 'camel')).toBe('helloWorld.txt');
    expect(parseCsvRows('A,B\n1,2')).toEqual([['A', 'B'], ['1', '2']]);
    expect(computeLineDiff('same\nold', 'same\nnew')).toEqual([
      { type: 'same', text: 'same' },
      { type: 'remove', text: 'old' },
      { type: 'add', text: 'new' },
    ]);
  });

  it('switches across OmniToolsScreen utilities', () => {
    render(<OmniToolsScreen />);
    expect(screen.getByText(/AURON Utility Tools/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /JSON/i }));
    expect(screen.getByText('Valid JSON')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /CSV/i }));
    expect(screen.getByText('Alice')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Text Assist/i }));
    expect(screen.getByText(/Local heuristic analysis/i)).toBeTruthy();
  });

  it('filters and selects templates in TemplatesHubScreen', () => {
    const onSelect = vi.fn();
    render(<TemplatesHubScreen onSelectTemplate={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: 'Presentations' }));
    expect(screen.getByText(/Startup Investor Pitch Deck/i)).toBeTruthy();
    expect(screen.queryByText(/Executive Business Proposal/i)).toBeNull();
    fireEvent.click(screen.getByText(/Startup Investor Pitch Deck/i));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0].targetWorkspace).toBe('slides');
  });

  it('detects health warnings and duplicate projects in IntelligenceHubScreen', async () => {
    render(<IntelligenceHubScreen onOpenSubView={vi.fn()} onToast={vi.fn()} />);
    await waitFor(() => expect(screen.getByText(/Duplicates \(1\)/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Health Check/i }));
    expect(screen.getByText(/Empty file \(0 bytes\)/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Duplicates \(1\)/i }));
    expect(screen.getByText(/Duplicate Doc \(2 copies/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Formulas/i }));
    expect(screen.getByText('=SUM(A1:A10)')).toBeTruthy();
  });

  it('renders WorkflowStudioScreen presets and stages', () => {
    render(<WorkflowStudioScreen onToast={vi.fn()} />);
    expect(screen.getByText(/Automated Processing Studio/i)).toBeTruthy();
    expect(screen.getByText(/1\. Detect Format/i)).toBeTruthy();
    expect(screen.getByText(/5\. Issue Receipt/i)).toBeTruthy();
  });

  it('renders admin policy notice when plan module disabled and published plans when enabled', async () => {
    const { rerender } = render(<PlansScreen userPlanModuleEnabled={false} onToast={vi.fn()} />);
    expect(screen.getByText(/Plan Management Managed by Admin/i)).toBeTruthy();

    rerender(<PlansScreen userPlanModuleEnabled={true} onToast={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('Pro Studio')).toBeTruthy());
  });

  it('filters and navigates via CommandPaletteModal', () => {
    const onOpenSubView = vi.fn();
    const onClose = vi.fn();
    render(
      <CommandPaletteModal
        open
        isAdmin
        onClose={onClose}
        onNavigateTab={vi.fn()}
        onOpenSubView={onOpenSubView}
      />
    );
    const input = screen.getByPlaceholderText(/Jump to studio/i);
    fireEvent.change(input, { target: { value: 'AI PDF' } });
    fireEvent.click(screen.getByText('AI PDF Studio'));
    expect(onOpenSubView).toHaveBeenCalledWith('ai_pdf_studio');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('loads Direct Inbox and sends reply in NotificationsScreen', async () => {
    render(<NotificationsScreen onUnreadChange={vi.fn()} onToast={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Inbox' }));
    await waitFor(() => expect(screen.getByText('Welcome Notice')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Reply/i }));
    fireEvent.change(screen.getByPlaceholderText(/Write a reply/i), { target: { value: 'Thanks!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(mockApi.replyToMessage).toHaveBeenCalledWith('m1', 'Thanks!'));
  });

  it('renders AdminScreen Notices and Inbox tabs', async () => {
    render(<AdminScreen onToast={vi.fn()} />);
    await waitFor(() => expect(screen.getByText(/Server-verified session/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('tab', { name: /Notices/i }));
    await waitFor(() => expect(screen.getByText('Maintenance Window')).toBeTruthy());
    fireEvent.click(screen.getByRole('tab', { name: /Inbox/i }));
    await waitFor(() => expect(screen.getByText(/Send Direct Message/i)).toBeTruthy());
  });
});
