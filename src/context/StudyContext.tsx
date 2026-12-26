import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  computeFlourishProgress,
  createInitialFlourishState,
  FLOURISH_CONFIG,
  reconcileFlourishWithSessions,
} from '../constants/flourish';
import { DEFAULT_REVISION_RULES, DEFAULT_SETTINGS } from '../constants/subjects';
import {
  registerNotificationServiceWorker,
  sendRevisionNotification,
} from '../services/notifications';
import {
  CollectionStoreName,
  createBackupPayload,
  createInitialMissionState,
  deleteManyRecords,
  deleteRecord,
  FullStudyState,
  getSaveStateSnapshot,
  loadAllStudyData,
  putManyRecords,
  putRecord,
  restoreFromBackup,
  retryFailedWrites,
  runAtomicBatch,
  saveActiveChapterTimers,
  saveActivePomodoro,
  saveActiveTopicTimers,
  saveFlourishState,
  saveMissionState,
  saveSettings,
  SaveStateSnapshot,
  subscribeSaveState,
} from '../services/storage';
import {
  ActiveChapterTimer,
  ActivePomodoroState,
  ActiveRecallRecord,
  ActiveTopicTimer,
  AchievementUnlockRecord,
  BankQuestion,
  CalendarNote,
  CelebrationEvent,
  Chapter,
  ChapterNote,
  ChapterStatus,
  CustomTag,
  DifficultQuestion,
  ExamDeadline,
  Flashcard,
  FlashcardReviewMode,
  FlashcardReviewOutcome,
  FlashcardReviewRecord,
  FlourishEnvironmentId,
  FlourishEnvironmentMode,
  FlourishFoliageId,
  FlourishRainEvent,
  FlourishSeasonId,
  FlourishState,
  FormulaItem,
  JournalEntry,
  MissionSettingsState,
  MistakeEntry,
  MistakeReviewEvent,
  PaperKey,
  PersonalProgressRecord,
  PlannerTask,
  PomodoroRecord,
  PriorityLevel,
  QuizAttempt,
  RecallRating,
  RevisionItem,
  RevisionPerformanceRating,
  StudyBackupPayload,
  StudyProblem,
  StudyQuiz,
  StudyResource,
  StudySession,
  StudySettings,
  SubjectId,
  Topic,
  TopicStatus,
} from '../types/study';
import {
  computeAchievements,
  computeStreakStats,
  computeWeekStudyComparison,
  getDhakaWeekStartKey,
} from '../utils/analytics';
import {
  computeAdaptiveNextRevisionDays,
  computeFlashcardNextReview,
  normalizeRecallToPerformance,
} from '../utils/intelligence';
import {
  addDaysToDateKey,
  formatDurationCompact,
  generateId,
  getDhakaDateKey,
} from '../utils/time';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}

export interface ConfirmDialogConfig {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}

export interface DuplicateSummary {
  duplicateChapterIds: string[];
  duplicateTopicIds: string[];
  duplicateFormulaIds: string[];
  duplicateFlashcardIds: string[];
  totalDuplicates: number;
}

interface StudyContextValue {
  loading: boolean;
  error: string | null;
  now: Date;
  todayKey: string;
  chapters: Chapter[];
  topics: Topic[];
  problems: StudyProblem[];
  formulas: FormulaItem[];
  questions: DifficultQuestion[];
  notes: ChapterNote[];
  sessions: StudySession[];
  pomodoroRecords: PomodoroRecord[];
  revisions: RevisionItem[];
  journalEntries: JournalEntry[];
  plannerTasks: PlannerTask[];
  recallSessions: ActiveRecallRecord[];
  flashcards: Flashcard[];
  quizAttempts: QuizAttempt[];
  mistakes: MistakeEntry[];
  studyResources: StudyResource[];
  examDeadlines: ExamDeadline[];
  customTags: CustomTag[];
  calendarNotes: CalendarNote[];
  flashcardReviews: FlashcardReviewRecord[];
  achievementUnlocks: AchievementUnlockRecord[];
  personalRecords: PersonalProgressRecord[];
  flourishState: FlourishState;
  missionState: MissionSettingsState;
  settings: StudySettings;
  activeChapterTimers: Record<string, ActiveChapterTimer>;
  activeTopicTimers: Record<string, ActiveTopicTimer>;
  activePomodoro: ActivePomodoroState | null;
  saveState: SaveStateSnapshot;
  retryPendingSaves: () => Promise<void>;
  registerFlushHandler: (handler: () => void | Promise<void>) => () => void;
  flushPendingSaves: () => Promise<void>;
  toasts: ToastItem[];
  confirmDialog: ConfirmDialogConfig | null;
  activeCelebration: CelebrationEvent | null;
  dismissCelebration: () => void;
  rainCelebration: FlourishRainEvent | null;
  dismissRainCelebration: () => void;
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  requestConfirm: (config: ConfirmDialogConfig) => void;
  closeConfirm: () => void;

  // Chapter CRUD
  addChapters: (
    subjectId: SubjectId,
    paperKey: PaperKey,
    titles: string[],
    source?: 'preloaded' | 'manual'
  ) => Promise<Chapter[]>;
  updateChapterTitle: (chapterId: string, title: string) => Promise<void>;
  updateChapterStatus: (chapterId: string, status: ChapterStatus) => Promise<void>;
  updateChapterPriority: (chapterId: string, priority: PriorityLevel) => Promise<void>;
  deleteChapter: (chapterId: string) => Promise<void>;

  // Topic updates & ordering (catalog preloaded from HSC_Chapter_Topic_List PDF)
  updateTopic: (
    topicId: string,
    patch: Partial<
      Pick<
        Topic,
        'title' | 'description' | 'status' | 'completed' | 'order' | 'pinned' | 'archived' | 'tags'
      >
    >
  ) => Promise<void>;
  reorderTopics: (chapterId: string, orderedIds: string[]) => Promise<void>;
  deleteTopic: (topicId: string) => Promise<void>;

  // Problem CRUD
  addProblem: (
    chapterId: string,
    data: {
      title: string;
      struggleReason: string;
      solution: string;
      solved: boolean;
      tags?: string[];
      topicId?: string | null;
    }
  ) => Promise<void>;
  updateProblem: (
    problemId: string,
    patch: Partial<
      Pick<StudyProblem, 'title' | 'struggleReason' | 'solution' | 'solved' | 'pinned' | 'archived' | 'tags'>
    >
  ) => Promise<void>;
  deleteProblem: (problemId: string) => Promise<void>;

  // Formula CRUD
  addFormula: (
    chapterId: string,
    data: {
      title: string;
      content: string;
      explanation: string;
      needsRevision?: boolean;
      tags?: string[];
      topicId?: string | null;
    }
  ) => Promise<void>;
  updateFormula: (
    formulaId: string,
    patch: Partial<
      Pick<
        FormulaItem,
        'title' | 'content' | 'explanation' | 'needsRevision' | 'lastPracticedAt' | 'pinned' | 'archived' | 'tags'
      >
    >
  ) => Promise<void>;
  deleteFormula: (formulaId: string) => Promise<void>;

  // Difficult Question CRUD
  addQuestion: (
    chapterId: string,
    data: {
      title: string;
      description: string;
      solution: string;
      solved: boolean;
      markedForRevision?: boolean;
      tags?: string[];
      topicId?: string | null;
    }
  ) => Promise<void>;
  updateQuestion: (
    questionId: string,
    patch: Partial<
      Pick<
        DifficultQuestion,
        'title' | 'description' | 'solution' | 'solved' | 'markedForRevision' | 'difficultyCount' | 'pinned' | 'archived' | 'tags'
      >
    >
  ) => Promise<void>;
  deleteQuestion: (questionId: string) => Promise<void>;

  // Notes CRUD
  addNote: (
    chapterId: string,
    data: { title: string; content: string; pinned?: boolean; tags?: string[]; topicId?: string | null }
  ) => Promise<void>;
  updateNote: (
    noteId: string,
    patch: Partial<Pick<ChapterNote, 'title' | 'content' | 'pinned' | 'archived' | 'tags'>>
  ) => Promise<void>;
  deleteNote: (noteId: string) => Promise<void>;

  // Session Reflections
  updateSessionReflection: (
    sessionId: string,
    reflection: StudySession['reflection'],
    options?: { silent?: boolean }
  ) => Promise<void>;

  // Topic Timer Controls (primary)
  getTopicTimerElapsedSeconds: (topicId: string) => number;
  startTopicTimer: (topicId: string) => Promise<void>;
  pauseTopicTimer: (topicId: string) => Promise<void>;
  resumeTopicTimer: (topicId: string) => Promise<void>;
  stopAndSaveTopicTimer: (topicId: string) => Promise<void>;
  resetTopicTimer: (topicId: string) => Promise<void>;

  // Chapter Timer Controls (legacy pause/reset support)
  getChapterTimerElapsedSeconds: (chapterId: string) => number;
  startChapterTimer: (chapterId: string) => Promise<void>;
  pauseChapterTimer: (chapterId: string) => Promise<void>;
  resumeChapterTimer: (chapterId: string) => Promise<void>;
  stopAndSaveChapterTimer: (chapterId: string) => Promise<void>;
  resetChapterTimer: (chapterId: string) => Promise<void>;

  // Pomodoro Controls
  getPomodoroElapsedSeconds: () => number;
  startPomodoro: (linkedChapterId?: string | null, linkedTopicId?: string | null) => Promise<void>;
  pausePomodoro: () => Promise<void>;
  resumePomodoro: () => Promise<void>;
  resetPomodoro: () => Promise<void>;
  skipPomodoroBreak: () => Promise<void>;
  endPomodoroSession: () => Promise<void>;
  setPomodoroLinkedChapter: (chapterId: string | null) => Promise<void>;
  setPomodoroLinkedTopic: (topicId: string | null) => Promise<void>;
  setPomodoroSessionNotes: (notesText: string) => Promise<void>;
  setPomodoroCustomDurations: (focusMins: number, breakMins: number) => Promise<void>;

  // FLOURISH & Missions
  updateFlourishCosmetics: (patch: {
    selectedEnvironment?: FlourishEnvironmentId;
    selectedEnvironmentMode?: FlourishEnvironmentMode;
    selectedFoliage?: FlourishFoliageId;
    selectedSeason?: FlourishSeasonId;
  }) => Promise<void>;
  updateMissionState: (patch: Partial<Omit<MissionSettingsState, 'id' | 'updatedAt'>>) => Promise<void>;

  // Revisions
  scheduleTopicRevisions: (topicId: string) => Promise<void>;
  scheduleCustomRevision: (params: {
    chapterId: string;
    topicId?: string | null;
    sourceType: 'active_recall' | 'mistake' | 'topic' | 'chapter';
    reason?: string;
    daysOffset?: number;
  }) => Promise<void>;
  completeRevision: (
    revisionId: string,
    recallRating?: RecallRating | RevisionPerformanceRating
  ) => Promise<void>;
  postponeRevision: (revisionId: string, days: number) => Promise<void>;
  rescheduleRevision: (revisionId: string, newDateKey: string) => Promise<void>;

  // Journal
  saveJournalEntry: (
    entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
    options?: { silent?: boolean }
  ) => Promise<JournalEntry>;
  deleteJournalEntry: (entryId: string) => Promise<void>;

  // Planner Tasks
  addPlannerTask: (
    task: Omit<PlannerTask, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  addPlannerTasks: (tasks: PlannerTask[]) => Promise<void>;
  updatePlannerTask: (
    taskId: string,
    patch: Partial<Omit<PlannerTask, 'id' | 'createdAt'>>
  ) => Promise<void>;
  deletePlannerTask: (taskId: string) => Promise<void>;

  // Active Recall
  addRecallSession: (
    item: Omit<ActiveRecallRecord, 'id' | 'createdAt' | 'dateKey'>
  ) => Promise<void>;
  deleteRecallSession: (id: string) => Promise<void>;

  // Flashcards & Weekly Reviews
  addFlashcard: (
    data: Pick<
      Flashcard,
      'subjectId' | 'paperKey' | 'chapterId' | 'front' | 'back' | 'difficulty' | 'tags'
    >
  ) => Promise<void>;
  updateFlashcard: (
    id: string,
    patch: Partial<Pick<Flashcard, 'front' | 'back' | 'difficulty' | 'tags'>>
  ) => Promise<void>;
  reviewFlashcard: (
    id: string,
    rating: RecallRating,
    mode?: FlashcardReviewMode
  ) => Promise<void>;
  recordWeeklyFlashcardOutcome: (
    id: string,
    outcome: FlashcardReviewOutcome
  ) => Promise<void>;
  deleteFlashcard: (id: string) => Promise<void>;

  // Calendar Personal Academic Notes
  addCalendarNote: (
    data: Omit<CalendarNote, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<CalendarNote>;
  updateCalendarNote: (
    id: string,
    patch: Partial<Pick<CalendarNote, 'dateKey' | 'category' | 'title' | 'content'>>
  ) => Promise<void>;
  deleteCalendarNote: (id: string) => Promise<void>;

  // Timed Quizzes & Mock Exam Records
  submitQuizAttempt: (
    attempt: Omit<QuizAttempt, 'id' | 'dateKey'>
  ) => Promise<QuizAttempt>;
  deleteQuizAttempt: (id: string) => Promise<void>;

  // Mistakes
  addMistake: (
    data: Omit<MistakeEntry, 'id' | 'dateKey' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  updateMistake: (
    id: string,
    patch: Partial<Omit<MistakeEntry, 'id' | 'createdAt'>>,
    options?: { action?: MistakeReviewEvent['action']; reviewNote?: string }
  ) => Promise<void>;
  deleteMistake: (id: string) => Promise<void>;

  // Resources
  addStudyResource: (
    data: Omit<StudyResource, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  updateStudyResource: (
    id: string,
    patch: Partial<Omit<StudyResource, 'id' | 'createdAt'>>
  ) => Promise<void>;
  deleteStudyResource: (id: string) => Promise<void>;

  // Exam Deadlines
  addExamDeadline: (data: Omit<ExamDeadline, 'id' | 'createdAt'>) => Promise<void>;
  updateExamDeadline: (
    id: string,
    patch: Partial<Omit<ExamDeadline, 'id' | 'createdAt'>>
  ) => Promise<void>;
  deleteExamDeadline: (id: string) => Promise<void>;

  // Custom Tags
  addCustomTag: (name: string, category: CustomTag['category']) => Promise<void>;
  deleteCustomTag: (id: string) => Promise<void>;

  // Data Health & Settings & Backup
  detectDuplicates: () => DuplicateSummary;
  cleanDuplicates: () => Promise<number>;
  updateSettings: (patch: Partial<StudySettings>) => Promise<void>;
  toggleTheme: () => Promise<void>;
  exportBackup: () => StudyBackupPayload;
  importBackup: (payload: StudyBackupPayload) => Promise<void>;
  getFullState: () => FullStudyState;
}

const StudyContext = createContext<StudyContextValue | null>(null);

export const StudyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());

  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [problems, setProblems] = useState<StudyProblem[]>([]);
  const [formulas, setFormulas] = useState<FormulaItem[]>([]);
  const [questions, setQuestions] = useState<DifficultQuestion[]>([]);
  const [notes, setNotes] = useState<ChapterNote[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [pomodoroRecords, setPomodoroRecords] = useState<PomodoroRecord[]>([]);
  const [revisions, setRevisions] = useState<RevisionItem[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [plannerTasks, setPlannerTasks] = useState<PlannerTask[]>([]);
  const [recallSessions, setRecallSessions] = useState<ActiveRecallRecord[]>([]);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [questionBank, setQuestionBank] = useState<BankQuestion[]>([]);
  const [quizzes, setQuizzes] = useState<StudyQuiz[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttempt[]>([]);
  const [mistakes, setMistakes] = useState<MistakeEntry[]>([]);
  const [studyResources, setStudyResources] = useState<StudyResource[]>([]);
  const [examDeadlines, setExamDeadlines] = useState<ExamDeadline[]>([]);
  const [customTags, setCustomTags] = useState<CustomTag[]>([]);
  const [calendarNotes, setCalendarNotes] = useState<CalendarNote[]>([]);
  const [flashcardReviews, setFlashcardReviews] = useState<FlashcardReviewRecord[]>([]);
  const [achievementUnlocks, setAchievementUnlocks] = useState<AchievementUnlockRecord[]>([]);
  const [personalRecords, setPersonalRecords] = useState<PersonalProgressRecord[]>([]);
  const [flourishState, setFlourishState] = useState<FlourishState>(() =>
    createInitialFlourishState()
  );
  const [missionState, setMissionState] = useState<MissionSettingsState>(() =>
    createInitialMissionState()
  );
  const [settings, setSettings] = useState<StudySettings>(() => {
    const cachedTheme =
      typeof window !== 'undefined'
        ? localStorage.getItem('lumora-theme') ||
          localStorage.getItem('shikor-theme') ||
          localStorage.getItem('tuhin-theme')
        : null;
    return {
      ...DEFAULT_SETTINGS,
      theme: cachedTheme === 'light' ? 'light' : 'dark',
    };
  });
  const [activeChapterTimers, setActiveChapterTimers] = useState<Record<string, ActiveChapterTimer>>(
    {}
  );
  const [activeTopicTimers, setActiveTopicTimers] = useState<Record<string, ActiveTopicTimer>>({});
  const [activePomodoro, setActivePomodoro] = useState<ActivePomodoroState | null>(null);
  const [saveState, setSaveState] = useState<SaveStateSnapshot>(() => getSaveStateSnapshot());

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogConfig | null>(null);
  const [celebrationQueue, setCelebrationQueue] = useState<CelebrationEvent[]>([]);
  const [rainCelebration, setRainCelebration] = useState<FlourishRainEvent | null>(null);

  const chaptersRef = useRef(chapters);
  chaptersRef.current = chapters;
  const topicsRef = useRef(topics);
  topicsRef.current = topics;
  const problemsRef = useRef(problems);
  problemsRef.current = problems;
  const formulasRef = useRef(formulas);
  formulasRef.current = formulas;
  const questionsRef = useRef(questions);
  questionsRef.current = questions;
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const pomodoroRecordsRef = useRef(pomodoroRecords);
  pomodoroRecordsRef.current = pomodoroRecords;
  const journalEntriesRef = useRef(journalEntries);
  journalEntriesRef.current = journalEntries;
  const plannerTasksRef = useRef(plannerTasks);
  plannerTasksRef.current = plannerTasks;
  const recallSessionsRef = useRef(recallSessions);
  recallSessionsRef.current = recallSessions;
  const flashcardsRef = useRef(flashcards);
  flashcardsRef.current = flashcards;
  const mistakesRef = useRef(mistakes);
  mistakesRef.current = mistakes;
  const studyResourcesRef = useRef(studyResources);
  studyResourcesRef.current = studyResources;
  const examDeadlinesRef = useRef(examDeadlines);
  examDeadlinesRef.current = examDeadlines;
  const customTagsRef = useRef(customTags);
  customTagsRef.current = customTags;
  const calendarNotesRef = useRef(calendarNotes);
  calendarNotesRef.current = calendarNotes;
  const flashcardReviewsRef = useRef(flashcardReviews);
  flashcardReviewsRef.current = flashcardReviews;
  const achievementUnlocksRef = useRef(achievementUnlocks);
  achievementUnlocksRef.current = achievementUnlocks;
  const personalRecordsRef = useRef(personalRecords);
  personalRecordsRef.current = personalRecords;
  const flourishStateRef = useRef(flourishState);
  flourishStateRef.current = flourishState;
  const missionStateRef = useRef(missionState);
  missionStateRef.current = missionState;
  const activeTimersRef = useRef(activeChapterTimers);
  activeTimersRef.current = activeChapterTimers;
  const activeTopicTimersRef = useRef(activeTopicTimers);
  activeTopicTimersRef.current = activeTopicTimers;
  const activePomodoroRef = useRef(activePomodoro);
  activePomodoroRef.current = activePomodoro;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const revisionsRef = useRef(revisions);
  revisionsRef.current = revisions;
  const pomodoroCompletionLockRef = useRef(false);
  const rewardSyncReadyRef = useRef(false);
  const flushHandlersRef = useRef(new Set<() => void | Promise<void>>());

  const enqueueCelebration = useCallback((evt: CelebrationEvent) => {
    setCelebrationQueue((prev) => {
      if (prev.some((c) => c.id === evt.id)) return prev;
      return [...prev.slice(-4), evt];
    });
  }, []);

  const dismissCelebration = useCallback(() => {
    setCelebrationQueue((prev) => prev.slice(1));
  }, []);

  const dismissRainCelebration = useCallback(() => {
    setRainCelebration(null);
  }, []);

  const addToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = generateId();
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const triggerRainCelebrationIfNew = useCallback(
    async (chapter: Chapter) => {
      const current = flourishStateRef.current;
      const celebrated = Array.isArray(current.celebratedChapterIds)
        ? current.celebratedChapterIds
        : [];
      if (celebrated.includes(chapter.id)) return;

      const nowIso = new Date().toISOString();
      const nextCelebrated = [...celebrated, chapter.id];
      const nextState: FlourishState = {
        ...current,
        celebratedChapterIds: nextCelebrated,
        updatedAt: nowIso,
      };
      flourishStateRef.current = nextState;
      setFlourishState(nextState);
      await saveFlourishState(nextState);

      setRainCelebration({
        id: generateId(),
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        triggeredAt: nowIso,
      });

      addToast({
        title: 'Chapter completed',
        description: `Cosmic starlight shower celebrating "${chapter.title}" in FLOURISH.`,
        tone: 'success',
      });
    },
    [addToast]
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const requestConfirm = useCallback((config: ConfirmDialogConfig) => {
    setConfirmDialog(config);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmDialog(null);
  }, []);

  useEffect(() => {
    return subscribeSaveState(setSaveState);
  }, []);

  useEffect(() => {
    const isDark = settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('lumora-theme', settings.theme);
    localStorage.setItem('shikor-theme', settings.theme);
    localStorage.setItem('tuhin-theme', settings.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#080D14' : '#F8FAFC');
    }
  }, [settings.theme]);

  useEffect(() => {
    let mounted = true;
    loadAllStudyData()
      .then((data) => {
        if (!mounted) return;
        const intervals = data.settings.revisionIntervals?.length
          ? data.settings.revisionIntervals
          : [1, 3, 7, 30];
        const nowIso = new Date().toISOString();
        const fallbackDateKey = getDhakaDateKey(new Date());
        const backfilledRevisions: RevisionItem[] = [];

        // Auto-backfill Stage 1 revision for any completed chapter without chapter-level revisions
        for (const ch of data.chapters) {
          if (ch.status !== 'completed') continue;
          const hasChRev = data.revisions.some((r) => r.chapterId === ch.id && !r.topicId);
          if (!hasChRev) {
            const baseDateKey = ch.completedAt
              ? getDhakaDateKey(ch.completedAt)
              : fallbackDateKey;
            const firstDays = intervals[0] ?? 1;
            backfilledRevisions.push({
              id: generateId(),
              chapterId: ch.id,
              topicId: null,
              subjectId: ch.subjectId,
              paperKey: ch.paperKey,
              revisionNumber: 1,
              totalRevisions: intervals.length,
              intervalDays: firstDays,
              scheduledDateKey: addDaysToDateKey(baseDateKey, firstDays),
              status: 'pending',
              sourceType: 'chapter',
              sourceCompletedDateKey: baseDateKey,
              postponedCount: 0,
              createdAt: nowIso,
              updatedAt: nowIso,
            });
          }
        }

        // Auto-backfill Stage 1 revision for any completed topic without topic-level revisions
        for (const tp of data.topics) {
          if (!tp.completed && tp.status !== 'completed') continue;
          const hasTpRev = data.revisions.some((r) => r.topicId === tp.id);
          if (!hasTpRev) {
            const baseDateKey = tp.completedAt
              ? getDhakaDateKey(tp.completedAt)
              : fallbackDateKey;
            const firstDays = intervals[0] ?? 1;
            backfilledRevisions.push({
              id: generateId(),
              chapterId: tp.chapterId,
              topicId: tp.id,
              subjectId: tp.subjectId,
              paperKey: tp.paperKey,
              revisionNumber: 1,
              totalRevisions: intervals.length,
              intervalDays: firstDays,
              scheduledDateKey: addDaysToDateKey(baseDateKey, firstDays),
              status: 'pending',
              sourceType: 'topic',
              sourceCompletedDateKey: baseDateKey,
              postponedCount: 0,
              createdAt: nowIso,
              updatedAt: nowIso,
            });
          }
        }

        const mergedRevisions =
          backfilledRevisions.length > 0
            ? [...data.revisions, ...backfilledRevisions].sort((a, b) =>
                a.scheduledDateKey.localeCompare(b.scheduledDateKey)
              )
            : data.revisions;

        if (backfilledRevisions.length > 0) {
          void putManyRecords('revisions', backfilledRevisions);
        }

        // Retroactively reconcile FLOURISH from existing valid sessions & orphaned focus records without spam
        const reconciledFlourish = reconcileFlourishWithSessions(
          data.flourishState,
          data.sessions,
          nowIso,
          data.pomodoroRecords
        );
        if (reconciledFlourish.changed) {
          void saveFlourishState(reconciledFlourish.nextState);
        }

        // Backfill already-satisfied achievement unlock timestamps silently on startup
        const bootStreak = computeStreakStats(
          data.sessions,
          data.topics,
          mergedRevisions,
          data.pomodoroRecords,
          fallbackDateKey
        );
        const bootAchievements = computeAchievements({
          chapters: data.chapters,
          topics: data.topics,
          problems: data.problems,
          formulas: data.formulas,
          questions: data.questions,
          notes: data.notes,
          sessions: data.sessions,
          pomodoroRecords: data.pomodoroRecords,
          revisions: mergedRevisions,
          recallSessions: data.recallSessions,
          mistakes: data.mistakes,
          flashcardReviews: data.flashcardReviews,
          flourishState: reconciledFlourish.nextState,
          achievementUnlocks: data.achievementUnlocks,
          streak: bootStreak,
          todayKey: fallbackDateKey,
        });
        const existingUnlockIds = new Set(data.achievementUnlocks.map((u) => u.id));
        const missingUnlocks: AchievementUnlockRecord[] = bootAchievements
          .filter((a) => a.unlocked && !existingUnlockIds.has(a.id))
          .map((a) => ({
            id: a.id,
            title: a.title,
            category: a.category,
            unlockedAt: nowIso,
            unlockedDateKey: fallbackDateKey,
          }));
        const mergedUnlocks =
          missingUnlocks.length > 0
            ? [...missingUnlocks, ...data.achievementUnlocks]
            : data.achievementUnlocks;
        if (missingUnlocks.length > 0) {
          void putManyRecords('achievementUnlocks', missingUnlocks);
        }

        setChapters(data.chapters);
        setTopics(data.topics);
        setProblems(data.problems);
        setFormulas(data.formulas);
        setQuestions(data.questions);
        setNotes(data.notes);
        setSessions(data.sessions);
        setPomodoroRecords(data.pomodoroRecords);
        setRevisions(mergedRevisions);
        setJournalEntries(data.journalEntries);
        setPlannerTasks(data.plannerTasks);
        setRecallSessions(data.recallSessions);
        setFlashcards(data.flashcards);
        setQuestionBank(data.questionBank);
        setQuizzes(data.quizzes);
        setQuizAttempts(data.quizAttempts);
        setMistakes(data.mistakes);
        setStudyResources(data.studyResources);
        setExamDeadlines(data.examDeadlines);
        setCustomTags(data.customTags);
        setCalendarNotes(data.calendarNotes);
        setFlashcardReviews(data.flashcardReviews);
        setAchievementUnlocks(mergedUnlocks);
        setPersonalRecords(data.personalRecords);
        setFlourishState(reconciledFlourish.nextState);
        setMissionState(data.missionState);
        setSettings(data.settings);
        setActiveChapterTimers(data.activeChapterTimers);
        setActiveTopicTimers(data.activeTopicTimers);
        setActivePomodoro(data.activePomodoro);
        rewardSyncReadyRef.current = true;
        setLoading(false);
        registerNotificationServiceWorker();
      })
      .catch((err) => {
        if (!mounted) return;
        console.error('Failed to load study database:', err);
        setError('Unable to open local study database. Please ensure browser storage is enabled.');
        setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const computePomodoroElapsed = useCallback((p: ActivePomodoroState | null, atMs: number) => {
    if (!p) return 0;
    if (p.status === 'running' && p.runStartedAtMs) {
      return (
        p.accumulatedBeforeRunSeconds + Math.max(0, Math.floor((atMs - p.runStartedAtMs) / 1000))
      );
    }
    return p.accumulatedBeforeRunSeconds;
  }, []);

  const flushActivePomodoroProgress = useCallback(
    async (options?: {
      markCompleted?: boolean;
      overrideElapsedSeconds?: number;
      nextPomState?: ActivePomodoroState | null;
      nowMs?: number;
    }): Promise<number> => {
      const pom = activePomodoroRef.current;
      if (!pom) return 0;
      const currentMs = options?.nowMs ?? Date.now();
      const rawElapsed =
        options?.overrideElapsedSeconds !== undefined
          ? options.overrideElapsedSeconds
          : computePomodoroElapsed(pom, currentMs);

      if (pom.mode !== 'focus') {
        if (options?.nextPomState !== undefined) {
          activePomodoroRef.current = options.nextPomState;
          setActivePomodoro(options.nextPomState);
          await saveActivePomodoro(options.nextPomState);
        }
        return rawElapsed;
      }

      const alreadyFlushed = pom.flushedFocusSeconds || 0;
      const delta = Math.max(0, rawElapsed - alreadyFlushed);
      const shouldPersistSession =
        rawElapsed >= 1 && (delta >= 1 || Boolean(options?.markCompleted));

      const nowDate = new Date(currentMs);
      const nowIso = nowDate.toISOString();
      const dateKey = getDhakaDateKey(nowDate);
      const sessionId = pom.activeFocusSessionId || generateId();
      const pomRecordId = `pomrec_${sessionId}`;

      const nextPomToStore: ActivePomodoroState | null =
        options?.nextPomState !== undefined
          ? options.nextPomState
          : {
              ...pom,
              activeFocusSessionId: sessionId,
              flushedFocusSeconds: Math.max(alreadyFlushed, rawElapsed),
            };

      if (options?.nextPomState !== undefined || shouldPersistSession) {
        activePomodoroRef.current = nextPomToStore;
        setActivePomodoro(nextPomToStore);
      }

      if (!shouldPersistSession) {
        if (options?.nextPomState !== undefined) {
          await saveActivePomodoro(options.nextPomState);
        }
        return rawElapsed;
      }

      const linkedTopic = pom.linkedTopicId
        ? topicsRef.current.find((t) => t.id === pom.linkedTopicId) || null
        : null;
      const linkedChapter = linkedTopic
        ? chaptersRef.current.find((c) => c.id === linkedTopic.chapterId) || null
        : pom.linkedChapterId
          ? chaptersRef.current.find((c) => c.id === pom.linkedChapterId) || null
          : null;

      const existingRecord = pomodoroRecordsRef.current.find((r) => r.id === pomRecordId);
      const existingSession = sessionsRef.current.find((s) => s.id === sessionId);
      const startedAtIso =
        existingSession?.startedAt ||
        existingRecord?.startedAt ||
        pom.sessionStartedAtIso ||
        nowIso;

      const record: PomodoroRecord = {
        id: pomRecordId,
        mode: 'focus',
        durationSeconds: rawElapsed,
        completed: Boolean(options?.markCompleted) || Boolean(existingRecord?.completed),
        chapterId: linkedChapter?.id ?? null,
        topicId: linkedTopic?.id ?? null,
        subjectId: linkedChapter?.subjectId ?? null,
        paperKey: linkedChapter?.paperKey ?? null,
        dateKey,
        startedAt: startedAtIso,
        endedAt: nowIso,
        sessionNotes: pom.sessionNotes || existingRecord?.sessionNotes || undefined,
      };

      const session: StudySession = {
        id: sessionId,
        chapterId: linkedChapter?.id ?? null,
        topicId: linkedTopic?.id ?? null,
        subjectId: linkedChapter?.subjectId ?? null,
        paperKey: linkedChapter?.paperKey ?? null,
        source: 'pomodoro',
        durationSeconds: rawElapsed,
        dateKey,
        startedAt: startedAtIso,
        endedAt: nowIso,
        reflection: pom.sessionNotes?.trim()
          ? {
              studied: pom.sessionNotes.trim(),
              understood: existingSession?.reflection?.understood || '',
              struggledWith: existingSession?.reflection?.struggledWith || '',
              nextStep: existingSession?.reflection?.nextStep || '',
            }
          : existingSession?.reflection,
      };

      const nextPomRecords = [
        record,
        ...pomodoroRecordsRef.current.filter((r) => r.id !== record.id),
      ].sort((a, b) => b.endedAt.localeCompare(a.endedAt));
      pomodoroRecordsRef.current = nextPomRecords;
      setPomodoroRecords(nextPomRecords);

      const nextSessions = [
        session,
        ...sessionsRef.current.filter((s) => s.id !== session.id),
      ].sort((a, b) => b.endedAt.localeCompare(a.endedAt));
      sessionsRef.current = nextSessions;
      setSessions(nextSessions);

      const puts: Array<{
        store: CollectionStoreName;
        value: unknown;
      }> = [
        { store: 'pomodoroRecords', value: record },
        { store: 'sessions', value: session },
      ];

      if (linkedTopic) {
        const nextTopicStatus: TopicStatus =
          linkedTopic.status === 'not_started' ? 'in_progress' : linkedTopic.status;
        const updatedTopic: Topic = {
          ...linkedTopic,
          accumulatedSeconds: (linkedTopic.accumulatedSeconds || 0) + delta,
          firstStudiedAt: linkedTopic.firstStudiedAt || startedAtIso,
          lastStudiedAt: nowIso,
          status: nextTopicStatus,
          completed: nextTopicStatus === 'completed',
          updatedAt: nowIso,
        };
        const nextTopics = topicsRef.current.map((t) =>
          t.id === updatedTopic.id ? updatedTopic : t
        );
        topicsRef.current = nextTopics;
        setTopics(nextTopics);
        puts.push({ store: 'topics', value: updatedTopic });
      }

      if (linkedChapter) {
        const updatedCh: Chapter = {
          ...linkedChapter,
          // Never double-count topic time into chapter.accumulatedSeconds;
          // chapter totals aggregate topic seconds + unlinked chapter seconds.
          accumulatedSeconds: linkedTopic
            ? linkedChapter.accumulatedSeconds
            : linkedChapter.accumulatedSeconds + delta,
          firstStudiedAt: linkedChapter.firstStudiedAt || startedAtIso,
          status:
            linkedChapter.status === 'not_started' ? 'in_progress' : linkedChapter.status,
          updatedAt: nowIso,
        };
        const nextChapters = chaptersRef.current.map((c) =>
          c.id === updatedCh.id ? updatedCh : c
        );
        chaptersRef.current = nextChapters;
        setChapters(nextChapters);
        puts.push({ store: 'chapters', value: updatedCh });
      }

      const flourishCheck = reconcileFlourishWithSessions(
        flourishStateRef.current,
        nextSessions,
        nowIso,
        nextPomRecords
      );
      if (flourishCheck.changed) {
        flourishStateRef.current = flourishCheck.nextState;
        setFlourishState(flourishCheck.nextState);
      }
      if (flourishCheck.newlyUnlockedStage) {
        const st = flourishCheck.newlyUnlockedStage;
        enqueueCelebration({
          id: `celebrate_flourish_${st.id}`,
          kind: 'flourish_stage',
          title: `FLOURISH Stage ${st.stageNumber}: ${st.name}`,
          subtitle: st.subtitle,
          description: st.description,
          badgeLabel: `${Math.round(st.minMinutes / 60)}h Verified Study`,
          stageNumber: st.stageNumber,
        });
      } else if (flourishCheck.newlyUnlockedMilestone) {
        const m = flourishCheck.newlyUnlockedMilestone;
        addToast({
          title: `Universe Milestone: ${m.title}`,
          description: m.description,
          tone: 'success',
        });
      }

      await runAtomicBatch({
        puts,
        flourishState: flourishCheck.changed ? flourishCheck.nextState : undefined,
        activePomodoro: nextPomToStore,
        includeActivePomodoro: true,
      });

      return rawElapsed;
    },
    [addToast, computePomodoroElapsed, enqueueCelebration]
  );

  const registerFlushHandler = useCallback((handler: () => void | Promise<void>) => {
    flushHandlersRef.current.add(handler);
    return () => {
      flushHandlersRef.current.delete(handler);
    };
  }, []);

  const flushPendingSaves = useCallback(async () => {
    const handlers = Array.from(flushHandlersRef.current);
    for (const handler of handlers) {
      try {
        await handler();
      } catch {
        // ignore handler flush error
      }
    }
    const pom = activePomodoroRef.current;
    if (pom && pom.status === 'running' && pom.mode === 'focus' && !pomodoroCompletionLockRef.current) {
      try {
        await flushActivePomodoroProgress({ markCompleted: false });
      } catch {
        // ignore checkpoint flush error
      }
    }
  }, [flushActivePomodoroProgress]);

  const evaluatePomodoroTick = useCallback(
    (current: Date) => {
      const pom = activePomodoroRef.current;
      if (!pom || pom.status !== 'running' || pomodoroCompletionLockRef.current) return;

      const breakMins = pom.isLongBreak
        ? pom.longBreakDurationMinutes ?? Math.min(30, pom.breakDurationMinutes * 2)
        : pom.breakDurationMinutes;
      const targetSec = (pom.mode === 'focus' ? pom.focusDurationMinutes : breakMins) * 60;
      const elapsed = computePomodoroElapsed(pom, current.getTime());

      if (elapsed >= targetSec) {
        pomodoroCompletionLockRef.current = true;
        const nowIso = current.toISOString();
        const dateKey = getDhakaDateKey(current);

        if (pom.mode === 'focus') {
          const completedTodayCount =
            pomodoroRecordsRef.current.filter(
              (r) => r.mode === 'focus' && r.completed && r.dateKey === dateKey
            ).length + 1;
          const shouldTakeLongBreak = completedTodayCount % 4 === 0;
          const longBreakMins = Math.min(30, Math.max(pom.breakDurationMinutes + 5, pom.breakDurationMinutes * 2));

          const nextPom: ActivePomodoroState = {
            ...pom,
            mode: 'break',
            status: 'running',
            accumulatedBeforeRunSeconds: 0,
            runStartedAtMs: current.getTime(),
            sessionStartedAtIso: nowIso,
            activeFocusSessionId: null,
            flushedFocusSeconds: 0,
            isLongBreak: shouldTakeLongBreak,
            longBreakDurationMinutes: shouldTakeLongBreak ? longBreakMins : undefined,
          };

          void flushActivePomodoroProgress({
            markCompleted: true,
            overrideElapsedSeconds: targetSec,
            nextPomState: nextPom,
            nowMs: current.getTime(),
          }).finally(() => {
            pomodoroCompletionLockRef.current = false;
          });

          addToast({
            title: 'Focus session completed',
            description: shouldTakeLongBreak
              ? `Cycle ${completedTodayCount} complete! Transitioned to ${longBreakMins}-minute long break.`
              : `Transitioned to ${pom.breakDurationMinutes}-minute break.`,
            tone: 'success',
          });
        } else {
          const breakRecord: PomodoroRecord = {
            id: generateId(),
            mode: 'break',
            durationSeconds: targetSec,
            completed: true,
            chapterId: pom.linkedChapterId,
            topicId: pom.linkedTopicId ?? null,
            subjectId: null,
            paperKey: null,
            dateKey,
            startedAt: pom.sessionStartedAtIso || nowIso,
            endedAt: nowIso,
          };

          const nextPom: ActivePomodoroState = {
            ...pom,
            mode: 'focus',
            status: 'idle',
            accumulatedBeforeRunSeconds: 0,
            runStartedAtMs: null,
            sessionStartedAtIso: null,
            sessionNotes: '',
            activeFocusSessionId: null,
            flushedFocusSeconds: 0,
            isLongBreak: false,
            longBreakDurationMinutes: undefined,
          };

          setPomodoroRecords((prev) => [breakRecord, ...prev]);
          activePomodoroRef.current = nextPom;
          setActivePomodoro(nextPom);

          runAtomicBatch({
            puts: [{ store: 'pomodoroRecords', value: breakRecord }],
            activePomodoro: nextPom,
            includeActivePomodoro: true,
          }).finally(() => {
            pomodoroCompletionLockRef.current = false;
          });

          addToast({
            title: pom.isLongBreak ? 'Long break completed' : 'Break completed',
            description: 'Ready for your next focus session.',
            tone: 'info',
          });
        }
      } else if (
        pom.mode === 'focus' &&
        elapsed - (pom.flushedFocusSeconds || 0) >= 15
      ) {
        // Checkpoint focus time every 15s so refreshes or crashes never lose progress
        pomodoroCompletionLockRef.current = true;
        void flushActivePomodoroProgress({
          markCompleted: false,
          overrideElapsedSeconds: elapsed,
          nowMs: current.getTime(),
        }).finally(() => {
          pomodoroCompletionLockRef.current = false;
        });
      }
    },
    [addToast, computePomodoroElapsed, flushActivePomodoroProgress]
  );

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingSaves();
      } else if (document.visibilityState === 'visible') {
        // Immediately recalculate remaining time from deadline after background throttling
        const current = new Date();
        setNow(current);
        evaluatePomodoroTick(current);
      }
    };
    const handleBeforeUnload = () => {
      void flushPendingSaves();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [evaluatePomodoroTick, flushPendingSaves]);

  useEffect(() => {
    const interval = setInterval(() => {
      const current = new Date();
      setNow(current);
      evaluatePomodoroTick(current);
    }, 1000);

    return () => clearInterval(interval);
  }, [evaluatePomodoroTick]);

  useEffect(() => {
    if (loading || !settings.notificationsEnabled) return;
    const today = getDhakaDateKey(now);
    const dueRevs = revisionsRef.current.filter(
      (r) => r.status === 'pending' && r.scheduledDateKey <= today
    );
    if (dueRevs.length === 0) return;

    const alreadyNotified = new Set(settings.notifiedRevisionKeys);
    const toNotify = dueRevs.filter((r) => !alreadyNotified.has(`${r.id}_${today}`));
    if (toNotify.length === 0) return;

    (async () => {
      const newlyNotified: string[] = [];
      for (const rev of toNotify.slice(0, 3)) {
        const ch = chaptersRef.current.find((c) => c.id === rev.chapterId);
        const sent = await sendRevisionNotification(rev, ch?.title || 'Chapter');
        if (sent) {
          newlyNotified.push(`${rev.id}_${today}`);
        }
      }
      if (newlyNotified.length > 0) {
        const updatedSettings: StudySettings = {
          ...settingsRef.current,
          notifiedRevisionKeys: Array.from(
            new Set([...settingsRef.current.notifiedRevisionKeys, ...newlyNotified])
          ).slice(-300),
          updatedAt: new Date().toISOString(),
        };
        setSettings(updatedSettings);
        await saveSettings(updatedSettings);
      }
    })();
  }, [loading, now, settings.notificationsEnabled, settings.notifiedRevisionKeys]);

  const todayKey = useMemo(() => getDhakaDateKey(now), [now]);

  // Chapter CRUD
  const addChapters = useCallback(
    async (
      subjectId: SubjectId,
      paperKey: PaperKey,
      titles: string[],
      source: 'preloaded' | 'manual' = 'manual'
    ): Promise<Chapter[]> => {
      const cleaned = titles.map((t) => t.trim()).filter(Boolean);
      if (cleaned.length === 0) return [];
      const existingCount = chaptersRef.current.filter(
        (c) => c.subjectId === subjectId && c.paperKey === paperKey
      ).length;
      const nowIso = new Date().toISOString();
      const created: Chapter[] = cleaned.map((title, idx) => ({
        id: generateId(),
        subjectId,
        paperKey,
        title,
        order: existingCount + idx + 1,
        status: 'not_started',
        priority: 'medium',
        accumulatedSeconds: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        source,
      }));
      setChapters((prev) => [...prev, ...created]);
      await putManyRecords('chapters', created);
      return created;
    },
    []
  );

  const updateChapterTitle = useCallback(async (chapterId: string, title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const ch = chaptersRef.current.find((c) => c.id === chapterId);
    if (!ch) return;
    const updated: Chapter = { ...ch, title: trimmed, updatedAt: new Date().toISOString() };
    setChapters((prev) => prev.map((c) => (c.id === chapterId ? updated : c)));
    await putRecord('chapters', updated);
  }, []);

  const updateChapterPriority = useCallback(async (chapterId: string, priority: PriorityLevel) => {
    const ch = chaptersRef.current.find((c) => c.id === chapterId);
    if (!ch) return;
    const updated: Chapter = { ...ch, priority, updatedAt: new Date().toISOString() };
    setChapters((prev) => prev.map((c) => (c.id === chapterId ? updated : c)));
    await putRecord('chapters', updated);
  }, []);

  const updateChapterStatus = useCallback(
    async (chapterId: string, status: ChapterStatus) => {
      const ch = chaptersRef.current.find((c) => c.id === chapterId);
      if (!ch) return;
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const completionDateKey = getDhakaDateKey(nowDate);

      const updated: Chapter = {
        ...ch,
        status,
        completedAt: status === 'completed' ? ch.completedAt || nowIso : undefined,
        updatedAt: nowIso,
      };
      const nextChapters = chaptersRef.current.map((c) => (c.id === chapterId ? updated : c));
      chaptersRef.current = nextChapters;
      setChapters(nextChapters);
      await putRecord('chapters', updated);

      if (status === 'completed') {
        const existingChapterRevs = revisionsRef.current.filter(
          (r) => r.chapterId === chapterId && !r.topicId
        );
        if (existingChapterRevs.length === 0) {
          const intervals = settingsRef.current.revisionIntervals.length
            ? settingsRef.current.revisionIntervals
            : [1, 3, 7, 30];
          const baseDateKey = ch.completedAt
            ? getDhakaDateKey(ch.completedAt)
            : completionDateKey;
          const firstDays = intervals[0] ?? 1;

          const firstRev: RevisionItem = {
            id: generateId(),
            chapterId: ch.id,
            topicId: null,
            subjectId: ch.subjectId,
            paperKey: ch.paperKey,
            revisionNumber: 1,
            totalRevisions: intervals.length,
            intervalDays: firstDays,
            scheduledDateKey: addDaysToDateKey(baseDateKey, firstDays),
            status: 'pending',
            sourceType: 'chapter',
            sourceCompletedDateKey: baseDateKey,
            postponedCount: 0,
            createdAt: nowIso,
            updatedAt: nowIso,
          };

          const nextRevs = [...revisionsRef.current, firstRev].sort((a, b) =>
            a.scheduledDateKey.localeCompare(b.scheduledDateKey)
          );
          revisionsRef.current = nextRevs;
          setRevisions(nextRevs);
          await putRecord('revisions', firstRev);
          addToast({
            title: 'Chapter completed',
            description: `Revision #1 scheduled for ${firstRev.scheduledDateKey} (+${firstDays}d). Subsequent intervals will chain from completion dates.`,
            tone: 'success',
          });
        }
        if (ch.status !== 'completed') {
          await triggerRainCelebrationIfNew(updated);
        }
      }
    },
    [addToast, triggerRainCelebrationIfNew]
  );

  const deleteChapter = useCallback(async (chapterId: string) => {
    const ch = chaptersRef.current.find((c) => c.id === chapterId);
    if (!ch) return;

    setChapters((prev) => prev.filter((c) => c.id !== chapterId));

    const nextTimers = { ...activeTimersRef.current };
    delete nextTimers[chapterId];
    setActiveChapterTimers(nextTimers);

    const chapterTopicIds = new Set(
      topicsRef.current.filter((t) => t.chapterId === chapterId).map((t) => t.id)
    );
    const nextTopicTimers = { ...activeTopicTimersRef.current };
    let changedTopicTimers = false;
    for (const tid of chapterTopicIds) {
      if (nextTopicTimers[tid]) {
        delete nextTopicTimers[tid];
        changedTopicTimers = true;
      }
    }
    if (changedTopicTimers) {
      setActiveTopicTimers(nextTopicTimers);
    }

    if (
      activePomodoroRef.current?.linkedChapterId === chapterId ||
      (activePomodoroRef.current?.linkedTopicId &&
        chapterTopicIds.has(activePomodoroRef.current.linkedTopicId))
    ) {
      const updatedPom = {
        ...activePomodoroRef.current,
        linkedChapterId:
          activePomodoroRef.current.linkedChapterId === chapterId
            ? null
            : activePomodoroRef.current.linkedChapterId,
        linkedTopicId:
          activePomodoroRef.current.linkedTopicId &&
          chapterTopicIds.has(activePomodoroRef.current.linkedTopicId)
            ? null
            : activePomodoroRef.current.linkedTopicId,
      };
      setActivePomodoro(updatedPom);
      await saveActivePomodoro(updatedPom);
    }

    await Promise.all([
      deleteRecord('chapters', chapterId),
      saveActiveChapterTimers(nextTimers),
      changedTopicTimers ? saveActiveTopicTimers(nextTopicTimers) : Promise.resolve(),
    ]);

    setTopics((prev) => {
      const ids = prev.filter((t) => t.chapterId === chapterId).map((t) => t.id);
      deleteManyRecords('topics', ids);
      return prev.filter((t) => t.chapterId !== chapterId);
    });
    setProblems((prev) => {
      const ids = prev.filter((p) => p.chapterId === chapterId).map((p) => p.id);
      deleteManyRecords('problems', ids);
      return prev.filter((p) => p.chapterId !== chapterId);
    });
    setFormulas((prev) => {
      const ids = prev.filter((f) => f.chapterId === chapterId).map((f) => f.id);
      deleteManyRecords('formulas', ids);
      return prev.filter((f) => f.chapterId !== chapterId);
    });
    setQuestions((prev) => {
      const ids = prev.filter((q) => q.chapterId === chapterId).map((q) => q.id);
      deleteManyRecords('questions', ids);
      return prev.filter((q) => q.chapterId !== chapterId);
    });
    setNotes((prev) => {
      const ids = prev.filter((n) => n.chapterId === chapterId).map((n) => n.id);
      deleteManyRecords('notes', ids);
      return prev.filter((n) => n.chapterId !== chapterId);
    });
    setRevisions((prev) => {
      const ids = prev.filter((r) => r.chapterId === chapterId).map((r) => r.id);
      deleteManyRecords('revisions', ids);
      return prev.filter((r) => r.chapterId !== chapterId);
    });
    setFlashcards((prev) => {
      const ids = prev.filter((f) => f.chapterId === chapterId).map((f) => f.id);
      deleteManyRecords('flashcards', ids);
      return prev.filter((f) => f.chapterId !== chapterId);
    });
    setMistakes((prev) => {
      const ids = prev.filter((m) => m.chapterId === chapterId).map((m) => m.id);
      deleteManyRecords('mistakes', ids);
      return prev.filter((m) => m.chapterId !== chapterId);
    });
  }, []);

  // Topic updates & ordering (catalog preloaded from HSC_Chapter_Topic_List PDF)
  const updateTopic = useCallback(
    async (
      topicId: string,
      patch: Partial<
        Pick<
          Topic,
          'title' | 'description' | 'status' | 'completed' | 'order' | 'pinned' | 'archived' | 'tags'
        >
      >
    ) => {
      const existing = topicsRef.current.find((t) => t.id === topicId);
      if (!existing) return;
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const nextStatus: TopicStatus =
        patch.status !== undefined
          ? patch.status
          : patch.completed !== undefined
            ? patch.completed
              ? 'completed'
              : (existing.accumulatedSeconds || 0) > 0
                ? 'in_progress'
                : 'not_started'
            : existing.status;
      const nextCompleted = nextStatus === 'completed';
      const statusChanged = patch.status !== undefined || patch.completed !== undefined;
      const updatedItem: Topic = {
        ...existing,
        ...patch,
        status: nextStatus,
        completed: nextCompleted,
        title: patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
        completedAt: statusChanged
          ? nextCompleted
            ? existing.completedAt || nowIso
            : undefined
          : existing.completedAt,
        updatedAt: nowIso,
      };
      const nextTopics = topicsRef.current.map((t) => (t.id === topicId ? updatedItem : t));
      topicsRef.current = nextTopics;
      setTopics(nextTopics);

      const puts: Array<{ store: CollectionStoreName; value: unknown }> = [
        { store: 'topics', value: updatedItem },
      ];
      const createdRevisions: RevisionItem[] = [];
      const intervals = settingsRef.current.revisionIntervals.length
        ? settingsRef.current.revisionIntervals
        : [1, 3, 7, 30];

      // Auto-schedule Stage 1 topic revision when completed and no revisions exist for this topic yet
      if (nextCompleted) {
        const hasTopicRevs = revisionsRef.current.some((r) => r.topicId === updatedItem.id);
        if (!hasTopicRevs) {
          const baseDateKey = getDhakaDateKey(updatedItem.completedAt || nowDate);
          const firstDays = intervals[0] ?? 1;
          createdRevisions.push({
            id: generateId(),
            chapterId: updatedItem.chapterId,
            topicId: updatedItem.id,
            subjectId: updatedItem.subjectId,
            paperKey: updatedItem.paperKey,
            revisionNumber: 1,
            totalRevisions: intervals.length,
            intervalDays: firstDays,
            scheduledDateKey: addDaysToDateKey(baseDateKey, firstDays),
            status: 'pending',
            sourceType: 'topic',
            sourceCompletedDateKey: baseDateKey,
            postponedCount: 0,
            createdAt: nowIso,
            updatedAt: nowIso,
          });
        }
      }

      // Sync parent chapter completion & chapter-level revision Stage 1 automatically
      const parentChapter = chaptersRef.current.find((c) => c.id === existing.chapterId);
      const activeChapterTopics = nextTopics.filter(
        (t) => t.chapterId === existing.chapterId && !t.archived
      );
      const allTopicsCompleted =
        activeChapterTopics.length > 0 &&
        activeChapterTopics.every((t) => t.completed || t.status === 'completed');

      let autoCompletedChapter = false;
      let autoCompletedChapterRef: Chapter | null = null;
      if (parentChapter) {
        let updatedCh: Chapter | null = null;
        if (allTopicsCompleted && parentChapter.status !== 'completed') {
          updatedCh = {
            ...parentChapter,
            status: 'completed',
            firstStudiedAt: parentChapter.firstStudiedAt || nowIso,
            completedAt: parentChapter.completedAt || nowIso,
            updatedAt: nowIso,
          };
          autoCompletedChapter = true;
          autoCompletedChapterRef = updatedCh;

          const hasChapterRevs = revisionsRef.current.some(
            (r) => r.chapterId === parentChapter.id && !r.topicId
          );
          if (!hasChapterRevs) {
            const chBaseDateKey = getDhakaDateKey(updatedCh.completedAt || nowDate);
            const firstDays = intervals[0] ?? 1;
            createdRevisions.push({
              id: generateId(),
              chapterId: parentChapter.id,
              topicId: null,
              subjectId: parentChapter.subjectId,
              paperKey: parentChapter.paperKey,
              revisionNumber: 1,
              totalRevisions: intervals.length,
              intervalDays: firstDays,
              scheduledDateKey: addDaysToDateKey(chBaseDateKey, firstDays),
              status: 'pending',
              sourceType: 'chapter',
              sourceCompletedDateKey: chBaseDateKey,
              postponedCount: 0,
              createdAt: nowIso,
              updatedAt: nowIso,
            });
          }
        } else if (!nextCompleted && parentChapter.status === 'completed') {
          updatedCh = {
            ...parentChapter,
            status: 'in_progress',
            updatedAt: nowIso,
          };
        } else if (nextCompleted && parentChapter.status === 'not_started') {
          updatedCh = {
            ...parentChapter,
            status: 'in_progress',
            firstStudiedAt: parentChapter.firstStudiedAt || nowIso,
            updatedAt: nowIso,
          };
        }

        if (updatedCh) {
          const nextChapters = chaptersRef.current.map((c) =>
            c.id === updatedCh!.id ? updatedCh! : c
          );
          chaptersRef.current = nextChapters;
          setChapters(nextChapters);
          puts.push({ store: 'chapters', value: updatedCh });
        }
      }

      if (createdRevisions.length > 0) {
        const nextRevs = [...revisionsRef.current, ...createdRevisions].sort((a, b) =>
          a.scheduledDateKey.localeCompare(b.scheduledDateKey)
        );
        revisionsRef.current = nextRevs;
        setRevisions(nextRevs);
        for (const rev of createdRevisions) {
          puts.push({ store: 'revisions', value: rev });
        }
      }

      await runAtomicBatch({ puts });

      if (autoCompletedChapter) {
        addToast({
          title: 'Topic & Chapter completed',
          description: `All topics finished. Next spaced revision scheduled cleanly.`,
          tone: 'success',
        });
        if (autoCompletedChapterRef) {
          await triggerRainCelebrationIfNew(autoCompletedChapterRef);
        }
      } else if (createdRevisions.length > 0) {
        addToast({
          title: 'Topic revision scheduled',
          description: `Revision #1 scheduled for ${createdRevisions[0].scheduledDateKey} (+${createdRevisions[0].intervalDays}d).`,
          tone: 'success',
        });
      }
    },
    [addToast, triggerRainCelebrationIfNew]
  );

  const reorderTopics = useCallback(async (chapterId: string, orderedIds: string[]) => {
    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
    const nowIso = new Date().toISOString();
    const toPersist: Topic[] = [];
    setTopics((prev) => {
      const next = prev.map((t) => {
        if (t.chapterId !== chapterId) return t;
        const nextOrder = orderMap.get(t.id);
        if (nextOrder === undefined || nextOrder === t.order) return t;
        const updated = { ...t, order: nextOrder, updatedAt: nowIso };
        toPersist.push(updated);
        return updated;
      });
      return next.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt.localeCompare(b.createdAt));
    });
    if (toPersist.length > 0) {
      await putManyRecords('topics', toPersist);
    }
  }, []);

  const deleteTopic = useCallback(async (topicId: string) => {
    setTopics((prev) => prev.filter((t) => t.id !== topicId));
    if (activeTopicTimersRef.current[topicId]) {
      const nextTopicTimers = { ...activeTopicTimersRef.current };
      delete nextTopicTimers[topicId];
      setActiveTopicTimers(nextTopicTimers);
      await saveActiveTopicTimers(nextTopicTimers);
    }
    if (activePomodoroRef.current?.linkedTopicId === topicId) {
      const nextPom = { ...activePomodoroRef.current, linkedTopicId: null };
      setActivePomodoro(nextPom);
      await saveActivePomodoro(nextPom);
    }
    await deleteRecord('topics', topicId);
  }, []);

  // Problem CRUD
  const addProblem = useCallback(
    async (
      chapterId: string,
      data: {
        title: string;
        struggleReason: string;
        solution: string;
        solved: boolean;
        tags?: string[];
        topicId?: string | null;
      }
    ) => {
      const ch = chaptersRef.current.find((c) => c.id === chapterId);
      if (!ch || !data.title.trim()) return;
      const nowIso = new Date().toISOString();
      const item: StudyProblem = {
        id: generateId(),
        chapterId,
        topicId: data.topicId ?? null,
        subjectId: ch.subjectId,
        paperKey: ch.paperKey,
        title: data.title.trim(),
        struggleReason: data.struggleReason.trim(),
        solution: data.solution.trim(),
        solved: data.solved,
        pinned: false,
        archived: false,
        tags: data.tags || [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setProblems((prev) => [item, ...prev]);
      await putRecord('problems', item);
    },
    []
  );

  const updateProblem = useCallback(
    async (
      problemId: string,
      patch: Partial<
        Pick<
          StudyProblem,
          'title' | 'struggleReason' | 'solution' | 'solved' | 'pinned' | 'archived' | 'tags'
        >
      >
    ) => {
      const existing = problemsRef.current.find((p) => p.id === problemId);
      if (!existing) return;
      const updatedItem: StudyProblem = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      const next = problemsRef.current.map((p) => (p.id === problemId ? updatedItem : p));
      problemsRef.current = next;
      setProblems(next);
      await putRecord('problems', updatedItem);
    },
    []
  );

  const deleteProblem = useCallback(async (problemId: string) => {
    setProblems((prev) => prev.filter((p) => p.id !== problemId));
    await deleteRecord('problems', problemId);
  }, []);

  // Formula CRUD
  const addFormula = useCallback(
    async (
      chapterId: string,
      data: {
        title: string;
        content: string;
        explanation: string;
        needsRevision?: boolean;
        tags?: string[];
        topicId?: string | null;
      }
    ) => {
      const ch = chaptersRef.current.find((c) => c.id === chapterId);
      if (!ch || !data.title.trim() || !data.content.trim()) return;
      const nowIso = new Date().toISOString();
      const item: FormulaItem = {
        id: generateId(),
        chapterId,
        topicId: data.topicId ?? null,
        subjectId: ch.subjectId,
        paperKey: ch.paperKey,
        title: data.title.trim(),
        content: data.content.trim(),
        explanation: data.explanation.trim(),
        needsRevision: Boolean(data.needsRevision),
        pinned: false,
        archived: false,
        tags: data.tags || [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setFormulas((prev) => [item, ...prev]);
      await putRecord('formulas', item);
    },
    []
  );

  const updateFormula = useCallback(
    async (
      formulaId: string,
      patch: Partial<
        Pick<
          FormulaItem,
          | 'title'
          | 'content'
          | 'explanation'
          | 'needsRevision'
          | 'lastPracticedAt'
          | 'pinned'
          | 'archived'
          | 'tags'
        >
      >
    ) => {
      const existing = formulasRef.current.find((f) => f.id === formulaId);
      if (!existing) return;
      const updatedItem: FormulaItem = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      const next = formulasRef.current.map((f) => (f.id === formulaId ? updatedItem : f));
      formulasRef.current = next;
      setFormulas(next);
      await putRecord('formulas', updatedItem);
    },
    []
  );

  const deleteFormula = useCallback(async (formulaId: string) => {
    setFormulas((prev) => prev.filter((f) => f.id !== formulaId));
    await deleteRecord('formulas', formulaId);
  }, []);

  // Difficult Questions CRUD
  const addQuestion = useCallback(
    async (
      chapterId: string,
      data: {
        title: string;
        description: string;
        solution: string;
        solved: boolean;
        markedForRevision?: boolean;
        tags?: string[];
        topicId?: string | null;
      }
    ) => {
      const ch = chaptersRef.current.find((c) => c.id === chapterId);
      if (!ch || !data.title.trim()) return;
      const nowIso = new Date().toISOString();
      const item: DifficultQuestion = {
        id: generateId(),
        chapterId,
        topicId: data.topicId ?? null,
        subjectId: ch.subjectId,
        paperKey: ch.paperKey,
        title: data.title.trim(),
        description: data.description.trim(),
        solution: data.solution.trim(),
        solved: data.solved,
        markedForRevision: data.markedForRevision ?? true,
        difficultyCount: 1,
        pinned: false,
        archived: false,
        tags: data.tags || [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setQuestions((prev) => [item, ...prev]);
      await putRecord('questions', item);
    },
    []
  );

  const updateQuestion = useCallback(
    async (
      questionId: string,
      patch: Partial<
        Pick<
          DifficultQuestion,
          | 'title'
          | 'description'
          | 'solution'
          | 'solved'
          | 'markedForRevision'
          | 'difficultyCount'
          | 'pinned'
          | 'archived'
          | 'tags'
        >
      >
    ) => {
      const existing = questionsRef.current.find((q) => q.id === questionId);
      if (!existing) return;
      const updatedItem: DifficultQuestion = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      const next = questionsRef.current.map((q) => (q.id === questionId ? updatedItem : q));
      questionsRef.current = next;
      setQuestions(next);
      await putRecord('questions', updatedItem);
    },
    []
  );

  const deleteQuestion = useCallback(async (questionId: string) => {
    setQuestions((prev) => prev.filter((q) => q.id !== questionId));
    await deleteRecord('questions', questionId);
  }, []);

  // Notes CRUD
  const addNote = useCallback(
    async (
      chapterId: string,
      data: { title: string; content: string; pinned?: boolean; tags?: string[]; topicId?: string | null }
    ) => {
      const ch = chaptersRef.current.find((c) => c.id === chapterId);
      if (!ch || (!data.title.trim() && !data.content.trim())) return;
      const nowIso = new Date().toISOString();
      const item: ChapterNote = {
        id: generateId(),
        chapterId,
        topicId: data.topicId ?? null,
        subjectId: ch.subjectId,
        paperKey: ch.paperKey,
        title: data.title.trim(),
        content: data.content,
        pinned: Boolean(data.pinned),
        archived: false,
        tags: data.tags || [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setNotes((prev) =>
        [item, ...prev].sort(
          (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt)
        )
      );
      await putRecord('notes', item);
    },
    []
  );

  const updateNote = useCallback(
    async (
      noteId: string,
      patch: Partial<Pick<ChapterNote, 'title' | 'content' | 'pinned' | 'archived' | 'tags'>>
    ) => {
      const existing = notesRef.current.find((n) => n.id === noteId);
      if (!existing) return;
      const updatedItem: ChapterNote = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      const next = notesRef.current
        .map((n) => (n.id === noteId ? updatedItem : n))
        .sort(
          (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt)
        );
      notesRef.current = next;
      setNotes(next);
      await putRecord('notes', updatedItem);
    },
    []
  );

  const deleteNote = useCallback(async (noteId: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    await deleteRecord('notes', noteId);
  }, []);

  const updateSessionReflection = useCallback(
    async (
      sessionId: string,
      reflection: StudySession['reflection'],
      options?: { silent?: boolean }
    ) => {
      const existing = sessionsRef.current.find((s) => s.id === sessionId);
      if (!existing) return;
      const updated: StudySession = { ...existing, reflection };
      const next = sessionsRef.current.map((s) => (s.id === sessionId ? updated : s));
      sessionsRef.current = next;
      setSessions(next);
      await putRecord('sessions', updated);
      if (!options?.silent) {
        addToast({ title: 'Session reflection saved', tone: 'success' });
      }
    },
    [addToast]
  );

  // Timers (zero double-counting)
  const pauseAllRunningChapterTimers = useCallback(
    async (exceptChapterId?: string): Promise<Record<string, ActiveChapterTimer>> => {
      const currentMs = Date.now();
      const next = { ...activeTimersRef.current };
      let pausedAny = false;

      for (const [cid, t] of Object.entries(next)) {
        if (cid !== exceptChapterId && t.status === 'running') {
          const extra = t.runStartedAtMs
            ? Math.max(0, Math.floor((currentMs - t.runStartedAtMs) / 1000))
            : 0;
          next[cid] = {
            ...t,
            status: 'paused',
            accumulatedBeforeRunSeconds: t.accumulatedBeforeRunSeconds + extra,
            runStartedAtMs: null,
          };
          pausedAny = true;
        }
      }

      if (pausedAny) {
        setActiveChapterTimers(next);
        await saveActiveChapterTimers(next);
      }
      return next;
    },
    []
  );

  const pauseAllRunningTopicTimers = useCallback(
    async (exceptTopicId?: string): Promise<Record<string, ActiveTopicTimer>> => {
      const currentMs = Date.now();
      const next = { ...activeTopicTimersRef.current };
      let pausedAny = false;

      for (const [tid, t] of Object.entries(next)) {
        if (tid !== exceptTopicId && t.status === 'running') {
          const extra = t.runStartedAtMs
            ? Math.max(0, Math.floor((currentMs - t.runStartedAtMs) / 1000))
            : 0;
          next[tid] = {
            ...t,
            status: 'paused',
            accumulatedBeforeRunSeconds: t.accumulatedBeforeRunSeconds + extra,
            runStartedAtMs: null,
          };
          pausedAny = true;
        }
      }

      if (pausedAny) {
        setActiveTopicTimers(next);
        await saveActiveTopicTimers(next);
      }
      return next;
    },
    []
  );

  const pauseRunningPomodoroIfNeeded = useCallback(async () => {
    const pom = activePomodoroRef.current;
    if (pom && pom.status === 'running' && pom.mode === 'focus') {
      const currentMs = Date.now();
      const elapsed = computePomodoroElapsed(pom, currentMs);
      const nextPom: ActivePomodoroState = {
        ...pom,
        status: 'paused',
        accumulatedBeforeRunSeconds: elapsed,
        runStartedAtMs: null,
        activeFocusSessionId: pom.activeFocusSessionId || generateId(),
        flushedFocusSeconds: elapsed >= 1 ? elapsed : pom.flushedFocusSeconds || 0,
      };
      await flushActivePomodoroProgress({
        markCompleted: false,
        overrideElapsedSeconds: elapsed,
        nextPomState: nextPom,
        nowMs: currentMs,
      });
      addToast({
        title: 'Pomodoro paused',
        description: 'Paused focus timer and saved progress automatically.',
        tone: 'info',
      });
    }
  }, [addToast, computePomodoroElapsed, flushActivePomodoroProgress]);

  const getTopicTimerElapsedSeconds = useCallback(
    (topicId: string): number => {
      const t = activeTopicTimers[topicId];
      if (!t) return 0;
      if (t.status === 'running' && t.runStartedAtMs) {
        return (
          t.accumulatedBeforeRunSeconds +
          Math.max(0, Math.floor((now.getTime() - t.runStartedAtMs) / 1000))
        );
      }
      return t.accumulatedBeforeRunSeconds;
    },
    [activeTopicTimers, now]
  );

  const startTopicTimer = useCallback(
    async (topicId: string) => {
      const topic = topicsRef.current.find((t) => t.id === topicId);
      if (!topic) return;
      const existing = activeTopicTimersRef.current[topicId];
      if (existing && existing.status === 'running') return;

      await pauseRunningPomodoroIfNeeded();
      await pauseAllRunningChapterTimers();
      const baseTopicTimers = await pauseAllRunningTopicTimers(topicId);

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      const nextTimer: ActiveTopicTimer = existing
        ? {
            ...existing,
            status: 'running',
            runStartedAtMs: nowMs,
          }
        : {
            topicId,
            chapterId: topic.chapterId,
            status: 'running',
            accumulatedBeforeRunSeconds: 0,
            runStartedAtMs: nowMs,
            sessionStartedAtIso: nowIso,
          };

      const updatedMap = { ...baseTopicTimers, [topicId]: nextTimer };
      setActiveTopicTimers(updatedMap);
      await saveActiveTopicTimers(updatedMap);

      if (
        topic.status === 'not_started' ||
        !topic.firstStudiedAt ||
        topic.lastStudiedAt !== nowIso
      ) {
        const nextStatus: TopicStatus =
          topic.status === 'not_started' ? 'in_progress' : topic.status;
        const updatedTopic: Topic = {
          ...topic,
          status: nextStatus,
          completed: nextStatus === 'completed',
          firstStudiedAt: topic.firstStudiedAt || nowIso,
          lastStudiedAt: nowIso,
          updatedAt: nowIso,
        };
        const nextTopics = topicsRef.current.map((t) => (t.id === topicId ? updatedTopic : t));
        topicsRef.current = nextTopics;
        setTopics(nextTopics);
        await putRecord('topics', updatedTopic);
      }

      const ch = chaptersRef.current.find((c) => c.id === topic.chapterId);
      if (ch && ch.status === 'not_started') {
        const updatedCh: Chapter = {
          ...ch,
          status: 'in_progress',
          firstStudiedAt: ch.firstStudiedAt || nowIso,
          updatedAt: nowIso,
        };
        setChapters((prev) => prev.map((c) => (c.id === ch.id ? updatedCh : c)));
        await putRecord('chapters', updatedCh);
      }
    },
    [pauseAllRunningChapterTimers, pauseAllRunningTopicTimers, pauseRunningPomodoroIfNeeded]
  );

  const pauseTopicTimer = useCallback(async (topicId: string) => {
    const existing = activeTopicTimersRef.current[topicId];
    if (!existing || existing.status !== 'running') return;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const extra = existing.runStartedAtMs
      ? Math.max(0, Math.floor((nowMs - existing.runStartedAtMs) / 1000))
      : 0;
    const updatedMap = {
      ...activeTopicTimersRef.current,
      [topicId]: {
        ...existing,
        status: 'paused' as const,
        accumulatedBeforeRunSeconds: existing.accumulatedBeforeRunSeconds + extra,
        runStartedAtMs: null,
      },
    };
    activeTopicTimersRef.current = updatedMap;
    setActiveTopicTimers(updatedMap);

    const topic = topicsRef.current.find((t) => t.id === topicId);
    if (topic) {
      const updatedTopic: Topic = {
        ...topic,
        lastStudiedAt: nowIso,
        updatedAt: nowIso,
      };
      const nextTopics = topicsRef.current.map((t) => (t.id === topicId ? updatedTopic : t));
      topicsRef.current = nextTopics;
      setTopics(nextTopics);
      await runAtomicBatch({
        puts: [{ store: 'topics', value: updatedTopic }],
        activeTopicTimers: updatedMap,
      });
    } else {
      await saveActiveTopicTimers(updatedMap);
    }
  }, []);

  const resumeTopicTimer = useCallback(
    async (topicId: string) => {
      await startTopicTimer(topicId);
    },
    [startTopicTimer]
  );

  const stopAndSaveTopicTimer = useCallback(
    async (topicId: string) => {
      const existing = activeTopicTimersRef.current[topicId];
      if (!existing) return;

      const currentMs = Date.now();
      const extra =
        existing.status === 'running' && existing.runStartedAtMs
          ? Math.max(0, Math.floor((currentMs - existing.runStartedAtMs) / 1000))
          : 0;
      const totalDuration = existing.accumulatedBeforeRunSeconds + extra;

      const updatedMap = { ...activeTopicTimersRef.current };
      delete updatedMap[topicId];
      activeTopicTimersRef.current = updatedMap;
      setActiveTopicTimers(updatedMap);

      if (totalDuration < 1) {
        await saveActiveTopicTimers(updatedMap);
        addToast({
          title: 'Topic timer stopped',
          description: 'No elapsed seconds to save.',
          tone: 'info',
        });
        return;
      }

      const topic = topicsRef.current.find((t) => t.id === topicId);
      if (!topic) {
        await saveActiveTopicTimers(updatedMap);
        return;
      }

      const nowDate = new Date(currentMs);
      const nowIso = nowDate.toISOString();
      const session: StudySession = {
        id: generateId(),
        chapterId: topic.chapterId,
        topicId: topic.id,
        subjectId: topic.subjectId,
        paperKey: topic.paperKey,
        source: 'topic_timer',
        durationSeconds: totalDuration,
        dateKey: getDhakaDateKey(nowDate),
        startedAt: existing.sessionStartedAtIso,
        endedAt: nowIso,
      };

      const nextStatus: TopicStatus =
        topic.status === 'not_started' ? 'in_progress' : topic.status;
      const updatedTopic: Topic = {
        ...topic,
        accumulatedSeconds: (topic.accumulatedSeconds || 0) + totalDuration,
        firstStudiedAt: topic.firstStudiedAt || existing.sessionStartedAtIso,
        lastStudiedAt: nowIso,
        status: nextStatus,
        completed: nextStatus === 'completed',
        updatedAt: nowIso,
      };

      const nextSessions = [session, ...sessionsRef.current];
      sessionsRef.current = nextSessions;
      setSessions(nextSessions);

      const nextTopics = topicsRef.current.map((t) =>
        t.id === topic.id ? updatedTopic : t
      );
      topicsRef.current = nextTopics;
      setTopics(nextTopics);

      const puts: Array<{ store: CollectionStoreName; value: unknown }> = [
        { store: 'sessions', value: session },
        { store: 'topics', value: updatedTopic },
      ];

      const ch = chaptersRef.current.find((c) => c.id === topic.chapterId);
      if (ch && ch.status === 'not_started') {
        const updatedCh: Chapter = {
          ...ch,
          firstStudiedAt: ch.firstStudiedAt || existing.sessionStartedAtIso,
          status: 'in_progress',
          updatedAt: nowIso,
        };
        const nextChapters = chaptersRef.current.map((c) =>
          c.id === ch.id ? updatedCh : c
        );
        chaptersRef.current = nextChapters;
        setChapters(nextChapters);
        puts.push({ store: 'chapters', value: updatedCh });
      }

      const flourishCheck = reconcileFlourishWithSessions(
        flourishStateRef.current,
        nextSessions,
        nowIso,
        pomodoroRecordsRef.current
      );
      if (flourishCheck.changed) {
        flourishStateRef.current = flourishCheck.nextState;
        setFlourishState(flourishCheck.nextState);
      }
      if (flourishCheck.newlyUnlockedStage) {
        const st = flourishCheck.newlyUnlockedStage;
        enqueueCelebration({
          id: `celebrate_flourish_${st.id}`,
          kind: 'flourish_stage',
          title: `FLOURISH Stage ${st.stageNumber}: ${st.name}`,
          subtitle: st.subtitle,
          description: st.description,
          badgeLabel: `${Math.round(st.minMinutes / 60)}h Verified Study`,
          stageNumber: st.stageNumber,
        });
      } else if (flourishCheck.newlyUnlockedMilestone) {
        const m = flourishCheck.newlyUnlockedMilestone;
        addToast({
          title: `Universe Milestone: ${m.title}`,
          description: m.description,
          tone: 'success',
        });
      }

      await runAtomicBatch({
        puts,
        flourishState: flourishCheck.changed ? flourishCheck.nextState : undefined,
        activeTopicTimers: updatedMap,
      });

      addToast({
        title: 'Topic session saved',
        description: `Recorded ${Math.floor(totalDuration / 60)}m ${totalDuration % 60}s to ${topic.title}.`,
        tone: 'success',
      });
    },
    [addToast, enqueueCelebration]
  );

  const resetTopicTimer = useCallback(
    async (topicId: string) => {
      const updatedMap = { ...activeTopicTimersRef.current };
      delete updatedMap[topicId];
      setActiveTopicTimers(updatedMap);
      await saveActiveTopicTimers(updatedMap);
      addToast({ title: 'Topic timer reset', tone: 'info' });
    },
    [addToast]
  );

  const getChapterTimerElapsedSeconds = useCallback(
    (chapterId: string): number => {
      const t = activeChapterTimers[chapterId];
      if (!t) return 0;
      if (t.status === 'running' && t.runStartedAtMs) {
        return (
          t.accumulatedBeforeRunSeconds +
          Math.max(0, Math.floor((now.getTime() - t.runStartedAtMs) / 1000))
        );
      }
      return t.accumulatedBeforeRunSeconds;
    },
    [activeChapterTimers, now]
  );

  const startChapterTimer = useCallback(
    async (chapterId: string) => {
      const existing = activeTimersRef.current[chapterId];
      if (existing && existing.status === 'running') return;

      await pauseRunningPomodoroIfNeeded();
      await pauseAllRunningTopicTimers();
      const baseTimers = await pauseAllRunningChapterTimers(chapterId);

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      const nextTimer: ActiveChapterTimer = existing
        ? {
            ...existing,
            status: 'running',
            runStartedAtMs: nowMs,
          }
        : {
            chapterId,
            status: 'running',
            accumulatedBeforeRunSeconds: 0,
            runStartedAtMs: nowMs,
            sessionStartedAtIso: nowIso,
          };

      const updatedMap = { ...baseTimers, [chapterId]: nextTimer };
      setActiveChapterTimers(updatedMap);
      await saveActiveChapterTimers(updatedMap);

      const ch = chaptersRef.current.find((c) => c.id === chapterId);
      if (ch && ch.status === 'not_started') {
        const updatedCh: Chapter = {
          ...ch,
          status: 'in_progress',
          firstStudiedAt: ch.firstStudiedAt || nowIso,
          updatedAt: nowIso,
        };
        setChapters((prev) => prev.map((c) => (c.id === chapterId ? updatedCh : c)));
        await putRecord('chapters', updatedCh);
      }
    },
    [pauseAllRunningChapterTimers, pauseAllRunningTopicTimers, pauseRunningPomodoroIfNeeded]
  );

  const pauseChapterTimer = useCallback(async (chapterId: string) => {
    const existing = activeTimersRef.current[chapterId];
    if (!existing || existing.status !== 'running') return;
    const extra = existing.runStartedAtMs
      ? Math.max(0, Math.floor((Date.now() - existing.runStartedAtMs) / 1000))
      : 0;
    const updatedMap = {
      ...activeTimersRef.current,
      [chapterId]: {
        ...existing,
        status: 'paused' as const,
        accumulatedBeforeRunSeconds: existing.accumulatedBeforeRunSeconds + extra,
        runStartedAtMs: null,
      },
    };
    setActiveChapterTimers(updatedMap);
    await saveActiveChapterTimers(updatedMap);
  }, []);

  const resumeChapterTimer = useCallback(
    async (chapterId: string) => {
      await startChapterTimer(chapterId);
    },
    [startChapterTimer]
  );

  const stopAndSaveChapterTimer = useCallback(
    async (chapterId: string) => {
      const existing = activeTimersRef.current[chapterId];
      if (!existing) return;

      const currentMs = Date.now();
      const extra =
        existing.status === 'running' && existing.runStartedAtMs
          ? Math.max(0, Math.floor((currentMs - existing.runStartedAtMs) / 1000))
          : 0;
      const totalDuration = existing.accumulatedBeforeRunSeconds + extra;

      const updatedMap = { ...activeTimersRef.current };
      delete updatedMap[chapterId];
      setActiveChapterTimers(updatedMap);
      await saveActiveChapterTimers(updatedMap);

      if (totalDuration < 1) {
        addToast({ title: 'Timer stopped', description: 'No elapsed seconds to save.', tone: 'info' });
        return;
      }

      const ch = chaptersRef.current.find((c) => c.id === chapterId);
      if (!ch) return;

      const nowDate = new Date(currentMs);
      const nowIso = nowDate.toISOString();
      const session: StudySession = {
        id: generateId(),
        chapterId: ch.id,
        subjectId: ch.subjectId,
        paperKey: ch.paperKey,
        source: 'chapter_timer',
        durationSeconds: totalDuration,
        dateKey: getDhakaDateKey(nowDate),
        startedAt: existing.sessionStartedAtIso,
        endedAt: nowIso,
      };

      const updatedCh: Chapter = {
        ...ch,
        accumulatedSeconds: ch.accumulatedSeconds + totalDuration,
        firstStudiedAt: ch.firstStudiedAt || existing.sessionStartedAtIso,
        status: ch.status === 'not_started' ? 'in_progress' : ch.status,
        updatedAt: nowIso,
      };

      const nextSessions = [session, ...sessionsRef.current];
      sessionsRef.current = nextSessions;
      setSessions(nextSessions);
      setChapters((prev) => prev.map((c) => (c.id === ch.id ? updatedCh : c)));

      const flourishCheck = reconcileFlourishWithSessions(
        flourishStateRef.current,
        nextSessions,
        nowIso,
        pomodoroRecordsRef.current
      );
      if (flourishCheck.changed) {
        flourishStateRef.current = flourishCheck.nextState;
        setFlourishState(flourishCheck.nextState);
      }
      if (flourishCheck.newlyUnlockedStage) {
        const st = flourishCheck.newlyUnlockedStage;
        enqueueCelebration({
          id: `celebrate_flourish_${st.id}`,
          kind: 'flourish_stage',
          title: `FLOURISH Stage ${st.stageNumber}: ${st.name}`,
          subtitle: st.subtitle,
          description: st.description,
          badgeLabel: `${Math.round(st.minMinutes / 60)}h Verified Study`,
          stageNumber: st.stageNumber,
        });
      } else if (flourishCheck.newlyUnlockedMilestone) {
        const m = flourishCheck.newlyUnlockedMilestone;
        addToast({
          title: `Universe Milestone: ${m.title}`,
          description: m.description,
          tone: 'success',
        });
      }

      await runAtomicBatch({
        puts: [
          { store: 'sessions', value: session },
          { store: 'chapters', value: updatedCh },
        ],
        flourishState: flourishCheck.changed ? flourishCheck.nextState : undefined,
      });

      addToast({
        title: 'Study session saved',
        description: `Recorded ${Math.floor(totalDuration / 60)}m ${totalDuration % 60}s to ${ch.title}.`,
        tone: 'success',
      });
    },
    [addToast, enqueueCelebration]
  );

  const resetChapterTimer = useCallback(
    async (chapterId: string) => {
      const updatedMap = { ...activeTimersRef.current };
      delete updatedMap[chapterId];
      setActiveChapterTimers(updatedMap);
      await saveActiveChapterTimers(updatedMap);
      addToast({ title: 'Chapter timer reset', tone: 'info' });
    },
    [addToast]
  );

  // Pomodoro Controls
  const getPomodoroElapsedSeconds = useCallback(() => {
    return computePomodoroElapsed(activePomodoro, now.getTime());
  }, [activePomodoro, computePomodoroElapsed, now]);

  const startPomodoro = useCallback(
    async (linkedChapterId?: string | null, linkedTopicId?: string | null) => {
      const currentPom = activePomodoroRef.current;
      const focusMins =
        currentPom?.focusDurationMinutes || settingsRef.current.pomodoroFocusMinutes || 50;
      const breakMins =
        currentPom?.breakDurationMinutes || settingsRef.current.pomodoroBreakMinutes || 10;

      await pauseAllRunningChapterTimers();
      await pauseAllRunningTopicTimers();

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      const resolvedTopicId =
        linkedTopicId !== undefined ? linkedTopicId : currentPom?.linkedTopicId ?? null;
      const linkedTopic = resolvedTopicId
        ? topicsRef.current.find((t) => t.id === resolvedTopicId) || null
        : null;
      const resolvedChapterId = linkedTopic
        ? linkedTopic.chapterId
        : linkedChapterId !== undefined
          ? linkedChapterId
          : currentPom?.linkedChapterId ?? null;

      const isResumingPaused = currentPom?.status === 'paused';
      const nextPom: ActivePomodoroState = {
        mode: isResumingPaused ? currentPom.mode : 'focus',
        status: 'running',
        focusDurationMinutes: focusMins,
        breakDurationMinutes: breakMins,
        accumulatedBeforeRunSeconds: isResumingPaused
          ? currentPom.accumulatedBeforeRunSeconds
          : 0,
        runStartedAtMs: nowMs,
        sessionStartedAtIso: isResumingPaused
          ? currentPom.sessionStartedAtIso || nowIso
          : nowIso,
        linkedChapterId: resolvedChapterId,
        linkedTopicId: resolvedTopicId,
        sessionNotes: currentPom?.sessionNotes || '',
        activeFocusSessionId: isResumingPaused
          ? currentPom.activeFocusSessionId || generateId()
          : generateId(),
        flushedFocusSeconds: isResumingPaused ? currentPom.flushedFocusSeconds || 0 : 0,
      };

      activePomodoroRef.current = nextPom;
      setActivePomodoro(nextPom);
      await saveActivePomodoro(nextPom);
    },
    [pauseAllRunningChapterTimers, pauseAllRunningTopicTimers]
  );

  const pausePomodoro = useCallback(async () => {
    const pom = activePomodoroRef.current;
    if (!pom || pom.status !== 'running') return;
    const nowMs = Date.now();
    const elapsed = computePomodoroElapsed(pom, nowMs);
    const nextPom: ActivePomodoroState = {
      ...pom,
      status: 'paused',
      accumulatedBeforeRunSeconds: elapsed,
      runStartedAtMs: null,
      activeFocusSessionId:
        pom.mode === 'focus' ? pom.activeFocusSessionId || generateId() : pom.activeFocusSessionId,
      flushedFocusSeconds:
        pom.mode === 'focus' && elapsed >= 1 ? elapsed : pom.flushedFocusSeconds || 0,
    };

    if (pom.mode === 'focus' && elapsed >= 1) {
      await flushActivePomodoroProgress({
        markCompleted: false,
        overrideElapsedSeconds: elapsed,
        nextPomState: nextPom,
        nowMs,
      });
    } else {
      activePomodoroRef.current = nextPom;
      setActivePomodoro(nextPom);
      await saveActivePomodoro(nextPom);
    }
  }, [computePomodoroElapsed, flushActivePomodoroProgress]);

  const resumePomodoro = useCallback(async () => {
    const pom = activePomodoroRef.current;
    if (!pom || pom.status !== 'paused') return;
    if (pom.mode === 'focus') {
      await pauseAllRunningChapterTimers();
      await pauseAllRunningTopicTimers();
    }
    const nextPom: ActivePomodoroState = {
      ...pom,
      status: 'running',
      runStartedAtMs: Date.now(),
      activeFocusSessionId:
        pom.mode === 'focus' ? pom.activeFocusSessionId || generateId() : pom.activeFocusSessionId,
    };
    activePomodoroRef.current = nextPom;
    setActivePomodoro(nextPom);
    await saveActivePomodoro(nextPom);
  }, [pauseAllRunningChapterTimers, pauseAllRunningTopicTimers]);

  const resetPomodoro = useCallback(async () => {
    const currentPom = activePomodoroRef.current;
    const focusMins =
      currentPom?.focusDurationMinutes || settingsRef.current.pomodoroFocusMinutes || 50;
    const breakMins =
      currentPom?.breakDurationMinutes || settingsRef.current.pomodoroBreakMinutes || 10;
    const nextPom: ActivePomodoroState = {
      mode: 'focus',
      status: 'idle',
      focusDurationMinutes: focusMins,
      breakDurationMinutes: breakMins,
      accumulatedBeforeRunSeconds: 0,
      runStartedAtMs: null,
      sessionStartedAtIso: null,
      linkedChapterId: currentPom?.linkedChapterId ?? null,
      linkedTopicId: currentPom?.linkedTopicId ?? null,
      sessionNotes: '',
      activeFocusSessionId: null,
      flushedFocusSeconds: 0,
      isLongBreak: false,
      longBreakDurationMinutes: undefined,
    };
    activePomodoroRef.current = nextPom;
    setActivePomodoro(nextPom);
    await saveActivePomodoro(nextPom);
  }, []);

  const skipPomodoroBreak = useCallback(async () => {
    const pom = activePomodoroRef.current;
    if (!pom || pom.mode !== 'break') return;
    const elapsed = computePomodoroElapsed(pom, Date.now());
    const nowDate = new Date();
    const nowIso = nowDate.toISOString();

    if (elapsed >= 10) {
      const partialBreak: PomodoroRecord = {
        id: generateId(),
        mode: 'break',
        durationSeconds: elapsed,
        completed: false,
        chapterId: pom.linkedChapterId,
        topicId: pom.linkedTopicId ?? null,
        subjectId: null,
        paperKey: null,
        dateKey: getDhakaDateKey(nowDate),
        startedAt: pom.sessionStartedAtIso || nowIso,
        endedAt: nowIso,
      };
      setPomodoroRecords((prev) => [partialBreak, ...prev]);
      await putRecord('pomodoroRecords', partialBreak);
    }

    const nextPom: ActivePomodoroState = {
      ...pom,
      mode: 'focus',
      status: 'idle',
      accumulatedBeforeRunSeconds: 0,
      runStartedAtMs: null,
      sessionStartedAtIso: null,
      sessionNotes: '',
      activeFocusSessionId: null,
      flushedFocusSeconds: 0,
      isLongBreak: false,
      longBreakDurationMinutes: undefined,
    };
    activePomodoroRef.current = nextPom;
    setActivePomodoro(nextPom);
    await saveActivePomodoro(nextPom);
    addToast({ title: 'Break skipped', description: 'Ready to begin next focus session.', tone: 'info' });
  }, [addToast, computePomodoroElapsed]);

  const endPomodoroSession = useCallback(async () => {
    const pom = activePomodoroRef.current;
    if (!pom) return;
    const nowDate = new Date();
    const nowMs = nowDate.getTime();
    const elapsed = computePomodoroElapsed(pom, nowMs);
    const nowIso = nowDate.toISOString();
    const dateKey = getDhakaDateKey(nowDate);

    const idleResetPom: ActivePomodoroState = {
      mode: 'focus',
      status: 'idle',
      focusDurationMinutes: pom.focusDurationMinutes || settingsRef.current.pomodoroFocusMinutes || 50,
      breakDurationMinutes: pom.breakDurationMinutes || settingsRef.current.pomodoroBreakMinutes || 10,
      accumulatedBeforeRunSeconds: 0,
      runStartedAtMs: null,
      sessionStartedAtIso: null,
      linkedChapterId: pom.linkedChapterId,
      linkedTopicId: pom.linkedTopicId ?? null,
      sessionNotes: '',
      activeFocusSessionId: null,
      flushedFocusSeconds: 0,
      isLongBreak: false,
      longBreakDurationMinutes: undefined,
    };

    if (pom.mode === 'focus' && elapsed >= 1) {
      await flushActivePomodoroProgress({
        markCompleted: false,
        overrideElapsedSeconds: elapsed,
        nextPomState: idleResetPom,
        nowMs,
      });
      addToast({
        title: 'Focus session ended & saved',
        description: `Saved ${Math.floor(elapsed / 60)}m ${elapsed % 60}s of focus time.`,
        tone: 'success',
      });
      return;
    }

    if (pom.mode === 'break' && elapsed >= 10) {
      const breakRec: PomodoroRecord = {
        id: generateId(),
        mode: 'break',
        durationSeconds: elapsed,
        completed: false,
        chapterId: pom.linkedChapterId,
        topicId: pom.linkedTopicId ?? null,
        subjectId: null,
        paperKey: null,
        dateKey,
        startedAt: pom.sessionStartedAtIso || nowIso,
        endedAt: nowIso,
      };
      setPomodoroRecords((prev) => [breakRec, ...prev]);
      await putRecord('pomodoroRecords', breakRec);
    }

    activePomodoroRef.current = idleResetPom;
    setActivePomodoro(idleResetPom);
    await saveActivePomodoro(idleResetPom);
  }, [addToast, computePomodoroElapsed, flushActivePomodoroProgress]);

  const setPomodoroLinkedChapter = useCallback(async (chapterId: string | null) => {
    const pom = activePomodoroRef.current || {
      mode: 'focus' as const,
      status: 'idle' as const,
      focusDurationMinutes: settingsRef.current.pomodoroFocusMinutes || 50,
      breakDurationMinutes: settingsRef.current.pomodoroBreakMinutes || 10,
      accumulatedBeforeRunSeconds: 0,
      runStartedAtMs: null,
      sessionStartedAtIso: null,
      linkedChapterId: null,
      linkedTopicId: null,
      sessionNotes: '',
    };
    const existingTopic = pom.linkedTopicId
      ? topicsRef.current.find((t) => t.id === pom.linkedTopicId)
      : null;
    const nextTopicId =
      existingTopic && existingTopic.chapterId === chapterId ? pom.linkedTopicId : null;
    const nextPom: ActivePomodoroState = {
      ...pom,
      linkedChapterId: chapterId,
      linkedTopicId: nextTopicId,
    };
    activePomodoroRef.current = nextPom;
    setActivePomodoro(nextPom);
    await saveActivePomodoro(nextPom);
  }, []);

  const setPomodoroLinkedTopic = useCallback(async (topicId: string | null) => {
    const pom = activePomodoroRef.current || {
      mode: 'focus' as const,
      status: 'idle' as const,
      focusDurationMinutes: settingsRef.current.pomodoroFocusMinutes || 50,
      breakDurationMinutes: settingsRef.current.pomodoroBreakMinutes || 10,
      accumulatedBeforeRunSeconds: 0,
      runStartedAtMs: null,
      sessionStartedAtIso: null,
      linkedChapterId: null,
      linkedTopicId: null,
      sessionNotes: '',
    };
    const topic = topicId ? topicsRef.current.find((t) => t.id === topicId) : null;
    const nextPom: ActivePomodoroState = {
      ...pom,
      linkedTopicId: topic ? topic.id : null,
      linkedChapterId: topic ? topic.chapterId : pom.linkedChapterId,
    };
    activePomodoroRef.current = nextPom;
    setActivePomodoro(nextPom);
    await saveActivePomodoro(nextPom);
  }, []);

  const setPomodoroSessionNotes = useCallback(async (notesText: string) => {
    const pom = activePomodoroRef.current || {
      mode: 'focus' as const,
      status: 'idle' as const,
      focusDurationMinutes: settingsRef.current.pomodoroFocusMinutes || 50,
      breakDurationMinutes: settingsRef.current.pomodoroBreakMinutes || 10,
      accumulatedBeforeRunSeconds: 0,
      runStartedAtMs: null,
      sessionStartedAtIso: null,
      linkedChapterId: null,
      linkedTopicId: null,
      sessionNotes: '',
    };
    const nextPom: ActivePomodoroState = { ...pom, sessionNotes: notesText };
    activePomodoroRef.current = nextPom;
    setActivePomodoro(nextPom);
    await saveActivePomodoro(nextPom);
  }, []);

  const setPomodoroCustomDurations = useCallback(async (focusMins: number, breakMins: number) => {
    const pom = activePomodoroRef.current || {
      mode: 'focus' as const,
      status: 'idle' as const,
      focusDurationMinutes: 50,
      breakDurationMinutes: 10,
      accumulatedBeforeRunSeconds: 0,
      runStartedAtMs: null,
      sessionStartedAtIso: null,
      linkedChapterId: null,
      linkedTopicId: null,
      sessionNotes: '',
    };
    const nextPom: ActivePomodoroState = {
      ...pom,
      focusDurationMinutes: Math.max(5, Math.min(180, focusMins)),
      breakDurationMinutes: Math.max(1, Math.min(60, breakMins)),
    };
    activePomodoroRef.current = nextPom;
    setActivePomodoro(nextPom);
    await saveActivePomodoro(nextPom);
  }, []);

  // FLOURISH & Missions updates
  const updateFlourishCosmetics = useCallback(
    async (patch: {
      selectedEnvironment?: FlourishEnvironmentId;
      selectedEnvironmentMode?: FlourishEnvironmentMode;
      selectedFoliage?: FlourishFoliageId;
      selectedSeason?: FlourishSeasonId;
    }) => {
      const current = flourishStateRef.current;
      const summary = computeFlourishProgress(current);
      const validMode =
        patch.selectedEnvironmentMode === 'day' ||
        patch.selectedEnvironmentMode === 'night' ||
        patch.selectedEnvironmentMode === 'morning'
          ? patch.selectedEnvironmentMode
          : current.selectedEnvironmentMode || 'night';
      const next: FlourishState = {
        ...current,
        selectedEnvironment:
          patch.selectedEnvironment &&
          summary.unlockedEnvironments.includes(patch.selectedEnvironment)
            ? patch.selectedEnvironment
            : current.selectedEnvironment,
        selectedEnvironmentMode: validMode,
        selectedFoliage:
          patch.selectedFoliage && summary.unlockedFoliage.includes(patch.selectedFoliage)
            ? patch.selectedFoliage
            : current.selectedFoliage,
        selectedSeason:
          patch.selectedSeason && summary.unlockedSeasons.includes(patch.selectedSeason)
            ? patch.selectedSeason
            : current.selectedSeason,
        updatedAt: new Date().toISOString(),
      };
      flourishStateRef.current = next;
      setFlourishState(next);
      await saveFlourishState(next);
    },
    []
  );

  const updateMissionState = useCallback(
    async (patch: Partial<Omit<MissionSettingsState, 'id' | 'updatedAt'>>) => {
      const next: MissionSettingsState = {
        ...missionStateRef.current,
        ...patch,
        id: 'missions_state',
        updatedAt: new Date().toISOString(),
      };
      missionStateRef.current = next;
      setMissionState(next);
      await saveMissionState(next);
    },
    []
  );

  // Adaptive Revisions (Chained strictly from completedDateKey, zero simultaneous duplicate intervals)
  const scheduleTopicRevisions = useCallback(
    async (topicId: string) => {
      const topic = topicsRef.current.find((t) => t.id === topicId);
      if (!topic) return;

      const existingPending = revisionsRef.current.filter(
        (r) => r.topicId === topicId && r.status === 'pending'
      );
      if (existingPending.length > 0) {
        addToast({
          title: 'Revision already active',
          description: `Next pending revision is scheduled for ${existingPending[0].scheduledDateKey}.`,
          tone: 'info',
        });
        return;
      }

      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const baseDateKey = topic.completedAt
        ? getDhakaDateKey(topic.completedAt)
        : getDhakaDateKey(nowDate);
      const intervals = settingsRef.current.revisionIntervals.length
        ? settingsRef.current.revisionIntervals
        : [1, 3, 7, 30];
      const existingCount = revisionsRef.current.filter((r) => r.topicId === topicId).length;
      const firstDays = intervals[0] ?? 1;

      const firstRevision: RevisionItem = {
        id: generateId(),
        chapterId: topic.chapterId,
        topicId: topic.id,
        subjectId: topic.subjectId,
        paperKey: topic.paperKey,
        revisionNumber: existingCount + 1,
        totalRevisions: existingCount + intervals.length,
        intervalDays: firstDays,
        scheduledDateKey: addDaysToDateKey(baseDateKey, firstDays),
        status: 'pending',
        sourceType: 'topic',
        sourceCompletedDateKey: baseDateKey,
        postponedCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextRevs = [...revisionsRef.current, firstRevision].sort((a, b) =>
        a.scheduledDateKey.localeCompare(b.scheduledDateKey)
      );
      revisionsRef.current = nextRevs;
      setRevisions(nextRevs);
      await putRecord('revisions', firstRevision);
      addToast({
        title: 'Topic revision scheduled',
        description: `Next spaced revision scheduled for ${firstRevision.scheduledDateKey} for ${topic.title}.`,
        tone: 'success',
      });
    },
    [addToast]
  );

  const scheduleCustomRevision = useCallback(
    async (params: {
      chapterId: string;
      topicId?: string | null;
      sourceType: 'active_recall' | 'mistake' | 'topic' | 'chapter';
      reason?: string;
      daysOffset?: number;
    }) => {
      const ch = chaptersRef.current.find((c) => c.id === params.chapterId);
      if (!ch) return;
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const baseDateKey = getDhakaDateKey(nowDate);
      const days = Math.max(0, params.daysOffset ?? 1);
      const targetDateKey = addDaysToDateKey(baseDateKey, days);

      // Avoid duplicating an identical pending revision for same scope & date
      const duplicate = revisionsRef.current.find(
        (r) =>
          r.status === 'pending' &&
          r.chapterId === ch.id &&
          (r.topicId || null) === (params.topicId || null) &&
          r.scheduledDateKey === targetDateKey
      );
      if (duplicate) {
        addToast({
          title: 'Revision already scheduled',
          description: `A pending revision already exists for ${targetDateKey}.`,
          tone: 'info',
        });
        return;
      }

      const existingSameScope = revisionsRef.current.filter(
        (r) => r.chapterId === ch.id && (r.topicId || null) === (params.topicId || null)
      );
      const revNum = existingSameScope.length + 1;
      const totalRevs = Math.max(revNum, existingSameScope[0]?.totalRevisions || revNum);

      const newItem: RevisionItem = {
        id: generateId(),
        chapterId: ch.id,
        topicId: params.topicId ?? null,
        subjectId: ch.subjectId,
        paperKey: ch.paperKey,
        revisionNumber: revNum,
        totalRevisions: totalRevs,
        intervalDays: Math.max(1, days),
        scheduledDateKey: targetDateKey,
        status: 'pending',
        sourceType: params.sourceType,
        sourceCompletedDateKey: baseDateKey,
        reason: params.reason,
        postponedCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const nextRevs = [...revisionsRef.current, newItem].sort((a, b) =>
        a.scheduledDateKey.localeCompare(b.scheduledDateKey)
      );
      revisionsRef.current = nextRevs;
      setRevisions(nextRevs);
      await putRecord('revisions', newItem);
      addToast({
        title: 'Extra revision scheduled',
        description: `Scheduled for ${newItem.scheduledDateKey}${params.reason ? ` (${params.reason})` : ''}.`,
        tone: 'success',
      });
    },
    [addToast]
  );

  const completeRevision = useCallback(
    async (revisionId: string, rating: RecallRating | RevisionPerformanceRating = 'good') => {
      const rev = revisionsRef.current.find((r) => r.id === revisionId);
      if (!rev) return;
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const completedDateKey = getDhakaDateKey(nowDate);

      const perf = normalizeRecallToPerformance(rating);
      const mappedRecallRating: RecallRating =
        rating === 'again'
          ? 'again'
          : perf === 'easy'
            ? 'easy'
            : perf === 'difficult'
              ? 'difficult'
              : 'good';

      const updated: RevisionItem = {
        ...rev,
        status: 'completed',
        recallRating: mappedRecallRating,
        performanceRating: perf,
        completedAt: nowIso,
        completedDateKey,
        updatedAt: nowIso,
      };

      const intervals = settingsRef.current.revisionIntervals.length
        ? settingsRef.current.revisionIntervals
        : [1, 3, 7, 30];
      const rules = settingsRef.current.revisionRules || DEFAULT_REVISION_RULES;
      const nextDays = computeAdaptiveNextRevisionDays(
        rev.intervalDays,
        perf,
        intervals,
        rules
      );
      // Strictly schedule from the actual completed revision date
      const nextScheduledKey = addDaysToDateKey(completedDateKey, nextDays);

      // Deduplicate any legacy pre-created future pending items in the exact same scope
      const pendingSameScope = revisionsRef.current
        .filter(
          (r) =>
            r.chapterId === rev.chapterId &&
            (r.topicId || null) === (rev.topicId || null) &&
            r.id !== rev.id &&
            r.status === 'pending'
        )
        .sort((a, b) => a.revisionNumber - b.revisionNumber);

      let nextPendingItem: RevisionItem | null = null;
      const redundantPendingIds: string[] = [];

      if (pendingSameScope.length > 0) {
        nextPendingItem = {
          ...pendingSameScope[0],
          intervalDays: nextDays,
          scheduledDateKey: nextScheduledKey,
          sourceCompletedDateKey: completedDateKey,
          updatedAt: nowIso,
        };
        for (const extraPending of pendingSameScope.slice(1)) {
          redundantPendingIds.push(extraPending.id);
        }
      } else if (
        perf === 'difficult' ||
        rating === 'again' ||
        rev.revisionNumber < Math.max(rev.totalRevisions, intervals.length)
      ) {
        nextPendingItem = {
          id: generateId(),
          chapterId: rev.chapterId,
          topicId: rev.topicId ?? null,
          subjectId: rev.subjectId,
          paperKey: rev.paperKey,
          revisionNumber: rev.revisionNumber + 1,
          totalRevisions: Math.max(rev.totalRevisions, intervals.length, rev.revisionNumber + 1),
          intervalDays: nextDays,
          scheduledDateKey: nextScheduledKey,
          status: 'pending',
          sourceType: rev.sourceType || (rev.topicId ? 'topic' : 'chapter'),
          sourceCompletedDateKey: completedDateKey,
          postponedCount: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
      }

      const redundantSet = new Set(redundantPendingIds);
      const nextList = revisionsRef.current
        .filter((r) => !redundantSet.has(r.id))
        .map((r) => {
          if (r.id === revisionId) return updated;
          if (nextPendingItem && r.id === nextPendingItem.id) return nextPendingItem;
          return r;
        });

      if (nextPendingItem && !nextList.some((r) => r.id === nextPendingItem!.id)) {
        nextList.push(nextPendingItem);
      }

      const sorted = nextList.sort((a, b) =>
        a.scheduledDateKey.localeCompare(b.scheduledDateKey)
      );
      revisionsRef.current = sorted;
      setRevisions(sorted);

      const puts: Array<{ store: CollectionStoreName; value: unknown }> = [
        { store: 'revisions', value: updated },
      ];
      if (nextPendingItem) {
        puts.push({ store: 'revisions', value: nextPendingItem });
      }
      const deletes = redundantPendingIds.map((id) => ({
        store: 'revisions' as CollectionStoreName,
        id,
      }));
      await runAtomicBatch({ puts, deletes });

      const perfLabel =
        perf === 'easy'
          ? 'Easy to remember'
          : perf === 'partial'
            ? 'Partially remembered'
            : 'Difficult to remember';

      addToast({
        title: `Revision ${rev.revisionNumber} completed (${perfLabel})`,
        description: nextPendingItem
          ? `Next revision scheduled for ${nextScheduledKey} (+${nextDays} day${nextDays === 1 ? '' : 's'} from today).`
          : 'Cycle complete. Saved to Completed Revisions history.',
        tone: 'success',
      });
    },
    [addToast]
  );

  const postponeRevision = useCallback(
    async (revisionId: string, days: number) => {
      const rev = revisionsRef.current.find((r) => r.id === revisionId);
      if (!rev) return;
      const baseKey =
        rev.scheduledDateKey < getDhakaDateKey() ? getDhakaDateKey() : rev.scheduledDateKey;
      const newDateKey = addDaysToDateKey(baseKey, days);
      const updated: RevisionItem = {
        ...rev,
        scheduledDateKey: newDateKey,
        postponedCount: rev.postponedCount + 1,
        updatedAt: new Date().toISOString(),
      };
      setRevisions((prev) =>
        prev
          .map((r) => (r.id === revisionId ? updated : r))
          .sort((a, b) => a.scheduledDateKey.localeCompare(b.scheduledDateKey))
      );
      await putRecord('revisions', updated);
      addToast({
        title: 'Revision postponed',
        description: `Moved to ${newDateKey}.`,
        tone: 'info',
      });
    },
    [addToast]
  );

  const rescheduleRevision = useCallback(
    async (revisionId: string, newDateKey: string) => {
      const rev = revisionsRef.current.find((r) => r.id === revisionId);
      if (!rev || !newDateKey) return;
      const updated: RevisionItem = {
        ...rev,
        scheduledDateKey: newDateKey,
        updatedAt: new Date().toISOString(),
      };
      setRevisions((prev) =>
        prev
          .map((r) => (r.id === revisionId ? updated : r))
          .sort((a, b) => a.scheduledDateKey.localeCompare(b.scheduledDateKey))
      );
      await putRecord('revisions', updated);
      addToast({
        title: 'Revision rescheduled',
        description: `Updated date to ${newDateKey}.`,
        tone: 'info',
      });
    },
    [addToast]
  );

  // Journal
  const saveJournalEntry = useCallback(
    async (
      entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: string },
      options?: { silent?: boolean }
    ): Promise<JournalEntry> => {
      const nowIso = new Date().toISOString();
      const existing = entry.id
        ? journalEntriesRef.current.find((j) => j.id === entry.id) || null
        : null;
      const record: JournalEntry = {
        id: existing ? existing.id : entry.id || generateId(),
        dateKey: entry.dateKey,
        chapterId: entry.chapterId ?? null,
        studiedToday: entry.studiedToday.trim(),
        learned: entry.learned.trim(),
        problemsFaced: entry.problemsFaced.trim(),
        improvementsNeeded: entry.improvementsNeeded.trim(),
        planForTomorrow: entry.planForTomorrow.trim(),
        createdAt: existing ? existing.createdAt : nowIso,
        updatedAt: nowIso,
      };
      const next = [
        record,
        ...journalEntriesRef.current.filter((j) => j.id !== record.id),
      ].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      journalEntriesRef.current = next;
      setJournalEntries(next);
      await putRecord('journalEntries', record);
      if (!options?.silent) {
        addToast({ title: 'Journal entry saved', tone: 'success' });
      }
      return record;
    },
    [addToast]
  );

  const deleteJournalEntry = useCallback(
    async (entryId: string) => {
      setJournalEntries((prev) => prev.filter((j) => j.id !== entryId));
      await deleteRecord('journalEntries', entryId);
      addToast({ title: 'Journal entry deleted', tone: 'info' });
    },
    [addToast]
  );

  // Planner Tasks
  const addPlannerTask = useCallback(
    async (task: Omit<PlannerTask, 'id' | 'createdAt' | 'updatedAt'>) => {
      const nowIso = new Date().toISOString();
      const record: PlannerTask = {
        ...task,
        id: generateId(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setPlannerTasks((prev) =>
        [...prev, record].sort((a, b) => a.scheduledDateKey.localeCompare(b.scheduledDateKey))
      );
      await putRecord('plannerTasks', record);
    },
    []
  );

  const addPlannerTasks = useCallback(async (tasks: PlannerTask[]) => {
    if (tasks.length === 0) return;
    setPlannerTasks((prev) =>
      [...prev, ...tasks].sort((a, b) => a.scheduledDateKey.localeCompare(b.scheduledDateKey))
    );
    await putManyRecords('plannerTasks', tasks);
  }, []);

  const updatePlannerTask = useCallback(
    async (taskId: string, patch: Partial<Omit<PlannerTask, 'id' | 'createdAt'>>) => {
      const existing = plannerTasksRef.current.find((t) => t.id === taskId);
      if (!existing) return;
      const updated: PlannerTask = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      const next = plannerTasksRef.current
        .map((t) => (t.id === taskId ? updated : t))
        .sort((a, b) => a.scheduledDateKey.localeCompare(b.scheduledDateKey));
      plannerTasksRef.current = next;
      setPlannerTasks(next);
      await putRecord('plannerTasks', updated);
    },
    []
  );

  const deletePlannerTask = useCallback(async (taskId: string) => {
    setPlannerTasks((prev) => prev.filter((t) => t.id !== taskId));
    await deleteRecord('plannerTasks', taskId);
  }, []);

  // Active Recall
  const addRecallSession = useCallback(
    async (item: Omit<ActiveRecallRecord, 'id' | 'createdAt' | 'dateKey'>) => {
      const nowDate = new Date();
      const record: ActiveRecallRecord = {
        ...item,
        id: generateId(),
        dateKey: getDhakaDateKey(nowDate),
        createdAt: nowDate.toISOString(),
      };
      setRecallSessions((prev) => [record, ...prev]);
      await putRecord('recallSessions', record);
      addToast({ title: 'Active recall logged', tone: 'success' });
    },
    [addToast]
  );

  const deleteRecallSession = useCallback(async (id: string) => {
    setRecallSessions((prev) => prev.filter((r) => r.id !== id));
    await deleteRecord('recallSessions', id);
  }, []);

  // Flashcards
  const addFlashcard = useCallback(
    async (
      data: Pick<
        Flashcard,
        'subjectId' | 'paperKey' | 'chapterId' | 'front' | 'back' | 'difficulty' | 'tags'
      >
    ) => {
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const card: Flashcard = {
        ...data,
        id: generateId(),
        easeFactor: 2.5,
        intervalDays: 1,
        repetitions: 0,
        nextReviewDateKey: getDhakaDateKey(nowDate),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setFlashcards((prev) => [card, ...prev]);
      await putRecord('flashcards', card);
    },
    []
  );

  const updateFlashcard = useCallback(
    async (
      id: string,
      patch: Partial<Pick<Flashcard, 'front' | 'back' | 'difficulty' | 'tags'>>
    ) => {
      const existing = flashcardsRef.current.find((c) => c.id === id);
      if (!existing) return;
      const updated: Flashcard = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      const next = flashcardsRef.current.map((c) => (c.id === id ? updated : c));
      flashcardsRef.current = next;
      setFlashcards(next);
      await putRecord('flashcards', updated);
    },
    []
  );

  const reviewFlashcard = useCallback(
    async (id: string, rating: RecallRating, mode: FlashcardReviewMode = 'sm2') => {
      const existing = flashcardsRef.current.find((c) => c.id === id);
      if (!existing) return;
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const today = getDhakaDateKey(nowDate);
      const nextReview = computeFlashcardNextReview(existing, rating, today);
      const updated: Flashcard = {
        ...existing,
        ...nextReview,
        lastReviewedAt: nowIso,
        updatedAt: nowIso,
      };
      const next = flashcardsRef.current
        .map((c) => (c.id === id ? updated : c))
        .sort((a, b) => a.nextReviewDateKey.localeCompare(b.nextReviewDateKey));
      flashcardsRef.current = next;
      setFlashcards(next);

      const outcome: FlashcardReviewOutcome =
        rating === 'good' || rating === 'easy' ? 'remembered' : 'needs_practice';
      const reviewRecord: FlashcardReviewRecord = {
        id: generateId(),
        flashcardId: existing.id,
        subjectId: existing.subjectId,
        chapterId: existing.chapterId,
        mode,
        outcome,
        rating,
        dateKey: today,
        weekKey: getDhakaWeekStartKey(today),
        reviewedAt: nowIso,
      };
      const nextReviews = [reviewRecord, ...flashcardReviewsRef.current];
      flashcardReviewsRef.current = nextReviews;
      setFlashcardReviews(nextReviews);

      await runAtomicBatch({
        puts: [
          { store: 'flashcards', value: updated },
          { store: 'flashcardReviews', value: reviewRecord },
        ],
      });
    },
    []
  );

  const recordWeeklyFlashcardOutcome = useCallback(
    async (id: string, outcome: FlashcardReviewOutcome) => {
      const rating: RecallRating = outcome === 'remembered' ? 'good' : 'difficult';
      await reviewFlashcard(id, rating, 'weekly');
    },
    [reviewFlashcard]
  );

  const deleteFlashcard = useCallback(async (id: string) => {
    setFlashcards((prev) => prev.filter((c) => c.id !== id));
    await deleteRecord('flashcards', id);
  }, []);

  // Calendar Personal Academic Notes
  const addCalendarNote = useCallback(
    async (data: Omit<CalendarNote, 'id' | 'createdAt' | 'updatedAt'>): Promise<CalendarNote> => {
      const nowIso = new Date().toISOString();
      const note: CalendarNote = {
        id: generateId(),
        dateKey: data.dateKey,
        category: data.category,
        title: data.title.trim(),
        content: data.content.trim(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const next = [note, ...calendarNotesRef.current].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
      calendarNotesRef.current = next;
      setCalendarNotes(next);
      await putRecord('calendarNotes', note);
      addToast({ title: 'Calendar note saved', tone: 'success' });
      return note;
    },
    [addToast]
  );

  const updateCalendarNote = useCallback(
    async (
      id: string,
      patch: Partial<Pick<CalendarNote, 'dateKey' | 'category' | 'title' | 'content'>>
    ) => {
      const existing = calendarNotesRef.current.find((n) => n.id === id);
      if (!existing) return;
      const updated: CalendarNote = {
        ...existing,
        ...patch,
        title: patch.title !== undefined ? patch.title.trim() || existing.title : existing.title,
        content: patch.content !== undefined ? patch.content.trim() : existing.content,
        updatedAt: new Date().toISOString(),
      };
      const next = calendarNotesRef.current
        .map((n) => (n.id === id ? updated : n))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      calendarNotesRef.current = next;
      setCalendarNotes(next);
      await putRecord('calendarNotes', updated);
      addToast({ title: 'Calendar note updated', tone: 'success' });
    },
    [addToast]
  );

  const deleteCalendarNote = useCallback(
    async (id: string) => {
      const next = calendarNotesRef.current.filter((n) => n.id !== id);
      calendarNotesRef.current = next;
      setCalendarNotes(next);
      await deleteRecord('calendarNotes', id);
      addToast({ title: 'Calendar note deleted', tone: 'info' });
    },
    [addToast]
  );

  // Timed Quizzes & Mock Exam Records
  const submitQuizAttempt = useCallback(
    async (attempt: Omit<QuizAttempt, 'id' | 'dateKey'>): Promise<QuizAttempt> => {
      const record: QuizAttempt = {
        ...attempt,
        id: generateId(),
        dateKey: getDhakaDateKey(attempt.submittedAt),
      };
      setQuizAttempts((prev) => [record, ...prev]);
      await putRecord('quizAttempts', record);
      return record;
    },
    []
  );

  const deleteQuizAttempt = useCallback(async (id: string) => {
    setQuizAttempts((prev) => prev.filter((a) => a.id !== id));
    await deleteRecord('quizAttempts', id);
  }, []);

  // Mistakes
  const addMistake = useCallback(
    async (data: Omit<MistakeEntry, 'id' | 'dateKey' | 'createdAt' | 'updatedAt'>) => {
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const initialHistory: MistakeReviewEvent[] =
        data.reviewHistory && data.reviewHistory.length > 0
          ? data.reviewHistory
          : [
              {
                id: generateId(),
                action: 'created',
                note: 'Mistake logged',
                timestamp: nowIso,
              },
            ];
      const resolvedStatus =
        data.status || (data.resolved ? 'corrected' : 'open');
      const record: MistakeEntry = {
        ...data,
        status: resolvedStatus,
        resolved: resolvedStatus === 'corrected',
        images: data.images || [],
        reviewHistory: initialHistory,
        id: generateId(),
        dateKey: getDhakaDateKey(nowDate),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const next = [record, ...mistakesRef.current];
      mistakesRef.current = next;
      setMistakes(next);
      await putRecord('mistakes', record);
    },
    []
  );

  const updateMistake = useCallback(
    async (
      id: string,
      patch: Partial<Omit<MistakeEntry, 'id' | 'createdAt'>>,
      options?: { action?: MistakeReviewEvent['action']; reviewNote?: string }
    ) => {
      const existing = mistakesRef.current.find((m) => m.id === id);
      if (!existing) return;
      const nowIso = new Date().toISOString();
      const nextStatus =
        patch.status !== undefined
          ? patch.status
          : patch.resolved !== undefined
            ? patch.resolved
              ? 'corrected'
              : 'open'
            : existing.status || (existing.resolved ? 'corrected' : 'open');
      const nextResolved = nextStatus === 'corrected';
      const eventAction: MistakeReviewEvent['action'] =
        options?.action ||
        (nextResolved !== existing.resolved
          ? nextResolved
            ? 'corrected'
            : 'reopened'
          : 'edited');
      const eventNote =
        options?.reviewNote ??
        (eventAction === 'corrected'
          ? 'Marked as corrected'
          : nextStatus === 'needs_practice'
            ? 'Marked as Needs More Practice'
            : eventAction === 'reopened'
              ? 'Reopened for further practice'
              : 'Updated mistake details');
      const nextHistory: MistakeReviewEvent[] = [
        ...(existing.reviewHistory || []),
        {
          id: generateId(),
          action: eventAction,
          note: eventNote,
          timestamp: nowIso,
        },
      ];
      const updated: MistakeEntry = {
        ...existing,
        ...patch,
        status: nextStatus,
        resolved: nextResolved,
        reviewHistory: patch.reviewHistory ?? nextHistory,
        updatedAt: nowIso,
      };
      const next = mistakesRef.current.map((m) => (m.id === id ? updated : m));
      mistakesRef.current = next;
      setMistakes(next);
      await putRecord('mistakes', updated);
    },
    []
  );

  const deleteMistake = useCallback(async (id: string) => {
    setMistakes((prev) => prev.filter((m) => m.id !== id));
    await deleteRecord('mistakes', id);
  }, []);

  // Study Resources
  const addStudyResource = useCallback(
    async (data: Omit<StudyResource, 'id' | 'createdAt' | 'updatedAt'>) => {
      const nowIso = new Date().toISOString();
      const item: StudyResource = {
        ...data,
        id: generateId(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setStudyResources((prev) => [item, ...prev]);
      await putRecord('studyResources', item);
    },
    []
  );

  const updateStudyResource = useCallback(
    async (id: string, patch: Partial<Omit<StudyResource, 'id' | 'createdAt'>>) => {
      const existing = studyResourcesRef.current.find((r) => r.id === id);
      if (!existing) return;
      const updated: StudyResource = {
        ...existing,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      const next = studyResourcesRef.current.map((r) => (r.id === id ? updated : r));
      studyResourcesRef.current = next;
      setStudyResources(next);
      await putRecord('studyResources', updated);
    },
    []
  );

  const deleteStudyResource = useCallback(async (id: string) => {
    setStudyResources((prev) => prev.filter((r) => r.id !== id));
    await deleteRecord('studyResources', id);
  }, []);

  // Exam Deadlines
  const addExamDeadline = useCallback(async (data: Omit<ExamDeadline, 'id' | 'createdAt'>) => {
    const item: ExamDeadline = {
      ...data,
      id: generateId(),
      createdAt: new Date().toISOString(),
    };
    setExamDeadlines((prev) =>
      [...prev, item].sort((a, b) => a.examDateIso.localeCompare(b.examDateIso))
    );
    await putRecord('examDeadlines', item);
  }, []);

  const updateExamDeadline = useCallback(
    async (id: string, patch: Partial<Omit<ExamDeadline, 'id' | 'createdAt'>>) => {
      const existing = examDeadlinesRef.current.find((d) => d.id === id);
      if (!existing) return;
      const updated: ExamDeadline = { ...existing, ...patch };
      const next = examDeadlinesRef.current
        .map((d) => (d.id === id ? updated : d))
        .sort((a, b) => a.examDateIso.localeCompare(b.examDateIso));
      examDeadlinesRef.current = next;
      setExamDeadlines(next);
      await putRecord('examDeadlines', updated);
    },
    []
  );

  const deleteExamDeadline = useCallback(async (id: string) => {
    setExamDeadlines((prev) => prev.filter((d) => d.id !== id));
    await deleteRecord('examDeadlines', id);
  }, []);

  // Custom Tags
  const addCustomTag = useCallback(
    async (name: string, category: CustomTag['category']) => {
      const cleaned = name.trim();
      if (!cleaned) return;
      if (customTags.some((t) => t.name.toLowerCase() === cleaned.toLowerCase())) return;
      const tag: CustomTag = {
        id: generateId(),
        name: cleaned,
        category,
        createdAt: new Date().toISOString(),
      };
      setCustomTags((prev) => [...prev, tag].sort((a, b) => a.name.localeCompare(b.name)));
      await putRecord('customTags', tag);
    },
    [customTags]
  );

  const deleteCustomTag = useCallback(async (id: string) => {
    setCustomTags((prev) => prev.filter((t) => t.id !== id));
    await deleteRecord('customTags', id);
  }, []);

  // Duplicate Detection & Cleanup (always prefers keeping preloaded pre_ / pretopic_ IDs)
  const detectDuplicates = useCallback((): DuplicateSummary => {
    const seenChapters = new Set<string>();
    const duplicateChapterIds: string[] = [];
    const sortedChapters = [...chapters].sort(
      (a, b) => Number(b.id.startsWith('pre_')) - Number(a.id.startsWith('pre_'))
    );
    for (const c of sortedChapters) {
      const key = `${c.subjectId}__${c.paperKey}__${c.title.trim().toLowerCase()}`;
      if (seenChapters.has(key)) duplicateChapterIds.push(c.id);
      else seenChapters.add(key);
    }

    const seenTopics = new Set<string>();
    const duplicateTopicIds: string[] = [];
    const sortedTopics = [...topics].sort(
      (a, b) => Number(b.id.startsWith('pretopic_')) - Number(a.id.startsWith('pretopic_'))
    );
    for (const t of sortedTopics) {
      const key = `${t.chapterId}__${t.title.trim().toLowerCase()}`;
      if (seenTopics.has(key)) duplicateTopicIds.push(t.id);
      else seenTopics.add(key);
    }

    const seenFormulas = new Set<string>();
    const duplicateFormulaIds: string[] = [];
    for (const f of formulas) {
      const key = `${f.chapterId}__${f.title.trim().toLowerCase()}__${f.content.trim()}`;
      if (seenFormulas.has(key)) duplicateFormulaIds.push(f.id);
      else seenFormulas.add(key);
    }

    const seenCards = new Set<string>();
    const duplicateFlashcardIds: string[] = [];
    for (const fc of flashcards) {
      const key = `${fc.chapterId}__${fc.front.trim().toLowerCase()}`;
      if (seenCards.has(key)) duplicateFlashcardIds.push(fc.id);
      else seenCards.add(key);
    }

    return {
      duplicateChapterIds,
      duplicateTopicIds,
      duplicateFormulaIds,
      duplicateFlashcardIds,
      totalDuplicates:
        duplicateChapterIds.length +
        duplicateTopicIds.length +
        duplicateFormulaIds.length +
        duplicateFlashcardIds.length,
    };
  }, [chapters, flashcards, formulas, topics]);

  const cleanDuplicates = useCallback(async (): Promise<number> => {
    const dup = detectDuplicates();
    if (dup.totalDuplicates === 0) return 0;

    if (dup.duplicateChapterIds.length > 0) {
      const set = new Set(dup.duplicateChapterIds);
      setChapters((prev) => prev.filter((c) => !set.has(c.id)));
      await deleteManyRecords('chapters', dup.duplicateChapterIds);
    }
    if (dup.duplicateTopicIds.length > 0) {
      const set = new Set(dup.duplicateTopicIds);
      setTopics((prev) => prev.filter((t) => !set.has(t.id)));
      await deleteManyRecords('topics', dup.duplicateTopicIds);
    }
    if (dup.duplicateFormulaIds.length > 0) {
      const set = new Set(dup.duplicateFormulaIds);
      setFormulas((prev) => prev.filter((f) => !set.has(f.id)));
      await deleteManyRecords('formulas', dup.duplicateFormulaIds);
    }
    if (dup.duplicateFlashcardIds.length > 0) {
      const set = new Set(dup.duplicateFlashcardIds);
      setFlashcards((prev) => prev.filter((c) => !set.has(c.id)));
      await deleteManyRecords('flashcards', dup.duplicateFlashcardIds);
    }

    addToast({
      title: 'Duplicate cleanup complete',
      description: `Removed ${dup.totalDuplicates} duplicate record${dup.totalDuplicates === 1 ? '' : 's'}.`,
      tone: 'success',
    });
    return dup.totalDuplicates;
  }, [addToast, detectDuplicates]);

  // Settings & Backup
  const updateSettings = useCallback(async (patch: Partial<StudySettings>) => {
    const next: StudySettings = {
      ...settingsRef.current,
      ...patch,
      id: 'user_settings',
      updatedAt: new Date().toISOString(),
    };
    setSettings(next);
    await saveSettings(next);
  }, []);

  const toggleTheme = useCallback(async () => {
    const nextTheme = settingsRef.current.theme === 'dark' ? 'light' : 'dark';
    await updateSettings({ theme: nextTheme });
  }, [updateSettings]);

  // Automatic Achievement Unlock & Personal Record Milestone Sync
  useEffect(() => {
    if (loading || !rewardSyncReadyRef.current) return;

    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const currentDateKey = getDhakaDateKey(nowDate);
    const streak = computeStreakStats(
      sessions,
      topics,
      revisions,
      pomodoroRecords,
      currentDateKey
    );
    const evaluated = computeAchievements({
      chapters,
      topics,
      problems,
      formulas,
      questions,
      notes,
      sessions,
      pomodoroRecords,
      revisions,
      recallSessions,
      mistakes,
      flashcardReviews,
      flourishState,
      achievementUnlocks,
      streak,
      todayKey: currentDateKey,
    });

    const existingIds = new Set(achievementUnlocksRef.current.map((u) => u.id));
    const newlyUnlocked = evaluated.filter((a) => a.unlocked && !existingIds.has(a.id));

    const weekComp = computeWeekStudyComparison(sessions, currentDateKey);
    const newPersonalRecords: PersonalProgressRecord[] = [];
    const existingRecordKeys = new Set(
      personalRecordsRef.current.map((r) => `${r.type}::${r.dateKey}::${r.title}`)
    );

    if (
      weekComp.bestDayKey &&
      weekComp.bestDaySeconds >= 3600 &&
      !existingRecordKeys.has(
        `personal_best_day::${weekComp.bestDayKey}::Personal Best Study Day`
      )
    ) {
      // Only record when this day beats any prior stored personal_best_day metric
      const priorMaxDay = personalRecordsRef.current
        .filter((r) => r.type === 'personal_best_day')
        .reduce((max, r) => Math.max(max, r.metricValue || 0), 0);
      if (weekComp.bestDaySeconds > priorMaxDay) {
        newPersonalRecords.push({
          id: generateId(),
          type: 'personal_best_day',
          title: 'Personal Best Study Day',
          detail: `${formatDurationCompact(weekComp.bestDaySeconds)} verified study on ${weekComp.bestDayKey}`,
          metricValue: weekComp.bestDaySeconds,
          dateKey: weekComp.bestDayKey,
          createdAt: nowIso,
        });
      }
    }

    if (newlyUnlocked.length === 0 && newPersonalRecords.length === 0) return;

    const newUnlockRecords: AchievementUnlockRecord[] = newlyUnlocked.map((a) => ({
      id: a.id,
      title: a.title,
      category: a.category,
      unlockedAt: nowIso,
      unlockedDateKey: currentDateKey,
    }));

    if (newUnlockRecords.length > 0) {
      const nextUnlocks = [...newUnlockRecords, ...achievementUnlocksRef.current];
      achievementUnlocksRef.current = nextUnlocks;
      setAchievementUnlocks(nextUnlocks);
    }

    if (newPersonalRecords.length > 0) {
      const nextRecs = [...newPersonalRecords, ...personalRecordsRef.current];
      personalRecordsRef.current = nextRecs;
      setPersonalRecords(nextRecs);
    }

    const puts: Array<{ store: CollectionStoreName; value: unknown }> = [
      ...newUnlockRecords.map((u) => ({
        store: 'achievementUnlocks' as CollectionStoreName,
        value: u,
      })),
      ...newPersonalRecords.map((r) => ({
        store: 'personalRecords' as CollectionStoreName,
        value: r,
      })),
    ];

    void runAtomicBatch({ puts });

    // Surface celebration modal cleanly for non-FLOURISH achievements (FLOURISH triggers its own)
    for (const item of newlyUnlocked) {
      if (item.category === 'flourish_growth') continue;
      enqueueCelebration({
        id: `celebrate_ach_${item.id}`,
        kind: 'achievement',
        title: item.title,
        subtitle: 'Academic Milestone Unlocked',
        description: item.description,
        badgeLabel: item.progressText,
      });
    }
  }, [
    achievementUnlocks,
    chapters,
    enqueueCelebration,
    flashcardReviews,
    flourishState,
    formulas,
    loading,
    mistakes,
    notes,
    pomodoroRecords,
    problems,
    questions,
    recallSessions,
    revisions,
    sessions,
    topics,
  ]);

  const getFullState = useCallback((): FullStudyState => {
    return {
      chapters,
      topics,
      problems,
      formulas,
      questions,
      notes,
      sessions,
      pomodoroRecords,
      revisions,
      journalEntries,
      plannerTasks,
      recallSessions,
      flashcards,
      questionBank,
      quizzes,
      quizAttempts,
      mistakes,
      studyResources,
      examDeadlines,
      customTags,
      calendarNotes,
      flashcardReviews,
      achievementUnlocks,
      personalRecords,
      flourishState,
      missionState,
      settings,
      activeChapterTimers,
      activeTopicTimers,
      activePomodoro,
    };
  }, [
    achievementUnlocks,
    activeChapterTimers,
    activePomodoro,
    activeTopicTimers,
    calendarNotes,
    chapters,
    customTags,
    examDeadlines,
    flashcardReviews,
    flashcards,
    flourishState,
    formulas,
    journalEntries,
    missionState,
    mistakes,
    notes,
    personalRecords,
    plannerTasks,
    pomodoroRecords,
    problems,
    questionBank,
    questions,
    quizAttempts,
    quizzes,
    recallSessions,
    revisions,
    sessions,
    settings,
    studyResources,
    topics,
  ]);

  const exportBackup = useCallback((): StudyBackupPayload => {
    const nowIso = new Date().toISOString();
    updateSettings({ lastBackupAt: nowIso });
    return createBackupPayload(getFullState());
  }, [getFullState, updateSettings]);

  const importBackup = useCallback(
    async (payload: StudyBackupPayload) => {
      rewardSyncReadyRef.current = false;
      await restoreFromBackup(payload);
      const fresh = await loadAllStudyData();
      const reconciledFlourish = reconcileFlourishWithSessions(
        fresh.flourishState,
        fresh.sessions,
        new Date().toISOString(),
        fresh.pomodoroRecords
      );
      if (reconciledFlourish.changed) {
        await saveFlourishState(reconciledFlourish.nextState);
      }
      setChapters(fresh.chapters);
      setTopics(fresh.topics);
      setProblems(fresh.problems);
      setFormulas(fresh.formulas);
      setQuestions(fresh.questions);
      setNotes(fresh.notes);
      setSessions(fresh.sessions);
      setPomodoroRecords(fresh.pomodoroRecords);
      setRevisions(fresh.revisions);
      setJournalEntries(fresh.journalEntries);
      setPlannerTasks(fresh.plannerTasks);
      setRecallSessions(fresh.recallSessions);
      setFlashcards(fresh.flashcards);
      setQuestionBank(fresh.questionBank);
      setQuizzes(fresh.quizzes);
      setQuizAttempts(fresh.quizAttempts);
      setMistakes(fresh.mistakes);
      setStudyResources(fresh.studyResources);
      setExamDeadlines(fresh.examDeadlines);
      setCustomTags(fresh.customTags);
      setCalendarNotes(fresh.calendarNotes);
      setFlashcardReviews(fresh.flashcardReviews);
      setAchievementUnlocks(fresh.achievementUnlocks);
      setPersonalRecords(fresh.personalRecords);
      setFlourishState(reconciledFlourish.nextState);
      setMissionState(fresh.missionState);
      setSettings(fresh.settings);
      setActiveChapterTimers(fresh.activeChapterTimers);
      setActiveTopicTimers(fresh.activeTopicTimers);
      setActivePomodoro(fresh.activePomodoro);
      rewardSyncReadyRef.current = true;
      addToast({
        title: 'Backup restored',
        description: `Imported ${fresh.chapters.length} chapters and ${fresh.sessions.length} study sessions.`,
        tone: 'success',
      });
    },
    [addToast]
  );

  const retryPendingSaves = useCallback(async () => {
    const ok = await retryFailedWrites();
    if (ok) {
      addToast({ title: 'Pending changes saved', tone: 'success' });
    } else {
      addToast({ title: 'Retry failed', description: 'Local storage write could not complete.', tone: 'error' });
    }
  }, [addToast]);

  const value: StudyContextValue = {
    loading,
    error,
    now,
    todayKey,
    chapters,
    topics,
    problems,
    formulas,
    questions,
    notes,
    sessions,
    pomodoroRecords,
    revisions,
    journalEntries,
    plannerTasks,
    recallSessions,
    flashcards,
    quizAttempts,
    mistakes,
    studyResources,
    examDeadlines,
    customTags,
    calendarNotes,
    flashcardReviews,
    achievementUnlocks,
    personalRecords,
    flourishState,
    missionState,
    settings,
    activeChapterTimers,
    activeTopicTimers,
    activePomodoro,
    saveState,
    retryPendingSaves,
    registerFlushHandler,
    flushPendingSaves,
    toasts,
    confirmDialog,
    activeCelebration: celebrationQueue[0] || null,
    dismissCelebration,
    rainCelebration,
    dismissRainCelebration,
    addToast,
    dismissToast,
    requestConfirm,
    closeConfirm,
    addChapters,
    updateChapterTitle,
    updateChapterStatus,
    updateChapterPriority,
    deleteChapter,
    updateTopic,
    reorderTopics,
    deleteTopic,
    addProblem,
    updateProblem,
    deleteProblem,
    addFormula,
    updateFormula,
    deleteFormula,
    addQuestion,
    updateQuestion,
    deleteQuestion,
    addNote,
    updateNote,
    deleteNote,
    updateSessionReflection,
    getTopicTimerElapsedSeconds,
    startTopicTimer,
    pauseTopicTimer,
    resumeTopicTimer,
    stopAndSaveTopicTimer,
    resetTopicTimer,
    getChapterTimerElapsedSeconds,
    startChapterTimer,
    pauseChapterTimer,
    resumeChapterTimer,
    stopAndSaveChapterTimer,
    resetChapterTimer,
    getPomodoroElapsedSeconds,
    startPomodoro,
    pausePomodoro,
    resumePomodoro,
    resetPomodoro,
    skipPomodoroBreak,
    endPomodoroSession,
    setPomodoroLinkedChapter,
    setPomodoroLinkedTopic,
    setPomodoroSessionNotes,
    setPomodoroCustomDurations,
    updateFlourishCosmetics,
    updateMissionState,
    scheduleTopicRevisions,
    scheduleCustomRevision,
    completeRevision,
    postponeRevision,
    rescheduleRevision,
    saveJournalEntry,
    deleteJournalEntry,
    addPlannerTask,
    addPlannerTasks,
    updatePlannerTask,
    deletePlannerTask,
    addRecallSession,
    deleteRecallSession,
    addFlashcard,
    updateFlashcard,
    reviewFlashcard,
    recordWeeklyFlashcardOutcome,
    deleteFlashcard,
    addCalendarNote,
    updateCalendarNote,
    deleteCalendarNote,
    submitQuizAttempt,
    deleteQuizAttempt,
    addMistake,
    updateMistake,
    deleteMistake,
    addStudyResource,
    updateStudyResource,
    deleteStudyResource,
    addExamDeadline,
    updateExamDeadline,
    deleteExamDeadline,
    addCustomTag,
    deleteCustomTag,
    detectDuplicates,
    cleanDuplicates,
    updateSettings,
    toggleTheme,
    exportBackup,
    importBackup,
    getFullState,
  };

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
};

export function useStudy(): StudyContextValue {
  const ctx = useContext(StudyContext);
  if (!ctx) {
    throw new Error('useStudy must be used within StudyProvider');
  }
  return ctx;
}
