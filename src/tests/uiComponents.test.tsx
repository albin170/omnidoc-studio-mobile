import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { MobileLayout } from '../components/MobileLayout';
import { AdminScreen } from '../screens/AdminScreen';
import { AuthScreen } from '../screens/AuthScreen';
import { LibraryScreen } from '../screens/LibraryScreen';
import { WorkspacesScreen } from '../screens/WorkspacesScreen';
import { apiClient, ApiError } from '../services/apiClient';
import { AuthSessionMeta } from '../types';

const mockUseAuth = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

function makeUser(role: AuthSessionMeta['role']): AuthSessionMeta {
  return {
    userId: 'user-1',
    orgId: 'org-1',
    email: 'tester@omnidoc.local',
    fullName: 'Test User',
    role,
    planTier: 'pro',
    issuedAt: Date.now(),
    expiresAt: Date.now() + 3600_000,
  };
}

describe('Mobile React UI Components & Security Guards', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockUseAuth.mockReturnValue({
      isBooting: false,
      isAuthenticated: true,
      isOnline: true,
      user: makeUser('user'),
      entitlements: null,
      uiConfig: null,
      sessionNotice: null,
      isAdmin: false,
      pendingDeepLink: null,
      clearPendingDeepLink: vi.fn(),
      clearSessionNotice: vi.fn(),
      login: vi.fn().mockResolvedValue(undefined),
      register: vi.fn().mockResolvedValue(undefined),
      logout: vi.fn().mockResolvedValue(undefined),
      refreshSession: vi.fn().mockResolvedValue(undefined),
      updateLocalUser: vi.fn().mockResolvedValue(undefined),
    });
  });

  it('renders AuthScreen modes, admin toggle, and submits login credentials cleanly', async () => {
    const loginMock = vi.fn().mockResolvedValue(undefined);
    const clearNoticeMock = vi.fn();
    mockUseAuth.mockReturnValue({
      login: loginMock,
      register: vi.fn().mockResolvedValue(undefined),
      sessionNotice: null,
      clearSessionNotice: clearNoticeMock,
    });

    render(<AuthScreen />);

    expect(screen.getByRole('heading', { name: /OmniDoc Studio/i })).toBeTruthy();

    // Switch to Register tab and confirm consent checkboxes appear
    fireEvent.click(screen.getByRole('tab', { name: 'Register' }));
    expect(screen.getByLabelText(/Accept Terms of Service/i)).toBeTruthy();

    // Switch back to Sign In and toggle Admin Portal Sign-In
    fireEvent.click(screen.getByRole('tab', { name: 'Sign In' }));
    const adminSwitch = screen.getByRole('switch', { name: /Toggle admin login mode/i });
    fireEvent.click(adminSwitch);
    expect(adminSwitch.getAttribute('aria-checked')).toBe('true');

    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'admin@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'SecretPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign In as Administrator/i }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith('admin@example.com', 'SecretPass123!', true);
    });
  });

  it('invokes Google OAuth with mobile callback URI when Google sign-in button is clicked', async () => {
    vi.spyOn(apiClient, 'getGoogleAuthStatus').mockResolvedValueOnce({ enabled: true });
    const startSpy = vi.spyOn(apiClient, 'startGoogleOAuth').mockResolvedValueOnce({
      authorization_url: 'https://accounts.google.com/o/oauth2/v2/auth?state=test',
    });
    const assignMock = vi.fn();
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, origin: 'https://omnidoc-studio-mobile.vercel.app', assign: assignMock },
    });

    mockUseAuth.mockReturnValue({
      login: vi.fn(),
      register: vi.fn(),
      sessionNotice: null,
      clearSessionNotice: vi.fn(),
    });

    render(<AuthScreen />);
    const googleBtn = await screen.findByRole('button', { name: /Continue with Google/i });
    fireEvent.click(googleBtn);

    await waitFor(() => {
      expect(startSpy).toHaveBeenCalledWith('user', 'https://omnidoc-studio-mobile.vercel.app/mobile/auth/callback');
      expect(assignMock).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?state=test');
    });

    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  });

  it('renders ConfirmDialog with accessibility attributes and handles confirm, cancel, and Escape key', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    const { rerender } = render(
      <ConfirmDialog
        open
        title="Delete Document"
        message="This action permanently deletes the document."
        confirmLabel="Delete"
        danger
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    const dialog = screen.getByRole('alertdialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(screen.getByText('Delete Document')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);

    rerender(
      <ConfirmDialog
        open={false}
        title="Hidden"
        message="Should not render"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('renders MobileLayout 5-tab navigation (Dashboard, Documents, Tools, Workspace, Profile), drawer, and back callbacks', () => {
    const onSelectTab = vi.fn();
    const onOpenSubView = vi.fn();
    const onBack = vi.fn();
    const onOpenNotifications = vi.fn();

    const { rerender } = render(
      <MobileLayout
        activeTab="documents"
        subView="none"
        title="Documents & Projects"
        isOnline
        unreadNotifications={3}
        toast={null}
        onDismissToast={vi.fn()}
        onSelectTab={onSelectTab}
        onOpenSubView={onOpenSubView}
        onBack={onBack}
        onOpenNotifications={onOpenNotifications}
      >
        <div>Vault Files</div>
      </MobileLayout>
    );

    const nav = screen.getByRole('navigation', { name: 'Primary navigation' });
    const navButtons = nav.querySelectorAll('button');
    expect(navButtons).toHaveLength(5);
    expect(Array.from(navButtons).map((b) => b.textContent?.trim())).toEqual([
      'Dashboard',
      'Documents',
      'Tools',
      'Workspace',
      'Profile',
    ]);

    expect(screen.getByRole('button', { name: 'Documents' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByRole('button', { name: 'Tools' }));
    expect(onSelectTab).toHaveBeenCalledWith('tools');

    fireEvent.click(screen.getByRole('button', { name: /Notifications \(3 unread\)/i }));
    expect(onOpenNotifications).toHaveBeenCalledTimes(1);

    // Open slide-over navigation drawer and open PDF Studio
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(screen.getByRole('dialog', { name: 'Navigation menu' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'PDF Studio' }));
    expect(onOpenSubView).toHaveBeenCalledWith('pdf_studio');

    rerender(
      <MobileLayout
        activeTab="profile"
        subView="settings"
        title="Account Settings"
        isOnline={false}
        unreadNotifications={0}
        toast={null}
        onDismissToast={vi.fn()}
        onSelectTab={onSelectTab}
        onOpenSubView={onOpenSubView}
        onBack={onBack}
        onOpenNotifications={onOpenNotifications}
      >
        <div>Settings Body</div>
      </MobileLayout>
    );

    expect(screen.getByText('Offline')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Go back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('blocks standard users on AdminScreen with 403 Forbidden guard and avoids admin API calls', async () => {
    const telSpy = vi.spyOn(apiClient, 'getAdminTelemetry');
    const onToast = vi.fn();

    const { rerender } = render(<AdminScreen onToast={onToast} />);
    expect(screen.getByText(/403 Forbidden/i)).toBeTruthy();
    expect(telSpy).not.toHaveBeenCalled();

    // Verify admin user renders live telemetry cleanly
    mockUseAuth.mockReturnValue({
      isBooting: false,
      isAuthenticated: true,
      isOnline: true,
      user: makeUser('admin'),
      isAdmin: true,
    });
    telSpy.mockResolvedValue({
      total_users: 12,
      active_users: 10,
      total_documents: 45,
      total_storage_bytes: 1048576,
      total_jobs: 9,
      failed_jobs: 0,
      environment: 'production',
    });
    vi.spyOn(apiClient, 'verifyAdminSession').mockResolvedValue({
      id: 'user-1',
      email: 'admin@omnidoc.local',
      role: 'admin',
    });
    vi.spyOn(apiClient, 'getAdminUsers').mockResolvedValue([]);
    vi.spyOn(apiClient, 'getAdminUiConfig').mockResolvedValue({ announcement_banner: '', maintenance_mode: false });
    vi.spyOn(apiClient, 'getAdminAuditLogs').mockResolvedValue([]);
    vi.spyOn(apiClient, 'listAdminPlans').mockResolvedValue([]);
    vi.spyOn(apiClient, 'listAdminMobileReleases').mockResolvedValue([]);
    vi.spyOn(apiClient, 'listAdminMobileReleaseEvents').mockResolvedValue([]);

    rerender(<AdminScreen onToast={onToast} />);
    await waitFor(() => {
      expect(screen.getByText(/Platform Telemetry/i)).toBeTruthy();
      expect(screen.getByText('45')).toBeTruthy();
    });

    // Switch to Mobile Releases tab inside server-verified admin console
    fireEvent.click(screen.getByRole('tab', { name: /Mobile Releases/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Create Draft Release' })).toBeTruthy();
    });

    // Backend 403 from /admin/me must block even if frontend role claims admin
    vi.spyOn(apiClient, 'verifyAdminSession').mockRejectedValueOnce(new ApiError('Forbidden', 403));
    rerender(<AdminScreen key="denied-check" onToast={onToast} />);
    await waitFor(() => {
      expect(screen.getByText(/403 Forbidden/i)).toBeTruthy();
    });
  });

  it('renders WorkspacesScreen with invitations, shared docs, and member role permissions', async () => {
    const onToast = vi.fn();
    vi.spyOn(apiClient, 'listWorkspaces').mockResolvedValue([
      {
        id: 'ws-1',
        org_id: 'org-1',
        owner_id: 'user-1',
        name: 'Legal Review',
        description: 'Contract reviews',
        my_role: 'viewer',
        member_count: 2,
        unread_message_count: 0,
        created_at: new Date().toISOString(),
      },
    ]);
    vi.spyOn(apiClient, 'listMyInvitations').mockResolvedValue([]);
    vi.spyOn(apiClient, 'listDocuments').mockResolvedValue([]);
    vi.spyOn(apiClient, 'listWorkspaceMembers').mockResolvedValue([
      {
        id: 'm-1',
        user_id: 'user-1',
        email: 'tester@omnidoc.local',
        full_name: 'Test User',
        role: 'viewer',
        joined_at: new Date().toISOString(),
      },
    ]);
    vi.spyOn(apiClient, 'listWorkspaceDocuments').mockResolvedValue([
      {
        id: 'sd-1',
        workspace_id: 'ws-1',
        document_id: 'doc-1',
        filename: 'MSA_Draft.pdf',
        file_format: 'pdf',
        file_size: 2048,
        permission: 'view',
        created_at: new Date().toISOString(),
      },
    ]);
    vi.spyOn(apiClient, 'listWorkspaceMessages').mockResolvedValue([]);
    vi.spyOn(apiClient, 'markWorkspaceMessagesRead').mockResolvedValue({ status: 'ok' });

    render(<WorkspacesScreen onToast={onToast} />);
    await waitFor(() => {
      expect(screen.getByText('Legal Review (viewer)')).toBeTruthy();
      expect(screen.getByText('MSA_Draft.pdf')).toBeTruthy();
    });
    // Viewer role must not render Share or Unshare buttons
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Unshare/i })).toBeNull();
  });

  it('renders LibraryScreen sort, grid/list toggle, inline rename, and multi-select actions', async () => {
    const onToast = vi.fn();
    vi.spyOn(apiClient, 'listDocuments').mockResolvedValue([
      {
        id: 'd-1',
        org_id: 'org-1',
        user_id: 'user-1',
        filename: 'Zebra.pdf',
        file_size: 2048,
        mime_type: 'application/pdf',
        format_type: 'pdf',
        content_hash_sha256: 'hash1',
        version: 1,
        created_at: '2026-11-28T10:00:00Z',
      },
      {
        id: 'd-2',
        org_id: 'org-1',
        user_id: 'user-1',
        filename: 'Alpha.docx',
        file_size: 4096,
        mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        format_type: 'docx',
        content_hash_sha256: 'hash2',
        version: 1,
        created_at: '2026-11-29T10:00:00Z',
      },
    ]);
    vi.spyOn(apiClient, 'listProjects').mockResolvedValue([]);
    const renameSpy = vi.spyOn(apiClient, 'renameDocument').mockResolvedValue({
      id: 'd-1',
      org_id: 'org-1',
      user_id: 'user-1',
      filename: 'Renamed_Zebra.pdf',
      file_size: 2048,
      mime_type: 'application/pdf',
      format_type: 'pdf',
      content_hash_sha256: 'hash1',
      version: 1,
      created_at: '2026-11-28T10:00:00Z',
    });

    render(
      <LibraryScreen
        onOpenInPdfStudio={vi.fn()}
        onOpenInConversionStudio={vi.fn()}
        onOpenInWordStudio={vi.fn()}
        onOpenInSlidesStudio={vi.fn()}
        onOpenInSheetsStudio={vi.fn()}
        onOpenProjectInWordStudio={vi.fn()}
        onOpenProjectInSlidesStudio={vi.fn()}
        onOpenProjectInSheetsStudio={vi.fn()}
        onToast={onToast}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Alpha.docx')).toBeTruthy();
      expect(screen.getByText('Zebra.pdf')).toBeTruthy();
    });

    // Grid toggle & sort control
    fireEvent.click(screen.getByRole('button', { name: 'Grid view' }));
    expect(screen.getByRole('button', { name: 'Grid view' }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.change(screen.getByLabelText('Sort documents by'), { target: { value: 'name_asc' } });

    // Inline document rename
    fireEvent.click(screen.getByRole('button', { name: 'Rename Zebra.pdf' }));
    fireEvent.change(screen.getByLabelText('Rename Zebra.pdf'), { target: { value: 'Renamed_Zebra.pdf' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save document name' }));

    await waitFor(() => {
      expect(renameSpy).toHaveBeenCalledWith('d-1', 'Renamed_Zebra.pdf');
      expect(screen.getByText('Renamed_Zebra.pdf')).toBeTruthy();
    });

    // Multi-selection mode
    fireEvent.click(screen.getByRole('button', { name: /Select/i }));
    fireEvent.click(screen.getByText('Alpha.docx'));
    expect(screen.getByText('1 selected')).toBeTruthy();
  });
});
