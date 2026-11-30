import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { MobileLayout } from './components/MobileLayout';
import { OmniDocLogo } from './components/OmniDocLogo';
import { AuthProvider, useAuth } from './context/AuthContext';
import { imagesToPdf } from './engines/pdfService';
import { AdminScreen } from './screens/AdminScreen';
import { AiAssistantScreen } from './screens/AiAssistantScreen';
import { AuthScreen } from './screens/AuthScreen';
import { ConversionStudioScreen } from './screens/ConversionStudioScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { LibraryScreen } from './screens/LibraryScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { OcrImageStudioScreen } from './screens/OcrImageStudioScreen';
import { PdfStudioScreen } from './screens/PdfStudioScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SheetsStudioScreen } from './screens/SheetsStudioScreen';
import { SlidesStudioScreen } from './screens/SlidesStudioScreen';
import { StudiosHubScreen } from './screens/StudiosHubScreen';
import { WordStudioScreen } from './screens/WordStudioScreen';
import { WorkspacesScreen } from './screens/WorkspacesScreen';
import { apiClient } from './services/apiClient';
import {
  applyDirectAppUpdate,
  checkForAppUpdate,
  confirmNativeBundleHealthy,
  DirectUpdateInfo,
  getCurrentAppBuild,
} from './services/appUpdateService';
import { captureDocumentPhoto, isNativePlatform, registerAppLifecycle } from './services/nativeBridge';
import { CloudProjectDetail, MobileSubView, MobileTab } from './types';

const TAB_TITLES: Record<MobileTab, string> = {
  dashboard: 'OmniDoc Studio',
  documents: 'Documents & Projects',
  tools: 'Document Studios',
  workspace: 'Team Workspaces',
  profile: 'Account & Profile',
};

const SUBVIEW_TITLES: Record<Exclude<MobileSubView, 'none'>, string> = {
  pdf_studio: 'PDF Studio',
  conversion_studio: 'Conversion Studio',
  word_studio: 'Word Studio',
  slides_studio: 'PowerPoint Slides',
  sheets_studio: 'Excel Sheets',
  ocr_studio: 'OCR & Image Studio',
  history: 'Document History',
  notifications: 'Notifications',
  settings: 'Account Settings',
  admin: 'Admin Console',
  ai_assistant: 'AI Assistant',
};

const ACTIVE_STUDIO_VIEWS = new Set<MobileSubView>([
  'pdf_studio',
  'conversion_studio',
  'word_studio',
  'slides_studio',
  'sheets_studio',
  'ocr_studio',
]);

const MobileShell: React.FC = () => {
  const { user, isAdmin, isBooting, isAuthenticated, isOnline, logout, pendingDeepLink, clearPendingDeepLink } =
    useAuth();
  const [activeTab, setActiveTab] = useState<MobileTab>('dashboard');
  const [subView, setSubView] = useState<MobileSubView>('none');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<{ type: 'info' | 'success' | 'error'; message: string } | null>(null);
  const [updateInfo, setUpdateInfo] = useState<DirectUpdateInfo | null>(null);
  const [dismissedUpdateId, setDismissedUpdateId] = useState<string | null>(null);
  const applyingUpdateRef = useRef(false);
  const subViewRef = useRef<MobileSubView>(subView);
  subViewRef.current = subView;

  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [convertFile, setConvertFile] = useState<File | null>(null);
  const [wordFile, setWordFile] = useState<File | null>(null);
  const [slidesFile, setSlidesFile] = useState<File | null>(null);
  const [sheetFile, setSheetFile] = useState<File | null>(null);

  const [wordProject, setWordProject] = useState<CloudProjectDetail | null>(null);
  const [slidesProject, setSlidesProject] = useState<CloudProjectDetail | null>(null);
  const [sheetProject, setSheetProject] = useState<CloudProjectDetail | null>(null);

  const drawerOpenRef = useRef(drawerOpen);
  drawerOpenRef.current = drawerOpen;

  const showToast = useCallback((type: 'info' | 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const handleApplyDirectUpdate = useCallback(
    async (info: DirectUpdateInfo) => {
      if (applyingUpdateRef.current) return;
      applyingUpdateRef.current = true;
      try {
        await applyDirectAppUpdate(info);
        if (info.deliveryMode === 'signed_apk_install') {
          showToast('info', `Opening verified v${info.latestVersion} APK installer download.`);
        }
      } catch (err: any) {
        showToast('error', err?.message || 'Failed to apply direct update');
      } finally {
        applyingUpdateRef.current = false;
      }
    },
    [showToast]
  );

  const refreshUpdateStatus = useCallback(async (): Promise<DirectUpdateInfo | null> => {
    try {
      const info = await checkForAppUpdate();
      setUpdateInfo(info);
      const isBundleOrPwa =
        info.deliveryMode === 'capacitor_ota_bundle' || info.deliveryMode === 'live_pwa_reload';
      if (info.updateAvailable && isBundleOrPwa && !ACTIVE_STUDIO_VIEWS.has(subViewRef.current)) {
        void handleApplyDirectUpdate(info);
      }
      return info;
    } catch {
      return null;
    }
  }, [handleApplyDirectUpdate]);

  useEffect(() => {
    if (isNativePlatform()) {
      StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
      SplashScreen.hide().catch(() => {});
      void confirmNativeBundleHealthy();
    }
    return registerAppLifecycle({
      onResume: () => {
        void refreshUpdateStatus();
      },
      onBackButton: () => {
        if (drawerOpenRef.current) {
          setDrawerOpen(false);
          return;
        }
        setSubView((prev) => {
          if (prev !== 'none') return 'none';
          setActiveTab((tab) => (tab !== 'dashboard' ? 'dashboard' : tab));
          return 'none';
        });
      },
    });
  }, [refreshUpdateStatus]);

  useEffect(() => {
    if (!isOnline) return;
    void refreshUpdateStatus();
    const interval = setInterval(() => {
      void refreshUpdateStatus();
    }, 180000);
    const onSwUpdateReady = () => {
      void refreshUpdateStatus().then((info) => {
        setUpdateInfo((prev) => {
          const current = getCurrentAppBuild();
          const base: DirectUpdateInfo = info ??
            prev ?? {
              currentVersion: current.version,
              currentVersionCode: current.versionCode,
              currentCommitSha: current.commitSha,
              latestVersion: current.version,
              latestVersionCode: current.versionCode,
              latestCommitSha: null,
              updateAvailable: true,
              deliveryMode: 'live_pwa_reload',
              checkedAt: new Date().toISOString(),
              releaseUrl: 'https://github.com/albin170/omnidoc-studio-mobile/releases',
              apkDownloadUrl: null,
              apkSha256: null,
              notes: 'New update ready to reload.',
            };
          return { ...base, updateAvailable: true };
        });
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshUpdateStatus();
      }
    };
    window.addEventListener('omnidoc:sw-update-ready', onSwUpdateReady);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      window.removeEventListener('omnidoc:sw-update-ready', onSwUpdateReady);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isOnline, refreshUpdateStatus]);

  useEffect(() => {
    if (!isAuthenticated || !isOnline) return;
    apiClient
      .listNotifications({ status: 'unread', limit: 1 })
      .then((res) => setUnreadCount(res.unread_count || 0))
      .catch(() => {});
  }, [isAuthenticated, isOnline]);

  // Handle verified HTTPS App Links and omnidoc:// deep links
  useEffect(() => {
    if (!isAuthenticated || !pendingDeepLink) return;

    const target = `${pendingDeepLink.host}${pendingDeepLink.path}`
      .replace(/^\/+|\/+$/g, '')
      .toLowerCase();
    const projectId = pendingDeepLink.params?.projectId || pendingDeepLink.params?.id;

    if ((target === 'project' || target === 'projects') && projectId && isOnline) {
      apiClient
        .getProject(projectId)
        .then((proj) => {
          if (proj.project_type === 'docx') {
            setWordFile(null);
            setWordProject(proj);
            setSubView('word_studio');
          } else if (proj.project_type === 'slides') {
            setSlidesFile(null);
            setSlidesProject(proj);
            setSubView('slides_studio');
          } else if (proj.project_type === 'sheets') {
            setSheetFile(null);
            setSheetProject(proj);
            setSubView('sheets_studio');
          } else {
            setSubView('none');
            setActiveTab('documents');
          }
        })
        .catch(() => {
          setSubView('none');
          setActiveTab('documents');
        });
      clearPendingDeepLink();
      return;
    }

    switch (target) {
      case 'home':
      case 'dashboard':
        setSubView('none');
        setActiveTab('dashboard');
        break;
      case 'docs':
      case 'library':
      case 'documents':
        setSubView('none');
        setActiveTab('documents');
        break;
      case 'tools':
      case 'studios':
      case 'studios_hub':
        setSubView('none');
        setActiveTab('tools');
        break;
      case 'workspace':
      case 'workspaces':
        setSubView('none');
        setActiveTab('workspace');
        break;
      case 'profile':
      case 'account':
        setSubView('none');
        setActiveTab('profile');
        break;
      case 'pdf':
      case 'pdf_studio':
        setSubView('pdf_studio');
        break;
      case 'convert':
      case 'conversion':
      case 'conversion_studio':
        setSubView('conversion_studio');
        break;
      case 'word':
      case 'word_studio':
        setSubView('word_studio');
        break;
      case 'slides':
      case 'slides_studio':
        setSubView('slides_studio');
        break;
      case 'sheets':
      case 'sheets_studio':
        setSubView('sheets_studio');
        break;
      case 'ocr':
      case 'ocr_studio':
        setSubView('ocr_studio');
        break;
      case 'history':
        setSubView('history');
        break;
      case 'notifications':
        setSubView('notifications');
        break;
      case 'settings':
        setSubView('settings');
        break;
      case 'admin':
        setSubView('admin');
        break;
      case 'ai':
      case 'ai_assistant':
        setSubView('ai_assistant');
        break;
      default:
        setSubView('none');
        setActiveTab('dashboard');
        break;
    }

    clearPendingDeepLink();
  }, [isAuthenticated, isOnline, pendingDeepLink, clearPendingDeepLink]);

  const handleQuickCameraScan = async () => {
    try {
      const photo = await captureDocumentPhoto('prompt');
      const pdfBytes = await imagesToPdf([{ bytes: photo.bytes, mimeType: photo.mimeType }]);
      const scannedFile = new File([pdfBytes as any], `scan_${Date.now()}.pdf`, { type: 'application/pdf' });
      setPdfFile(scannedFile);
      setSubView('pdf_studio');
      showToast('success', 'Scan converted to PDF in PDF Studio.');
    } catch (err: any) {
      if (!String(err?.message || '').toLowerCase().includes('cancel')) {
        showToast('error', err?.message || 'Camera scan failed');
      }
    }
  };

  if (isBooting) {
    return (
      <div className="h-full omnidoc-canvas flex flex-col items-center justify-center gap-3 text-[var(--text-secondary)]">
        <div className="p-3 rounded-2xl glass-liquid animate-pulse">
          <OmniDocLogo size={40} />
        </div>
        <p className="text-xs font-medium tracking-wide">Initializing Secure Vault...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthScreen />;
  }

  const title = subView !== 'none' ? SUBVIEW_TITLES[subView] : TAB_TITLES[activeTab];

  const renderContent = () => {
    if (subView === 'pdf_studio') {
      return <PdfStudioScreen initialFile={pdfFile} onToast={showToast} />;
    }
    if (subView === 'conversion_studio') {
      return <ConversionStudioScreen initialFile={convertFile} onToast={showToast} />;
    }
    if (subView === 'word_studio') {
      return <WordStudioScreen initialFile={wordFile} initialProject={wordProject} onToast={showToast} />;
    }
    if (subView === 'slides_studio') {
      return <SlidesStudioScreen initialFile={slidesFile} initialProject={slidesProject} onToast={showToast} />;
    }
    if (subView === 'sheets_studio') {
      return <SheetsStudioScreen initialFile={sheetFile} initialProject={sheetProject} onToast={showToast} />;
    }
    if (subView === 'ocr_studio') {
      return <OcrImageStudioScreen onToast={showToast} />;
    }
    if (subView === 'history') return <HistoryScreen onToast={showToast} />;
    if (subView === 'notifications') return <NotificationsScreen onUnreadChange={setUnreadCount} onToast={showToast} />;
    if (subView === 'settings') {
      return (
        <SettingsScreen
          updateInfo={updateInfo}
          onCheckForUpdate={refreshUpdateStatus}
          onApplyUpdate={handleApplyDirectUpdate}
          onToast={showToast}
        />
      );
    }
    if (subView === 'admin') return <AdminScreen onToast={showToast} />;
    if (subView === 'ai_assistant') return <AiAssistantScreen onToast={showToast} />;

    switch (activeTab) {
      case 'dashboard':
        return (
          <DashboardScreen
            unreadCount={unreadCount}
            onNavigateTab={(t) => {
              setSubView('none');
              setActiveTab(t);
            }}
            onOpenSubView={(v) => setSubView(v)}
            onQuickCameraScan={handleQuickCameraScan}
          />
        );
      case 'documents':
        return (
          <LibraryScreen
            onOpenInPdfStudio={(f) => {
              setPdfFile(f);
              setSubView('pdf_studio');
            }}
            onOpenInConversionStudio={(f) => {
              setConvertFile(f);
              setSubView('conversion_studio');
            }}
            onOpenInWordStudio={(f) => {
              setWordProject(null);
              setWordFile(f);
              setSubView('word_studio');
            }}
            onOpenInSlidesStudio={(f) => {
              setSlidesProject(null);
              setSlidesFile(f);
              setSubView('slides_studio');
            }}
            onOpenInSheetsStudio={(f) => {
              setSheetProject(null);
              setSheetFile(f);
              setSubView('sheets_studio');
            }}
            onOpenProjectInWordStudio={(proj) => {
              setWordFile(null);
              setWordProject(proj);
              setSubView('word_studio');
            }}
            onOpenProjectInSlidesStudio={(proj) => {
              setSlidesFile(null);
              setSlidesProject(proj);
              setSubView('slides_studio');
            }}
            onOpenProjectInSheetsStudio={(proj) => {
              setSheetFile(null);
              setSheetProject(proj);
              setSubView('sheets_studio');
            }}
            onToast={showToast}
          />
        );
      case 'tools':
        return (
          <StudiosHubScreen
            onNavigateTab={(t) => {
              setSubView('none');
              setActiveTab(t);
            }}
            onOpenSubView={(v) => setSubView(v)}
            onQuickCameraScan={handleQuickCameraScan}
          />
        );
      case 'workspace':
        return <WorkspacesScreen onToast={showToast} />;
      case 'profile':
        return (
          <ProfileScreen
            unreadCount={unreadCount}
            onNavigateTab={(t) => {
              setSubView('none');
              setActiveTab(t);
            }}
            onOpenSubView={(v) => setSubView(v)}
            onToast={showToast}
          />
        );
    }
  };

  const updateBannerId = updateInfo
    ? `${updateInfo.latestVersion}:${updateInfo.latestCommitSha || updateInfo.latestVersionCode || ''}`
    : null;
  const visibleUpdateBanner =
    updateInfo?.updateAvailable && updateBannerId && dismissedUpdateId !== updateBannerId
      ? updateInfo
      : null;

  return (
    <MobileLayout
      activeTab={activeTab}
      subView={subView}
      title={title}
      isOnline={isOnline}
      unreadNotifications={unreadCount}
      toast={toast}
      updateBanner={visibleUpdateBanner}
      onApplyUpdate={() => {
        if (visibleUpdateBanner) {
          void handleApplyDirectUpdate(visibleUpdateBanner);
        }
      }}
      onDismissUpdate={() => {
        if (updateBannerId) {
          setDismissedUpdateId(updateBannerId);
        }
      }}
      drawerOpen={drawerOpen}
      onDrawerOpenChange={setDrawerOpen}
      userSummary={{
        fullName: user?.fullName,
        email: user?.email,
        role: user?.role,
        planTier: user?.planTier,
      }}
      isAdmin={isAdmin}
      onDismissToast={() => setToast(null)}
      onSelectTab={(t) => {
        setSubView('none');
        setActiveTab(t);
      }}
      onOpenSubView={(v) => setSubView(v)}
      onLogout={() => {
        void logout();
      }}
      onBack={() => setSubView('none')}
      onOpenNotifications={() => setSubView('notifications')}
    >
      {renderContent()}
    </MobileLayout>
  );
};

export function App() {
  return (
    <AuthProvider>
      <MobileShell />
    </AuthProvider>
  );
}

export default App;
