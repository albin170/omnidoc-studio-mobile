import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LayoutSelectorCard } from '../components/LayoutSelectorCard';
import { MobileLayout } from '../components/MobileLayout';
import { DashboardScreen } from '../screens/DashboardScreen';
import {
  applyThemeMode,
  getStoredLayoutVariant,
  setStoredLayoutVariant,
} from '../theme/designTokens';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: {
      userId: 'user-1',
      orgId: 'org-1',
      email: 'layout@example.com',
      fullName: 'Layout Tester',
      role: 'user',
      planTier: 'pro',
    },
    entitlements: { plan_name: 'Pro', storage_quota_bytes: 1024 * 1024 * 1024 },
    uiConfig: null,
    isOnline: true,
  }),
}));

vi.mock('../services/apiClient', () => ({
  apiClient: {
    getUsage: vi.fn().mockResolvedValue({
      documents_count: 3,
      jobs_count: 2,
      storage_used_bytes: 4096,
      storage_quota_bytes: 1024 * 1024 * 1024,
      recent_jobs: [],
    }),
    listDocuments: vi.fn().mockResolvedValue([
      {
        id: 'd1',
        org_id: 'org-1',
        user_id: 'user-1',
        filename: 'Roadmap.pdf',
        file_size: 2048,
        mime_type: 'application/pdf',
        format_type: 'pdf',
        content_hash_sha256: 'abc',
        version: 1,
        created_at: '2026-12-26T00:00:00Z',
      },
    ]),
    listWorkspaces: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../services/offlineStore', () => ({
  offlineStore: {
    getCachedUsage: vi.fn().mockResolvedValue(null),
    getCachedDocuments: vi.fn().mockResolvedValue([]),
    getLastSyncTimestamp: vi.fn().mockResolvedValue(null),
    cacheUsage: vi.fn().mockResolvedValue(undefined),
    cacheDocuments: vi.fn().mockResolvedValue(undefined),
  },
}));

describe('Four Distinct Mobile UI Layouts & Theme Compatibility', () => {
  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.layout;
    delete document.documentElement.dataset.theme;
  });

  it('renders structurally distinct navigation shells for all 4 layouts', () => {
    const commonProps = {
      activeTab: 'dashboard' as const,
      subView: 'none' as const,
      title: 'OmniDoc Studio',
      isOnline: true,
      unreadNotifications: 0,
      toast: null,
      onDismissToast: vi.fn(),
      onSelectTab: vi.fn(),
      onBack: vi.fn(),
      onOpenNotifications: vi.fn(),
      children: <div>Main Content</div>,
    };

    const { container, rerender } = render(<MobileLayout {...commonProps} layoutVariant="minimal" />);
    expect(container.querySelector('[data-layout-shell="minimal"]')).toBeTruthy();

    rerender(<MobileLayout {...commonProps} layoutVariant="liquid_glass" />);
    expect(container.querySelector('[data-layout-shell="liquid_glass"]')).toBeTruthy();

    rerender(<MobileLayout {...commonProps} layoutVariant="professional" />);
    expect(container.querySelector('[data-layout-shell="professional"]')).toBeTruthy();
    expect(screen.getByLabelText('Workspace rail')).toBeTruthy();
    expect(screen.getByLabelText('Expand navigation rail')).toBeTruthy();

    rerender(<MobileLayout {...commonProps} layoutVariant="creative" />);
    expect(container.querySelector('[data-layout-shell="creative"]')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Open quick studio launcher'));
    expect(screen.getByRole('dialog', { name: 'Quick Studio Launcher' })).toBeTruthy();
  });

  it('renders distinct dashboard compositions per layout variant', () => {
    const dashProps = {
      unreadCount: 1,
      onNavigateTab: vi.fn(),
      onOpenSubView: vi.fn(),
      onQuickCameraScan: vi.fn(),
    };

    const { container, rerender } = render(<DashboardScreen {...dashProps} layoutVariant="minimal" />);
    expect(container.querySelector('[data-dashboard-layout="minimal"]')).toBeTruthy();

    rerender(<DashboardScreen {...dashProps} layoutVariant="professional" />);
    expect(container.querySelector('[data-dashboard-layout="professional"]')).toBeTruthy();
    expect(screen.getByText('Document Vault')).toBeTruthy();

    rerender(<DashboardScreen {...dashProps} layoutVariant="creative" />);
    expect(container.querySelector('[data-dashboard-layout="creative"]')).toBeTruthy();
    expect(screen.getByText('Latest Drops')).toBeTruthy();

    rerender(<DashboardScreen {...dashProps} layoutVariant="liquid_glass" />);
    expect(container.querySelector('[data-dashboard-layout="liquid_glass"]')).toBeTruthy();
  });

  it('persists layout switching in localStorage and coexists with light/dark theme modes', () => {
    const onToast = vi.fn();
    render(<LayoutSelectorCard onToast={onToast} />);

    fireEvent.click(screen.getByRole('radio', { name: /Professional/i }));
    expect(localStorage.getItem('omnidoc_mobile_layout_v1')).toBe('professional');
    expect(getStoredLayoutVariant()).toBe('professional');
    expect(document.documentElement.dataset.layout).toBe('professional');

    applyThemeMode('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.dataset.layout).toBe('professional');

    setStoredLayoutVariant('creative');
    applyThemeMode('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.layout).toBe('creative');
  });
});
