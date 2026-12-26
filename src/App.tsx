import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  CalendarClock,
  Check,
  ClipboardList,
  Database,
  Flag,
  Heart,
  LayoutDashboard,
  Library,
  Loader2,
  Menu,
  Music,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { StudyProvider, useStudy } from './context/StudyContext';
import {
  AppView,
  ChapterSectionTab,
  PaperKey,
  SubjectId,
} from './types/study';
import {
  formatDhakaClock,
  formatDhakaFullDate,
} from './utils/time';
import { DashboardView } from './components/dashboard/DashboardView';
import { SubjectsView } from './components/subjects/SubjectsView';
import { SubjectDetailView } from './components/subjects/SubjectDetailView';
import { ChapterWorkspaceView } from './components/chapter/ChapterWorkspaceView';
import { TopicWorkspaceView } from './components/topics/TopicWorkspaceView';
import { SmartPlannerView } from './components/planner/SmartPlannerView';
import { Endgame50View } from './components/endgame/Endgame50View';
import { WifeyView } from './components/wifey/WifeyView';
import { RevisionsView } from './components/revisions/RevisionsView';
import { ActiveRecallView } from './components/recall/ActiveRecallView';
import { ExamView } from './components/exam/ExamView';
import { StudyAnalyticsView } from './components/analytics/StudyAnalyticsView';
import { ResourcesView } from './components/resources/ResourcesView';
import { StudyMusicView } from './components/music/StudyMusicView';
import { AchievementsView } from './components/achievements/AchievementsView';
import { DataManagementView } from './components/data/DataManagementView';
import { SettingsBackupView } from './components/settings/SettingsBackupView';
import { GlobalSearchModal } from './components/search/GlobalSearchModal';
import { QuickCaptureModal } from './components/capture/QuickCaptureModal';
import { NotificationCenterPopover } from './components/notifications/NotificationCenterPopover';
import { ToastContainer } from './components/ui/ToastContainer';
import { ConfirmModal } from './components/ui/ConfirmModal';
import { CelebrationModal } from './components/rewards/CelebrationModal';

interface NavItem {
  id: AppView;
  label: string;
  icon: React.FC<{ className?: string }>;
  badge?: number;
  fillIconWhenActive?: boolean;
}

const SIDEBAR_STORAGE_KEY = 'orca_sidebar_collapsed';

const AppShell: React.FC = () => {
  const {
    loading,
    error,
    now,
    chapters,
    topics,
    setPomodoroLinkedChapter,
    setPomodoroLinkedTopic,
    todayKey,
    revisions,
    saveState,
    retryPendingSaves,
    flushPendingSaves,
  } = useStudy();

  const [view, setView] = useState<AppView>('dashboard');
  const [selectedSubject, setSelectedSubject] = useState<SubjectId>('physics');
  const [selectedPaper, setSelectedPaper] = useState<PaperKey | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [chapterInitialTab, setChapterInitialTab] = useState<ChapterSectionTab>('topics');
  const [wifeyInitialTab, setWifeyInitialTab] = useState<'routines' | 'timer'>('routines');
  const [dataSettingsTab, setDataSettingsTab] = useState<'settings' | 'data'>('data');
  const [recallPreselect, setRecallPreselect] = useState<{
    subjectId?: SubjectId;
    chapterId?: string;
    topicId?: string | null;
  } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // ignore storage error
      }
      return next;
    });
  };

  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setCaptureOpen(false);
        setNotificationsOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const dueOrOverdueCount = revisions.filter(
    (r) => r.status === 'pending' && r.scheduledDateKey <= todayKey
  ).length;

  const navigateToSubject = (subjectId: SubjectId, paperKey?: PaperKey) => {
    void flushPendingSaves();
    setSelectedSubject(subjectId);
    setSelectedPaper(paperKey ?? null);
    setView('subject_detail');
    setMobileMenuOpen(false);
  };

  const navigateToChapter = (chapterId: string, tab: ChapterSectionTab = 'topics') => {
    void flushPendingSaves();
    const ch = chapters.find((c) => c.id === chapterId);
    if (ch) {
      setSelectedSubject(ch.subjectId);
      setSelectedPaper(ch.paperKey);
    }
    setSelectedChapterId(chapterId);
    setChapterInitialTab(tab);
    setView('chapter_workspace');
    setMobileMenuOpen(false);
  };

  const navigateToTopic = (topicId: string) => {
    void flushPendingSaves();
    const t = topics.find((item) => item.id === topicId);
    if (t) {
      setSelectedSubject(t.subjectId);
      setSelectedPaper(t.paperKey);
      setSelectedChapterId(t.chapterId);
    }
    setSelectedTopicId(topicId);
    setView('topic_workspace');
    setMobileMenuOpen(false);
  };

  const handleNavigateView = (nextView: AppView) => {
    void flushPendingSaves();
    if (nextView === 'pomodoro') {
      setWifeyInitialTab('timer');
      setView('wifey');
    } else if (nextView === 'wifey') {
      setWifeyInitialTab('routines');
      setView('wifey');
    } else if (nextView === 'settings') {
      setDataSettingsTab('settings');
      setView('data_management');
    } else if (nextView === 'data_management') {
      setDataSettingsTab('data');
      setView('data_management');
    } else {
      setView(nextView);
    }
    setMobileMenuOpen(false);
  };

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'subjects', label: 'Subjects', icon: BookOpen },
    { id: 'planner', label: 'Smart Planner', icon: CalendarClock },
    { id: 'endgame', label: '50 Day Endgame', icon: Flag },
    { id: 'wifey', label: 'WIFEY', icon: Heart, fillIconWhenActive: true },
    {
      id: 'revisions',
      label: 'Revision',
      icon: RotateCw,
      badge: dueOrOverdueCount > 0 ? dueOrOverdueCount : undefined,
    },
    { id: 'exam', label: 'Exam', icon: ClipboardList },
    { id: 'analytics', label: 'Analysis', icon: BarChart3 },
    { id: 'resources', label: 'Resources', icon: Library },
    { id: 'study_music', label: 'Study Music', icon: Music },
    { id: 'achievements', label: 'Achievements', icon: Award },
    { id: 'data_management', label: 'Data & Health Settings', icon: Database },
  ];

  const isNavActive = (itemView: AppView) => {
    if (
      itemView === 'subjects' &&
      (view === 'subject_detail' || view === 'chapter_workspace' || view === 'topic_workspace')
    ) {
      return true;
    }
    if (itemView === 'wifey' && (view === 'wifey' || view === 'pomodoro')) return true;
    if (itemView === 'data_management' && (view === 'data_management' || view === 'settings')) {
      return true;
    }
    return view === itemView;
  };

  const clockStr = formatDhakaClock(now);
  const dateStr = formatDhakaFullDate(now);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#000000] p-6">
        <div className="space-y-3 text-center">
          <div className="text-3xl font-extrabold tracking-widest text-[#B4D580]">ORCA</div>
          <p className="text-sm text-[#98A6A2]">Loading your academic workspace...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#000000] p-6">
        <div className="max-w-md space-y-3 rounded-3xl border border-red-500/30 bg-[#0D1311] p-6 text-center">
          <h1 className="text-lg font-bold text-[#F3F6F4]">Storage Unavailable</h1>
          <p className="text-sm text-[#98A6A2]">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#000000] text-[#F3F6F4] lg:flex-row">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        className={`hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:flex-col border-r border-[#1A2421] bg-[#0B0F0E] transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-20' : 'lg:w-72'
        }`}
      >
        {/* Top Brand + Prominent Collapse / Expand Button */}
        <div
          className={`flex items-center border-b border-[#1A2421] py-4 ${
            sidebarCollapsed ? 'flex-col gap-3 px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => handleNavigateView('dashboard')}
            className={`flex items-center gap-3 ${sidebarCollapsed ? 'justify-center' : 'min-w-0'}`}
            title="ORCA"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#B4D580] text-sm font-black tracking-tight text-[#000000]">
              OR
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0 text-left">
                <div className="text-lg font-extrabold tracking-wide text-[#F3F6F4]">ORCA</div>
                <div className="truncate text-[10px] font-medium uppercase tracking-widest text-[#98A6A2]">
                  Academic Platform
                </div>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#26342F] bg-[#121917] text-[#B4D580] transition-colors hover:border-[#B4D580] hover:bg-[#B4D580] hover:text-[#000000]"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-5 w-5" />
            ) : (
              <PanelLeftClose className="h-5 w-5" />
            )}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Main Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigateView(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`flex w-full items-center rounded-full transition-colors ${
                  sidebarCollapsed
                    ? 'justify-center p-3'
                    : 'justify-between gap-3 px-4 py-2.5 text-[13px]'
                } ${
                  active
                    ? 'bg-[#B4D580] font-bold text-[#000000]'
                    : 'font-medium text-[#A9B7B2] hover:bg-[#141D1A] hover:text-[#F3F6F4]'
                }`}
              >
                <span className={`flex items-center ${sidebarCollapsed ? '' : 'min-w-0 gap-3'}`}>
                  <Icon
                    className={`h-4.5 w-4.5 shrink-0 ${
                      active && item.fillIconWhenActive ? 'fill-[#000000]' : ''
                    }`}
                  />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!sidebarCollapsed && item.badge !== undefined && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                      active ? 'bg-[#000000] text-[#B4D580]' : 'bg-[#0B2E33] text-[#B4D580]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Search Button */}
        <div className="border-t border-[#1A2421] p-3">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            title="Global Search (Ctrl+K)"
            className={`flex w-full items-center rounded-2xl border border-[#22302B] bg-[#121917] text-xs font-medium text-[#98A6A2] transition-colors hover:border-[#B4D580] hover:text-[#F3F6F4] ${
              sidebarCollapsed ? 'justify-center p-3' : 'justify-between gap-2 px-3.5 py-2.5'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Search className="h-4 w-4 text-[#B4D580]" />
              {!sidebarCollapsed && <span>Search</span>}
            </span>
            {!sidebarCollapsed && <span className="font-mono text-[10px] opacity-70">Ctrl+K</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Out Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/75" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-[#1A2421] bg-[#0B0F0E]">
            <div className="flex items-center justify-between border-b border-[#1A2421] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#B4D580] text-xs font-black text-[#000000]">
                  OR
                </div>
                <span className="text-lg font-extrabold tracking-wide text-[#F3F6F4]">ORCA</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-xl p-2 text-[#98A6A2] hover:bg-[#141D1A] hover:text-[#F3F6F4]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigateView(item.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-full px-4 py-2.5 text-sm transition-colors ${
                      active
                        ? 'bg-[#B4D580] font-bold text-[#000000]'
                        : 'font-medium text-[#A9B7B2] hover:bg-[#141D1A] hover:text-[#F3F6F4]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon
                        className={`h-4 w-4 ${
                          active && item.fillIconWhenActive ? 'fill-[#000000]' : ''
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                          active ? 'bg-[#000000] text-[#B4D580]' : 'bg-[#0B2E33] text-[#B4D580]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area — dynamically expands when sidebar collapses */}
      <div
        className={`flex min-w-0 flex-1 flex-col transition-all duration-200 ${
          sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-72'
        }`}
      >
        {/* Minimal Top Header */}
        <header className="sticky top-0 z-30 border-b border-[#1A2421] bg-[#000000]/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="-ml-1 rounded-xl p-2 text-[#A9B7B2] hover:bg-[#141D1A] lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-base font-extrabold tracking-wide text-[#B4D580] lg:hidden">
                    ORCA
                  </span>
                  {view !== 'dashboard' && (
                    <span className="hidden truncate text-xs font-medium text-[#98A6A2] sm:inline">
                      {dateStr}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {view !== 'dashboard' && (
                <div
                  aria-live="polite"
                  className="flex items-center rounded-xl border border-[#1E2B27] bg-[#0D1311] px-2.5 py-1.5"
                >
                  {saveState.status === 'saving' ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-amber-300">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span className="hidden sm:inline">Saving...</span>
                    </span>
                  ) : saveState.status === 'error' ? (
                    <button
                      type="button"
                      onClick={() => retryPendingSaves()}
                      className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-red-300 hover:underline"
                      title={saveState.errorMessage || 'Save failed. Click to retry.'}
                    >
                      <AlertCircle className="h-3 w-3" />
                      <span>Retry</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-[#B4D580]">
                      <Check className="h-3 w-3" />
                      <span className="hidden sm:inline">Saved</span>
                    </span>
                  )}
                </div>
              )}

              <div className="hidden pr-1 font-mono text-sm font-bold tabular-nums text-[#B4D580] sm:block">
                {clockStr}
              </div>

              {view !== 'dashboard' && (
                <>
                  <button
                    type="button"
                    onClick={() => setCaptureOpen(true)}
                    aria-label="Quick capture"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#B4D580] px-3 py-1.5 text-xs font-bold text-[#000000] transition-opacity hover:opacity-90 sm:px-3.5 sm:py-2"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Capture</span>
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen((prev) => !prev)}
                      aria-label="Open notifications"
                      className="relative rounded-xl border border-[#1E2B27] bg-[#0D1311] p-2 text-[#A9B7B2] transition-colors hover:border-[#B4D580] hover:text-[#B4D580]"
                    >
                      <Bell className="h-4 w-4" />
                      {dueOrOverdueCount > 0 && (
                        <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#B4D580] px-1 text-[10px] font-bold tabular-nums text-[#000000]">
                          {dueOrOverdueCount > 9 ? '9+' : dueOrOverdueCount}
                        </span>
                      )}
                    </button>
                    <NotificationCenterPopover
                      open={notificationsOpen}
                      onClose={() => setNotificationsOpen(false)}
                      onNavigate={handleNavigateView}
                      onOpenChapter={(cid) => navigateToChapter(cid)}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    aria-label="Open global search"
                    className="rounded-xl border border-[#1E2B27] bg-[#0D1311] p-2 text-[#A9B7B2] transition-colors hover:border-[#B4D580] hover:text-[#B4D580]"
                  >
                    <Search className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-10">
          {view === 'dashboard' && (
            <DashboardView
              onNavigate={handleNavigateView}
              onSelectSubject={navigateToSubject}
              onOpenChapter={(cid) => navigateToChapter(cid)}
              onOpenTopic={navigateToTopic}
            />
          )}

          {view === 'subjects' && (
            <SubjectsView
              onSelectSubject={(sid, pk) => navigateToSubject(sid, pk)}
              onOpenChapter={(cid) => navigateToChapter(cid)}
              onOpenTopic={navigateToTopic}
            />
          )}

          {view === 'subject_detail' && (
            <SubjectDetailView
              subjectId={selectedSubject}
              selectedPaper={selectedPaper}
              onSelectPaper={(pk) => setSelectedPaper(pk)}
              onBackToSubjects={() => setView('subjects')}
              onOpenChapter={(cid) => navigateToChapter(cid)}
            />
          )}

          {view === 'chapter_workspace' && selectedChapterId && (
            <ChapterWorkspaceView
              chapterId={selectedChapterId}
              initialTab={chapterInitialTab}
              onBackToPaper={() => setView('subject_detail')}
              onStartPomodoroWithChapter={async (cid) => {
                await setPomodoroLinkedChapter(cid);
                setWifeyInitialTab('timer');
                setView('wifey');
              }}
              onOpenTopic={navigateToTopic}
            />
          )}

          {view === 'topic_workspace' && selectedTopicId && (
            <TopicWorkspaceView
              topicId={selectedTopicId}
              onBackToChapter={(cid) => navigateToChapter(cid, 'topics')}
              onStartPomodoroWithTopic={async (tid) => {
                await setPomodoroLinkedTopic(tid);
                setWifeyInitialTab('timer');
                setView('wifey');
              }}
            />
          )}

          {view === 'planner' && (
            <SmartPlannerView onOpenChapter={(cid) => navigateToChapter(cid)} />
          )}

          {view === 'endgame' && <Endgame50View />}

          {(view === 'wifey' || view === 'pomodoro') && (
            <WifeyView initialTab={view === 'pomodoro' ? 'timer' : wifeyInitialTab} />
          )}

          {view === 'revisions' && (
            <RevisionsView
              onOpenChapter={(cid) => navigateToChapter(cid)}
              onOpenTopic={navigateToTopic}
            />
          )}

          {view === 'recall' && (
            <ActiveRecallView
              onOpenChapter={(cid) => navigateToChapter(cid)}
              onOpenTopic={navigateToTopic}
              initialSelection={recallPreselect}
            />
          )}

          {view === 'exam' && <ExamView />}

          {view === 'analytics' && (
            <StudyAnalyticsView
              onNavigate={handleNavigateView}
              onOpenChapter={(cid) => navigateToChapter(cid)}
              onPracticeRecall={(sel) => {
                setRecallPreselect(sel);
                handleNavigateView('recall');
              }}
            />
          )}

          {view === 'resources' && (
            <ResourcesView onOpenChapter={(cid) => navigateToChapter(cid)} />
          )}

          {view === 'study_music' && <StudyMusicView />}

          {view === 'achievements' && <AchievementsView />}

          {(view === 'data_management' || view === 'settings') && (
            <div className="space-y-6 pb-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#B4D580]">
                    System & Storage
                  </p>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F3F6F4] sm:text-3xl">
                    Data & Health Settings
                  </h1>
                </div>
                <div className="inline-flex rounded-2xl border border-[#22302B] bg-[#0D1311] p-1">
                  <button
                    type="button"
                    onClick={() => setDataSettingsTab('data')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                      dataSettingsTab === 'data'
                        ? 'bg-[#B4D580] text-[#000000]'
                        : 'text-[#98A6A2] hover:text-[#F3F6F4]'
                    }`}
                  >
                    <Database className="h-3.5 w-3.5" />
                    Data Health
                  </button>
                  <button
                    type="button"
                    onClick={() => setDataSettingsTab('settings')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                      dataSettingsTab === 'settings'
                        ? 'bg-[#B4D580] text-[#000000]'
                        : 'text-[#98A6A2] hover:text-[#F3F6F4]'
                    }`}
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Settings & Backup
                  </button>
                </div>
              </div>
              {dataSettingsTab === 'data' ? (
                <DataManagementView />
              ) : (
                <SettingsBackupView onNavigateToData={() => setDataSettingsTab('data')} />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Mobile Compact Bottom Navigation */}
      <nav
        aria-label="Mobile Quick Navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid h-15 grid-cols-5 border-t border-[#1A2421] bg-[#0B0F0E]/95 backdrop-blur-md lg:hidden"
      >
        {[
          { id: 'dashboard' as AppView, label: 'Home', icon: LayoutDashboard },
          { id: 'subjects' as AppView, label: 'Subjects', icon: BookOpen },
          { id: 'endgame' as AppView, label: '50 Day', icon: Flag },
          { id: 'wifey' as AppView, label: 'WIFEY', icon: Heart, fill: true },
          { id: 'study_music' as AppView, label: 'Music', icon: Music },
        ].map((item) => {
          const Icon = item.icon;
          const active = isNavActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigateView(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                active ? 'text-[#B4D580]' : 'text-[#8C9C97]'
              }`}
            >
              <Icon className={`h-4 w-4 ${active && item.fill ? 'fill-[#B4D580]' : ''}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Toasts */}
      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigateToSubject={navigateToSubject}
        onNavigateToChapter={navigateToChapter}
        onNavigateToTopic={navigateToTopic}
        onNavigateToView={handleNavigateView}
      />
      <QuickCaptureModal open={captureOpen} onClose={() => setCaptureOpen(false)} />
      <CelebrationModal />
      <ConfirmModal />
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <StudyProvider>
      <AppShell />
    </StudyProvider>
  );
}
