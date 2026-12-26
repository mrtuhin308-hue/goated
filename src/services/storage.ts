import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { buildPreloadedChapters } from '../constants/preloadedChapters';
import { buildPreloadedTopics } from '../constants/preloadedTopics';
import { DEFAULT_SETTINGS, SUBJECT_MAP } from '../constants/subjects';
import {
  ActiveChapterTimer,
  ActivePomodoroState,
  ActiveRecallRecord,
  ActiveTopicTimer,
  AchievementUnlockRecord,
  BankQuestion,
  CalendarNote,
  Chapter,
  ChapterNote,
  CustomStudyTarget,
  CustomStudyTargetsRecord,
  CustomTag,
  DifficultQuestion,
  Endgame50State,
  ExamConfigsState,
  ExamDeadline,
  FixedExamState,
  Flashcard,
  FlashcardReviewRecord,
  FlourishState,
  FormulaItem,
  JournalEntry,
  MissionSettingsState,
  MistakeEntry,
  OrcaEconomyState,
  PersonalProgressRecord,
  PlannerTask,
  PomodoroRecord,
  QuizAttempt,
  RevisionItem,
  StudyBackupPayload,
  StudyMusicState,
  StudyProblem,
  StudyQuiz,
  StudyResource,
  StudySession,
  StudySettings,
  StudyTubeState,
  SyllabusDecoderState,
  Topic,
  TopicStatus,
  WifeyState,
} from '../types/study';
import { DEFAULT_ORCA_USER_ID } from '../constants/orcaEconomy';
import { createInitialFlourishState } from '../constants/flourish';
import { formatDurationCompact } from '../utils/time';

export function createInitialMissionState(
  nowIso: string = new Date().toISOString()
): MissionSettingsState {
  return {
    id: 'missions_state',
    enabled: true,
    dailyFocusMinutesTarget: 90,
    dailyTopicsTarget: 2,
    dailyRevisionsTarget: 2,
    weeklyStudyHoursTarget: 12,
    weeklyFlashcardTarget: 15,
    weeklyRevisionsTarget: 8,
    updatedAt: nowIso,
  };
}

interface TuhinDbSchema extends DBSchema {
  chapters: { key: string; value: Chapter };
  topics: { key: string; value: Topic };
  problems: { key: string; value: StudyProblem };
  formulas: { key: string; value: FormulaItem };
  questions: { key: string; value: DifficultQuestion };
  notes: { key: string; value: ChapterNote };
  sessions: { key: string; value: StudySession };
  pomodoroRecords: { key: string; value: PomodoroRecord };
  revisions: { key: string; value: RevisionItem };
  journalEntries: { key: string; value: JournalEntry };
  plannerTasks: { key: string; value: PlannerTask };
  recallSessions: { key: string; value: ActiveRecallRecord };
  flashcards: { key: string; value: Flashcard };
  questionBank: { key: string; value: BankQuestion };
  quizzes: { key: string; value: StudyQuiz };
  quizAttempts: { key: string; value: QuizAttempt };
  mistakes: { key: string; value: MistakeEntry };
  studyResources: { key: string; value: StudyResource };
  examDeadlines: { key: string; value: ExamDeadline };
  customTags: { key: string; value: CustomTag };
  calendarNotes: { key: string; value: CalendarNote };
  flashcardReviews: { key: string; value: FlashcardReviewRecord };
  achievementUnlocks: { key: string; value: AchievementUnlockRecord };
  personalRecords: { key: string; value: PersonalProgressRecord };
  appState: {
    key: string;
    value:
      | FlourishState
      | MissionSettingsState
      | CustomStudyTargetsRecord
      | Endgame50State
      | WifeyState
      | ExamConfigsState
      | StudyTubeState
      | StudyMusicState
      | FixedExamState
      | SyllabusDecoderState
      | OrcaEconomyState;
  };
  settings: { key: string; value: StudySettings };
  runtimeTimers: {
    key: string;
    value: {
      id: string;
      payload:
        | Record<string, ActiveChapterTimer>
        | Record<string, ActiveTopicTimer>
        | ActivePomodoroState;
    };
  };
}

const DB_NAME = 'tuhin-hsc-study-db';
const DB_VERSION = 5;

const ALL_COLLECTION_STORES = [
  'chapters',
  'topics',
  'problems',
  'formulas',
  'questions',
  'notes',
  'sessions',
  'pomodoroRecords',
  'revisions',
  'journalEntries',
  'plannerTasks',
  'recallSessions',
  'flashcards',
  'questionBank',
  'quizzes',
  'quizAttempts',
  'mistakes',
  'studyResources',
  'examDeadlines',
  'customTags',
  'calendarNotes',
  'flashcardReviews',
  'achievementUnlocks',
  'personalRecords',
] as const;

export type CollectionStoreName = (typeof ALL_COLLECTION_STORES)[number];
export type AnyStoreName = CollectionStoreName | 'appState' | 'settings' | 'runtimeTimers';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface SaveStateSnapshot {
  status: SaveStatus;
  pendingCount: number;
  lastSavedAt: string | null;
  errorMessage: string | null;
}

type SaveListener = (snapshot: SaveStateSnapshot) => void;

let saveSnapshot: SaveStateSnapshot = {
  status: 'idle',
  pendingCount: 0,
  lastSavedAt: null,
  errorMessage: null,
};

const saveListeners = new Set<SaveListener>();
let writeTail: Promise<void> = Promise.resolve();
let failedWriteQueue: Array<() => Promise<void>> = [];

function notifySaveListeners() {
  for (const listener of saveListeners) {
    try {
      listener(saveSnapshot);
    } catch {
      // ignore subscriber errors
    }
  }
}

export function getSaveStateSnapshot(): SaveStateSnapshot {
  return saveSnapshot;
}

export function subscribeSaveState(listener: SaveListener): () => void {
  saveListeners.add(listener);
  listener(saveSnapshot);
  return () => {
    saveListeners.delete(listener);
  };
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runWithRetry(op: () => Promise<void>): Promise<void> {
  const backoffs = [150, 400];
  let lastError: unknown;
  for (let attempt = 0; attempt <= backoffs.length; attempt++) {
    try {
      await op();
      return;
    } catch (err) {
      lastError = err;
      if (attempt < backoffs.length) {
        await waitMs(backoffs[attempt]);
      }
    }
  }
  throw lastError;
}

/**
 * Serializes all IndexedDB mutations onto a single FIFO write queue so
 * concurrent updates never interleave or overwrite newer records, and only
 * reports `'saved'` after `tx.done` has genuinely completed.
 */
function enqueueWrite(op: () => Promise<void>): Promise<void> {
  saveSnapshot = {
    ...saveSnapshot,
    status: 'saving',
    pendingCount: saveSnapshot.pendingCount + 1,
    errorMessage: null,
  };
  notifySaveListeners();

  const task = writeTail.then(async () => {
    try {
      await runWithRetry(op);
      const remaining = Math.max(0, saveSnapshot.pendingCount - 1);
      saveSnapshot = {
        status: remaining > 0 ? 'saving' : failedWriteQueue.length > 0 ? 'error' : 'saved',
        pendingCount: remaining,
        lastSavedAt: new Date().toISOString(),
        errorMessage: failedWriteQueue.length > 0 ? saveSnapshot.errorMessage : null,
      };
      notifySaveListeners();
    } catch (err) {
      failedWriteQueue.push(op);
      const remaining = Math.max(0, saveSnapshot.pendingCount - 1);
      const message =
        err instanceof Error ? err.message : 'Failed to persist changes to local storage.';
      saveSnapshot = {
        ...saveSnapshot,
        status: 'error',
        pendingCount: remaining,
        errorMessage: message,
      };
      notifySaveListeners();
      throw err;
    }
  });

  writeTail = task.catch(() => undefined);
  return task;
}

export async function retryFailedWrites(): Promise<boolean> {
  if (failedWriteQueue.length === 0) return true;
  const toRetry = [...failedWriteQueue];
  failedWriteQueue = [];
  let allOk = true;
  for (const op of toRetry) {
    try {
      await enqueueWrite(op);
    } catch {
      allOk = false;
    }
  }
  return allOk;
}

let dbPromise: Promise<IDBPDatabase<TuhinDbSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<TuhinDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<TuhinDbSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const allStores: (keyof TuhinDbSchema)[] = [
          ...ALL_COLLECTION_STORES,
          'appState',
          'settings',
          'runtimeTimers',
        ];
        for (const store of allStores) {
          if (!db.objectStoreNames.contains(store as never)) {
            db.createObjectStore(store as never, { keyPath: 'id' });
          }
        }
      },
    });
  }
  return dbPromise;
}

export function normalizeTopicRecord(
  raw: Partial<Topic> &
    Pick<Topic, 'id' | 'chapterId' | 'subjectId' | 'paperKey' | 'title' | 'createdAt' | 'updatedAt'>,
  fallbackIndex = 0
): Topic {
  const status: TopicStatus =
    raw.status === 'not_started' || raw.status === 'in_progress' || raw.status === 'completed'
      ? raw.status
      : raw.completed
        ? 'completed'
        : 'not_started';
  return {
    description: '',
    ...raw,
    status,
    completed: status === 'completed',
    order:
      typeof raw.order === 'number' && Number.isFinite(raw.order)
        ? raw.order
        : fallbackIndex + 1,
    accumulatedSeconds:
      typeof raw.accumulatedSeconds === 'number' && Number.isFinite(raw.accumulatedSeconds)
        ? Math.max(0, Math.floor(raw.accumulatedSeconds))
        : 0,
  };
}

function normalizeTitleKey(chapterId: string, title: string): string {
  return `${chapterId}::${title.trim().replace(/\s+/g, ' ').toLowerCase()}`;
}

async function ensurePreloadedCatalog(
  db: IDBPDatabase<TuhinDbSchema>,
  existingChapters: Chapter[],
  existingTopics: Topic[]
): Promise<{ chapters: Chapter[]; topics: Topic[] }> {
  const nowIso = new Date().toISOString();

  // 1. Seed any missing preloaded chapters non-destructively
  const existingChapterIds = new Set(existingChapters.map((c) => c.id));
  const chapterSeeds = buildPreloadedChapters(nowIso);
  const missingChapters = chapterSeeds.filter((s) => !existingChapterIds.has(s.id));

  let chapters = existingChapters;
  if (missingChapters.length > 0) {
    const tx = db.transaction('chapters', 'readwrite');
    for (const seed of missingChapters) {
      await tx.store.put(seed);
    }
    await tx.done;
    chapters = [...existingChapters, ...missingChapters];
  }

  // 2. Seed all verbatim preloaded PDF topics non-destructively
  const existingTopicIds = new Set(existingTopics.map((t) => t.id));
  const existingTitleKeys = new Set(
    existingTopics.map((t) => normalizeTitleKey(t.chapterId, t.title))
  );
  const topicSeeds = buildPreloadedTopics(chapters, nowIso);
  const missingTopics = topicSeeds.filter(
    (seed) =>
      !existingTopicIds.has(seed.id) &&
      !existingTitleKeys.has(normalizeTitleKey(seed.chapterId, seed.title))
  );

  let topics = existingTopics;
  if (missingTopics.length > 0) {
    const tx = db.transaction('topics', 'readwrite');
    for (const seed of missingTopics) {
      await tx.store.put(seed);
    }
    await tx.done;
    topics = [...existingTopics, ...missingTopics];
  }

  return { chapters, topics };
}

export interface FullStudyState {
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
  questionBank: BankQuestion[];
  quizzes: StudyQuiz[];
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
}

export async function loadAllStudyData(): Promise<FullStudyState> {
  const db = await getDb();
  const [
    chaptersRaw,
    topicsRaw,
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
    flourishRecord,
    missionsRecord,
    settingsRecord,
    chapterTimersRecord,
    topicTimersRecord,
    pomodoroRuntimeRecord,
  ] = await Promise.all([
    db.getAll('chapters'),
    db.getAll('topics'),
    db.getAll('problems'),
    db.getAll('formulas'),
    db.getAll('questions'),
    db.getAll('notes'),
    db.getAll('sessions'),
    db.getAll('pomodoroRecords'),
    db.getAll('revisions'),
    db.getAll('journalEntries'),
    db.getAll('plannerTasks'),
    db.getAll('recallSessions'),
    db.getAll('flashcards'),
    db.getAll('questionBank'),
    db.getAll('quizzes'),
    db.getAll('quizAttempts'),
    db.getAll('mistakes'),
    db.getAll('studyResources'),
    db.getAll('examDeadlines'),
    db.getAll('customTags'),
    db.getAll('calendarNotes'),
    db.getAll('flashcardReviews'),
    db.getAll('achievementUnlocks'),
    db.getAll('personalRecords'),
    db.get('appState', 'flourish_state'),
    db.get('appState', 'missions_state'),
    db.get('settings', 'user_settings'),
    db.get('runtimeTimers', 'active_chapter_timers'),
    db.get('runtimeTimers', 'active_topic_timers'),
    db.get('runtimeTimers', 'active_pomodoro'),
  ]);

  const seeded = await ensurePreloadedCatalog(db, chaptersRaw, topicsRaw);
  const chapters = seeded.chapters;

  const settings: StudySettings = settingsRecord
    ? {
        ...DEFAULT_SETTINGS,
        ...settingsRecord,
        revisionRules: {
          ...DEFAULT_SETTINGS.revisionRules!,
          ...(settingsRecord.revisionRules || {}),
        },
        subjectPriorities: {
          ...DEFAULT_SETTINGS.subjectPriorities,
          ...(settingsRecord.subjectPriorities || {}),
        },
        dashboardWidgets:
          settingsRecord.dashboardWidgets && settingsRecord.dashboardWidgets.length > 0
            ? settingsRecord.dashboardWidgets
            : DEFAULT_SETTINGS.dashboardWidgets,
      }
    : DEFAULT_SETTINGS;

  if (!settingsRecord) {
    await db.put('settings', settings);
  }

  const flourishState: FlourishState =
    flourishRecord && flourishRecord.id === 'flourish_state'
      ? {
          ...createInitialFlourishState(),
          ...(flourishRecord as FlourishState),
        }
      : createInitialFlourishState();

  const missionState: MissionSettingsState =
    missionsRecord && missionsRecord.id === 'missions_state'
      ? {
          ...createInitialMissionState(),
          ...(missionsRecord as MissionSettingsState),
        }
      : createInitialMissionState();

  const topics = seeded.topics
    .slice()
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt.localeCompare(b.createdAt))
    .map((t, idx) => normalizeTopicRecord(t, idx));

  return {
    chapters: chapters.sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt)),
    topics,
    problems: problems.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    formulas: formulas.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    questions: questions.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    notes: notes.sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt)
    ),
    sessions: sessions.sort((a, b) => b.endedAt.localeCompare(a.endedAt)),
    pomodoroRecords: pomodoroRecords.sort((a, b) => b.endedAt.localeCompare(a.endedAt)),
    revisions: revisions.sort((a, b) => a.scheduledDateKey.localeCompare(b.scheduledDateKey)),
    journalEntries: journalEntries.sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
    plannerTasks: plannerTasks.sort((a, b) =>
      a.scheduledDateKey.localeCompare(b.scheduledDateKey)
    ),
    recallSessions: recallSessions.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    flashcards: flashcards.sort((a, b) => a.nextReviewDateKey.localeCompare(b.nextReviewDateKey)),
    questionBank: questionBank.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    quizzes: quizzes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    quizAttempts: quizAttempts.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
    mistakes: mistakes.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    studyResources: studyResources.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    examDeadlines: examDeadlines.sort((a, b) => a.examDateIso.localeCompare(b.examDateIso)),
    customTags: customTags.sort((a, b) => a.name.localeCompare(b.name)),
    calendarNotes: calendarNotes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    flashcardReviews: flashcardReviews.sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt)),
    achievementUnlocks: achievementUnlocks.sort((a, b) => b.unlockedAt.localeCompare(a.unlockedAt)),
    personalRecords: personalRecords.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    flourishState,
    missionState,
    settings,
    activeChapterTimers:
      (chapterTimersRecord?.payload as Record<string, ActiveChapterTimer>) || {},
    activeTopicTimers:
      (topicTimersRecord?.payload as Record<string, ActiveTopicTimer>) || {},
    activePomodoro: (pomodoroRuntimeRecord?.payload as ActivePomodoroState) || null,
  };
}

export async function putRecord<K extends CollectionStoreName>(
  store: K,
  value: TuhinDbSchema[K]['value']
): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction(store, 'readwrite');
    await tx.store.put(value);
    await tx.done;
  });
}

export async function putManyRecords<K extends CollectionStoreName>(
  store: K,
  values: TuhinDbSchema[K]['value'][]
): Promise<void> {
  if (values.length === 0) return;
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction(store, 'readwrite');
    for (const v of values) {
      await tx.store.put(v);
    }
    await tx.done;
  });
}

export async function deleteRecord(store: CollectionStoreName, id: string): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction(store, 'readwrite');
    await tx.store.delete(id);
    await tx.done;
  });
}

export async function deleteManyRecords(
  store: CollectionStoreName,
  ids: string[]
): Promise<void> {
  if (ids.length === 0) return;
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction(store, 'readwrite');
    for (const id of ids) {
      await tx.store.delete(id);
    }
    await tx.done;
  });
}

export interface AtomicWriteBatch {
  puts?: Array<{ store: CollectionStoreName; value: unknown }>;
  deletes?: Array<{ store: CollectionStoreName; id: string }>;
  settings?: StudySettings;
  flourishState?: FlourishState;
  missionState?: MissionSettingsState;
  activeChapterTimers?: Record<string, ActiveChapterTimer>;
  activeTopicTimers?: Record<string, ActiveTopicTimer>;
  activePomodoro?: ActivePomodoroState | null;
  includeActivePomodoro?: boolean;
}

/**
 * Executes an atomic multi-store readwrite IndexedDB transaction inside the
 * serialized write queue so related updates (e.g. session + topic + runtimeTimer)
 * succeed or roll back together.
 */
export async function runAtomicBatch(batch: AtomicWriteBatch): Promise<void> {
  const storeSet = new Set<AnyStoreName>();
  for (const p of batch.puts || []) storeSet.add(p.store);
  for (const d of batch.deletes || []) storeSet.add(d.store);
  if (batch.settings) storeSet.add('settings');
  if (batch.flourishState || batch.missionState) storeSet.add('appState');
  if (
    batch.activeChapterTimers !== undefined ||
    batch.activeTopicTimers !== undefined ||
    batch.includeActivePomodoro
  ) {
    storeSet.add('runtimeTimers');
  }

  const stores = Array.from(storeSet);
  if (stores.length === 0) return;

  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction(stores, 'readwrite');

    for (const p of batch.puts || []) {
      await tx.objectStore(p.store).put(p.value as never);
    }
    for (const d of batch.deletes || []) {
      await tx.objectStore(d.store).delete(d.id);
    }
    if (batch.settings) {
      await tx.objectStore('settings').put(batch.settings);
    }
    if (storeSet.has('appState')) {
      const appStore = tx.objectStore('appState');
      if (batch.flourishState) {
        await appStore.put(batch.flourishState);
      }
      if (batch.missionState) {
        await appStore.put(batch.missionState);
      }
    }
    if (storeSet.has('runtimeTimers')) {
      const rt = tx.objectStore('runtimeTimers');
      if (batch.activeChapterTimers !== undefined) {
        await rt.put({ id: 'active_chapter_timers', payload: batch.activeChapterTimers });
      }
      if (batch.activeTopicTimers !== undefined) {
        await rt.put({ id: 'active_topic_timers', payload: batch.activeTopicTimers });
      }
      if (batch.includeActivePomodoro) {
        if (batch.activePomodoro) {
          await rt.put({ id: 'active_pomodoro', payload: batch.activePomodoro });
        } else {
          await rt.delete('active_pomodoro');
        }
      }
    }

    await tx.done;
  });
}

export async function saveFlourishState(state: FlourishState): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('appState', 'readwrite');
    await tx.store.put(state);
    await tx.done;
  });
}

export async function saveMissionState(state: MissionSettingsState): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('appState', 'readwrite');
    await tx.store.put(state);
    await tx.done;
  });
}

export async function saveSettings(settings: StudySettings): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('settings', 'readwrite');
    await tx.store.put(settings);
    await tx.done;
  });
}

export async function saveActiveChapterTimers(
  timers: Record<string, ActiveChapterTimer>
): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('runtimeTimers', 'readwrite');
    await tx.store.put({
      id: 'active_chapter_timers',
      payload: timers,
    });
    await tx.done;
  });
}

export async function saveActiveTopicTimers(
  timers: Record<string, ActiveTopicTimer>
): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('runtimeTimers', 'readwrite');
    await tx.store.put({
      id: 'active_topic_timers',
      payload: timers,
    });
    await tx.done;
  });
}

export async function saveActivePomodoro(state: ActivePomodoroState | null): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('runtimeTimers', 'readwrite');
    if (!state) {
      await tx.store.delete('active_pomodoro');
    } else {
      await tx.store.put({
        id: 'active_pomodoro',
        payload: state,
      });
    }
    await tx.done;
  });
}

export function createInitialEndgameState(
  nowIso: string = new Date().toISOString()
): Endgame50State {
  return {
    id: 'endgame_50_day_state',
    taskProgress: {},
    manuallyUnlockedDays: [],
    dayCompletedAt: {},
    updatedAt: nowIso,
  };
}

export function createInitialWifeyState(
  nowIso: string = new Date().toISOString()
): WifeyState {
  return {
    id: 'wifey_state',
    activeRoutineId: null,
    activeDateKey: null,
    dailyHistory: {},
    updatedAt: nowIso,
  };
}

export function createInitialExamConfigsState(
  nowIso: string = new Date().toISOString()
): ExamConfigsState {
  return {
    id: 'exam_configs_state',
    items: [],
    updatedAt: nowIso,
  };
}

export function createInitialStudyTubeState(
  nowIso: string = new Date().toISOString()
): StudyTubeState {
  return {
    id: 'study_tube_state',
    videos: [],
    activeVideoId: null,
    updatedAt: nowIso,
  };
}

export function createInitialStudyMusicState(
  nowIso: string = new Date().toISOString()
): StudyMusicState {
  return {
    id: 'study_music_state',
    selectedCategory: 'deep_focus',
    selectedTrackId: 'df_brown',
    volume: 65,
    muted: false,
    updatedAt: nowIso,
  };
}

export async function loadEndgameState(): Promise<Endgame50State> {
  const db = await getDb();
  const record = await db.get('appState', 'endgame_50_day_state');
  if (record && record.id === 'endgame_50_day_state') {
    const raw = record as Endgame50State;
    return {
      ...createInitialEndgameState(),
      ...raw,
      taskProgress: raw.taskProgress || {},
      manuallyUnlockedDays: Array.isArray(raw.manuallyUnlockedDays)
        ? raw.manuallyUnlockedDays
        : [],
      dayCompletedAt: raw.dayCompletedAt || {},
    };
  }
  return createInitialEndgameState();
}

export async function saveEndgameState(state: Endgame50State): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('appState', 'readwrite');
    await tx.store.put({
      ...state,
      id: 'endgame_50_day_state',
      updatedAt: new Date().toISOString(),
    });
    await tx.done;
  });
}

export async function loadWifeyState(): Promise<WifeyState> {
  const db = await getDb();
  const record = await db.get('appState', 'wifey_state');
  if (record && record.id === 'wifey_state') {
    const raw = record as WifeyState;
    return {
      ...createInitialWifeyState(),
      ...raw,
      dailyHistory: raw.dailyHistory || {},
    };
  }
  return createInitialWifeyState();
}

export async function saveWifeyState(state: WifeyState): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('appState', 'readwrite');
    await tx.store.put({
      ...state,
      id: 'wifey_state',
      updatedAt: new Date().toISOString(),
    });
    await tx.done;
  });
}

export async function loadExamConfigsState(): Promise<ExamConfigsState> {
  const db = await getDb();
  const record = await db.get('appState', 'exam_configs_state');
  if (record && record.id === 'exam_configs_state') {
    const raw = record as ExamConfigsState;
    return {
      ...createInitialExamConfigsState(),
      ...raw,
      items: Array.isArray(raw.items) ? raw.items : [],
    };
  }
  return createInitialExamConfigsState();
}

export async function saveExamConfigsState(state: ExamConfigsState): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('appState', 'readwrite');
    await tx.store.put({
      ...state,
      id: 'exam_configs_state',
      updatedAt: new Date().toISOString(),
    });
    await tx.done;
  });
}

export async function loadStudyTubeState(): Promise<StudyTubeState> {
  const db = await getDb();
  const record = await db.get('appState', 'study_tube_state');
  if (record && record.id === 'study_tube_state') {
    const raw = record as StudyTubeState;
    return {
      ...createInitialStudyTubeState(),
      ...raw,
      videos: Array.isArray(raw.videos) ? raw.videos : [],
    };
  }
  return createInitialStudyTubeState();
}

export async function saveStudyTubeState(state: StudyTubeState): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('appState', 'readwrite');
    await tx.store.put({
      ...state,
      id: 'study_tube_state',
      updatedAt: new Date().toISOString(),
    });
    await tx.done;
  });
}

export async function loadStudyMusicState(): Promise<StudyMusicState> {
  const db = await getDb();
  const record = await db.get('appState', 'study_music_state');
  if (record && record.id === 'study_music_state') {
    const raw = record as StudyMusicState;
    return {
      ...createInitialStudyMusicState(),
      ...raw,
    };
  }
  return createInitialStudyMusicState();
}

export async function saveStudyMusicState(state: StudyMusicState): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('appState', 'readwrite');
    await tx.store.put({
      ...state,
      id: 'study_music_state',
      updatedAt: new Date().toISOString(),
    });
    await tx.done;
  });
}

export function createInitialFixedExamState(
  nowIso: string = new Date().toISOString()
): FixedExamState {
  return {
    id: 'fixed_exam_state',
    activeSession: null,
    attempts: [],
    updatedAt: nowIso,
  };
}

export async function loadFixedExamState(): Promise<FixedExamState> {
  const db = await getDb();
  const record = await db.get('appState', 'fixed_exam_state');
  if (record && record.id === 'fixed_exam_state') {
    const raw = record as FixedExamState;
    return {
      ...createInitialFixedExamState(),
      ...raw,
      activeSession: raw.activeSession || null,
      attempts: Array.isArray(raw.attempts) ? raw.attempts : [],
    };
  }
  return createInitialFixedExamState();
}

export async function saveFixedExamState(state: FixedExamState): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('appState', 'readwrite');
    await tx.store.put({
      ...state,
      id: 'fixed_exam_state',
      updatedAt: new Date().toISOString(),
    });
    await tx.done;
  });
}

export function createInitialSyllabusDecoderState(
  nowIso: string = new Date().toISOString()
): SyllabusDecoderState {
  return {
    id: 'syllabus_decoder_state',
    completedSerials: {},
    completedAt: {},
    updatedAt: nowIso,
  };
}

export async function loadSyllabusDecoderState(): Promise<SyllabusDecoderState> {
  const db = await getDb();
  const record = await db.get('appState', 'syllabus_decoder_state');
  if (record && record.id === 'syllabus_decoder_state') {
    const raw = record as SyllabusDecoderState;
    return {
      ...createInitialSyllabusDecoderState(),
      ...raw,
      completedSerials:
        raw.completedSerials && typeof raw.completedSerials === 'object'
          ? raw.completedSerials
          : {},
      completedAt:
        raw.completedAt && typeof raw.completedAt === 'object' ? raw.completedAt : {},
    };
  }
  return createInitialSyllabusDecoderState();
}

export async function saveSyllabusDecoderState(state: SyllabusDecoderState): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('appState', 'readwrite');
    await tx.store.put({
      ...state,
      id: 'syllabus_decoder_state',
      updatedAt: new Date().toISOString(),
    });
    await tx.done;
  });
}

export function createInitialOrcaEconomyState(
  nowIso: string = new Date().toISOString()
): OrcaEconomyState {
  return {
    id: 'orca_economy_state',
    activeUserId: DEFAULT_ORCA_USER_ID,
    accounts: {},
    updatedAt: nowIso,
  };
}

export async function loadOrcaEconomyState(): Promise<OrcaEconomyState> {
  const db = await getDb();
  const record = await db.get('appState', 'orca_economy_state');
  if (record && record.id === 'orca_economy_state') {
    const raw = record as OrcaEconomyState;
    return {
      ...createInitialOrcaEconomyState(),
      ...raw,
      activeUserId: raw.activeUserId || DEFAULT_ORCA_USER_ID,
      accounts: raw.accounts && typeof raw.accounts === 'object' ? raw.accounts : {},
    };
  }
  return createInitialOrcaEconomyState();
}

export async function saveOrcaEconomyState(state: OrcaEconomyState): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('appState', 'readwrite');
    await tx.store.put({
      ...state,
      id: 'orca_economy_state',
      updatedAt: new Date().toISOString(),
    });
    await tx.done;
  });
}

/**
 * Runs an atomic read-modify-write update on orca_economy_state inside the serialized
 * IndexedDB write queue so concurrent reward checks or purchases cannot race or double-spend.
 */
export async function mutateOrcaEconomyAtomic<T>(
  mutator: (current: OrcaEconomyState) => { nextState: OrcaEconomyState; result: T; changed: boolean }
): Promise<T> {
  let captured!: T;
  await enqueueWrite(async () => {
    const db = await getDb();
    const tx = db.transaction('appState', 'readwrite');
    const record = await tx.store.get('orca_economy_state');
    const current: OrcaEconomyState =
      record && record.id === 'orca_economy_state'
        ? {
            ...createInitialOrcaEconomyState(),
            ...(record as OrcaEconomyState),
            activeUserId: (record as OrcaEconomyState).activeUserId || DEFAULT_ORCA_USER_ID,
            accounts:
              (record as OrcaEconomyState).accounts &&
              typeof (record as OrcaEconomyState).accounts === 'object'
                ? (record as OrcaEconomyState).accounts
                : {},
          }
        : createInitialOrcaEconomyState();

    const { nextState, result, changed } = mutator(current);
    if (changed) {
      await tx.store.put({
        ...nextState,
        id: 'orca_economy_state',
        updatedAt: new Date().toISOString(),
      });
    }
    await tx.done;
    captured = result;
  });
  return captured;
}

export function createBackupPayload(
  state: FullStudyState,
  extras?: {
    customStudyTargets?: CustomStudyTarget[];
    endgameState?: Endgame50State;
    wifeyState?: WifeyState;
    examConfigsState?: ExamConfigsState;
    studyTubeState?: StudyTubeState;
    studyMusicState?: StudyMusicState;
    fixedExamState?: FixedExamState;
    syllabusDecoderState?: SyllabusDecoderState;
    orcaEconomyState?: OrcaEconomyState;
  }
): StudyBackupPayload {
  return {
    version: 5,
    appName: 'ORCA',
    exportedAt: new Date().toISOString(),
    data: {
      chapters: state.chapters,
      topics: state.topics,
      problems: state.problems,
      formulas: state.formulas,
      questions: state.questions,
      notes: state.notes,
      sessions: state.sessions,
      pomodoroRecords: state.pomodoroRecords,
      revisions: state.revisions,
      journalEntries: state.journalEntries,
      plannerTasks: state.plannerTasks,
      recallSessions: state.recallSessions,
      flashcards: state.flashcards,
      questionBank: state.questionBank,
      quizzes: state.quizzes,
      quizAttempts: state.quizAttempts,
      mistakes: state.mistakes,
      studyResources: state.studyResources,
      examDeadlines: state.examDeadlines,
      customTags: state.customTags,
      calendarNotes: state.calendarNotes,
      flashcardReviews: state.flashcardReviews,
      achievementUnlocks: state.achievementUnlocks,
      personalRecords: state.personalRecords,
      flourishState: state.flourishState,
      missionState: state.missionState,
      customStudyTargets: extras?.customStudyTargets,
      endgameState: extras?.endgameState,
      wifeyState: extras?.wifeyState,
      examConfigsState: extras?.examConfigsState,
      studyTubeState: extras?.studyTubeState,
      studyMusicState: extras?.studyMusicState,
      fixedExamState: extras?.fixedExamState,
      syllabusDecoderState: extras?.syllabusDecoderState,
      orcaEconomyState: extras?.orcaEconomyState,
      settings: state.settings,
    },
  };
}

export interface ValidatedBackupResult {
  valid: boolean;
  error?: string;
  payload?: StudyBackupPayload;
  counts?: {
    chapters: number;
    topics: number;
    notes: number;
    sessions: number;
    revisions: number;
    flashcards: number;
    questionBank: number;
    mistakes: number;
    journalEntries: number;
    calendarNotes: number;
    flashcardReviews: number;
  };
}

export function validateBackupJson(rawText: string): ValidatedBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { valid: false, error: 'Invalid JSON file. Please select a valid ORCA backup.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, error: 'Backup file structure is invalid.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (
    (obj.appName !== 'ORCA' &&
      obj.appName !== 'LUMORA' &&
      obj.appName !== 'শিকড়' &&
      obj.appName !== 'TUHIN') ||
    typeof obj.data !== 'object' ||
    !obj.data
  ) {
    return { valid: false, error: 'This file is not a recognized ORCA study backup.' };
  }

  const data = obj.data as Record<string, unknown>;
  const coreArrays = [
    'chapters',
    'topics',
    'problems',
    'formulas',
    'questions',
    'notes',
    'sessions',
    'pomodoroRecords',
    'revisions',
    'journalEntries',
  ];

  for (const key of coreArrays) {
    if (!Array.isArray(data[key])) {
      return { valid: false, error: `Backup file is missing valid "${key}" records.` };
    }
  }

  if (!data.settings || typeof data.settings !== 'object') {
    return { valid: false, error: 'Backup file is missing valid settings data.' };
  }

  const normalized: StudyBackupPayload = {
    version: 5,
    appName: 'ORCA',
    exportedAt: String(obj.exportedAt || new Date().toISOString()),
    data: {
      chapters: data.chapters as Chapter[],
      topics: (data.topics as Topic[]).map((t, idx) => normalizeTopicRecord(t, idx)),
      problems: data.problems as StudyProblem[],
      formulas: data.formulas as FormulaItem[],
      questions: data.questions as DifficultQuestion[],
      notes: data.notes as ChapterNote[],
      sessions: data.sessions as StudySession[],
      pomodoroRecords: data.pomodoroRecords as PomodoroRecord[],
      revisions: data.revisions as RevisionItem[],
      journalEntries: data.journalEntries as JournalEntry[],
      plannerTasks: Array.isArray(data.plannerTasks) ? (data.plannerTasks as PlannerTask[]) : [],
      recallSessions: Array.isArray(data.recallSessions)
        ? (data.recallSessions as ActiveRecallRecord[])
        : [],
      flashcards: Array.isArray(data.flashcards) ? (data.flashcards as Flashcard[]) : [],
      questionBank: Array.isArray(data.questionBank)
        ? (data.questionBank as BankQuestion[])
        : [],
      quizzes: Array.isArray(data.quizzes) ? (data.quizzes as StudyQuiz[]) : [],
      quizAttempts: Array.isArray(data.quizAttempts)
        ? (data.quizAttempts as QuizAttempt[])
        : [],
      mistakes: Array.isArray(data.mistakes) ? (data.mistakes as MistakeEntry[]) : [],
      studyResources: Array.isArray(data.studyResources)
        ? (data.studyResources as StudyResource[])
        : [],
      examDeadlines: Array.isArray(data.examDeadlines)
        ? (data.examDeadlines as ExamDeadline[])
        : [],
      customTags: Array.isArray(data.customTags) ? (data.customTags as CustomTag[]) : [],
      calendarNotes: Array.isArray(data.calendarNotes)
        ? (data.calendarNotes as CalendarNote[])
        : [],
      flashcardReviews: Array.isArray(data.flashcardReviews)
        ? (data.flashcardReviews as FlashcardReviewRecord[])
        : [],
      achievementUnlocks: Array.isArray(data.achievementUnlocks)
        ? (data.achievementUnlocks as AchievementUnlockRecord[])
        : [],
      personalRecords: Array.isArray(data.personalRecords)
        ? (data.personalRecords as PersonalProgressRecord[])
        : [],
      flourishState:
        data.flourishState && typeof data.flourishState === 'object'
          ? {
              ...createInitialFlourishState(),
              ...(data.flourishState as FlourishState),
              id: 'flourish_state',
            }
          : undefined,
      missionState:
        data.missionState && typeof data.missionState === 'object'
          ? {
              ...createInitialMissionState(),
              ...(data.missionState as MissionSettingsState),
              id: 'missions_state',
            }
          : undefined,
      customStudyTargets: Array.isArray(data.customStudyTargets)
        ? (data.customStudyTargets as CustomStudyTarget[])
        : undefined,
      endgameState:
        data.endgameState && typeof data.endgameState === 'object'
          ? {
              ...createInitialEndgameState(),
              ...(data.endgameState as Endgame50State),
              id: 'endgame_50_day_state',
            }
          : undefined,
      wifeyState:
        data.wifeyState && typeof data.wifeyState === 'object'
          ? {
              ...createInitialWifeyState(),
              ...(data.wifeyState as WifeyState),
              id: 'wifey_state',
            }
          : undefined,
      examConfigsState:
        data.examConfigsState && typeof data.examConfigsState === 'object'
          ? {
              ...createInitialExamConfigsState(),
              ...(data.examConfigsState as ExamConfigsState),
              id: 'exam_configs_state',
            }
          : undefined,
      studyTubeState:
        data.studyTubeState && typeof data.studyTubeState === 'object'
          ? {
              ...createInitialStudyTubeState(),
              ...(data.studyTubeState as StudyTubeState),
              id: 'study_tube_state',
            }
          : undefined,
      studyMusicState:
        data.studyMusicState && typeof data.studyMusicState === 'object'
          ? {
              ...createInitialStudyMusicState(),
              ...(data.studyMusicState as StudyMusicState),
              id: 'study_music_state',
            }
          : undefined,
      fixedExamState:
        data.fixedExamState && typeof data.fixedExamState === 'object'
          ? {
              ...createInitialFixedExamState(),
              ...(data.fixedExamState as FixedExamState),
              id: 'fixed_exam_state',
            }
          : undefined,
      syllabusDecoderState:
        data.syllabusDecoderState && typeof data.syllabusDecoderState === 'object'
          ? {
              ...createInitialSyllabusDecoderState(),
              ...(data.syllabusDecoderState as SyllabusDecoderState),
              id: 'syllabus_decoder_state',
            }
          : undefined,
      orcaEconomyState:
        data.orcaEconomyState && typeof data.orcaEconomyState === 'object'
          ? {
              ...createInitialOrcaEconomyState(),
              ...(data.orcaEconomyState as OrcaEconomyState),
              id: 'orca_economy_state',
            }
          : undefined,
      settings: { ...DEFAULT_SETTINGS, ...(data.settings as Partial<StudySettings>), id: 'user_settings' },
    },
  };

  return {
    valid: true,
    payload: normalized,
    counts: {
      chapters: normalized.data.chapters.length,
      topics: normalized.data.topics.length,
      notes: normalized.data.notes.length,
      sessions: normalized.data.sessions.length,
      revisions: normalized.data.revisions.length,
      flashcards: normalized.data.flashcards.length,
      questionBank: normalized.data.questionBank.length,
      mistakes: normalized.data.mistakes.length,
      journalEntries: normalized.data.journalEntries.length,
      calendarNotes: normalized.data.calendarNotes?.length || 0,
      flashcardReviews: normalized.data.flashcardReviews?.length || 0,
    },
  };
}

export async function restoreFromBackup(payload: StudyBackupPayload): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const allStores: (CollectionStoreName | 'appState' | 'settings' | 'runtimeTimers')[] = [
      ...ALL_COLLECTION_STORES,
      'appState',
      'settings',
      'runtimeTimers',
    ];
    const tx = db.transaction(allStores, 'readwrite');

    for (const name of ALL_COLLECTION_STORES) {
      const store = tx.objectStore(name);
      await store.clear();
      const list = (payload.data[name] || []) as Array<{ id: string }>;
      // Deduplicate by id during restore
      const seen = new Set<string>();
      for (const item of list) {
        if (item && item.id && !seen.has(item.id)) {
          seen.add(item.id);
          await store.put(item as never);
        }
      }
    }

    const appStateStore = tx.objectStore('appState');
    await appStateStore.put(
      payload.data.flourishState
        ? { ...createInitialFlourishState(), ...payload.data.flourishState, id: 'flourish_state' }
        : createInitialFlourishState()
    );
    await appStateStore.put(
      payload.data.missionState
        ? { ...createInitialMissionState(), ...payload.data.missionState, id: 'missions_state' }
        : createInitialMissionState()
    );
    if (Array.isArray(payload.data.customStudyTargets)) {
      await appStateStore.put({
        id: 'custom_study_targets',
        targets: payload.data.customStudyTargets,
        updatedAt: new Date().toISOString(),
      });
    }
    if (payload.data.endgameState) {
      await appStateStore.put({
        ...createInitialEndgameState(),
        ...payload.data.endgameState,
        id: 'endgame_50_day_state',
      });
    }
    if (payload.data.wifeyState) {
      await appStateStore.put({
        ...createInitialWifeyState(),
        ...payload.data.wifeyState,
        id: 'wifey_state',
      });
    }
    if (payload.data.examConfigsState) {
      await appStateStore.put({
        ...createInitialExamConfigsState(),
        ...payload.data.examConfigsState,
        id: 'exam_configs_state',
      });
    }
    if (payload.data.studyTubeState) {
      await appStateStore.put({
        ...createInitialStudyTubeState(),
        ...payload.data.studyTubeState,
        id: 'study_tube_state',
      });
    }
    if (payload.data.studyMusicState) {
      await appStateStore.put({
        ...createInitialStudyMusicState(),
        ...payload.data.studyMusicState,
        id: 'study_music_state',
      });
    }
    if (payload.data.fixedExamState) {
      await appStateStore.put({
        ...createInitialFixedExamState(),
        ...payload.data.fixedExamState,
        id: 'fixed_exam_state',
      });
    }
    if (payload.data.syllabusDecoderState) {
      await appStateStore.put({
        ...createInitialSyllabusDecoderState(),
        ...payload.data.syllabusDecoderState,
        id: 'syllabus_decoder_state',
      });
    }
    if (payload.data.orcaEconomyState) {
      await appStateStore.put({
        ...createInitialOrcaEconomyState(),
        ...payload.data.orcaEconomyState,
        id: 'orca_economy_state',
      });
    }

    const settingsStore = tx.objectStore('settings');
    await settingsStore.clear();
    await settingsStore.put({
      ...DEFAULT_SETTINGS,
      ...payload.data.settings,
      id: 'user_settings',
    });

    const runtimeStore = tx.objectStore('runtimeTimers');
    await runtimeStore.clear();

    await tx.done;

    // Ensure preloaded catalog stays complete even when restoring older backups
    const restoredChapters = await db.getAll('chapters');
    const restoredTopics = await db.getAll('topics');
    await ensurePreloadedCatalog(db, restoredChapters, restoredTopics);
  });
}

export function generateChaptersCsv(state: FullStudyState): string {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const headers = [
    'Subject',
    'Paper',
    'Chapter',
    'Status',
    'Completed Topics',
    'Total Topics',
    'Study Time',
    'Study Seconds',
    'Completed Date',
  ];

  const rows = state.chapters.map((ch) => {
    const subj = SUBJECT_MAP[ch.subjectId];
    const paper = subj?.papers.find((p) => p.key === ch.paperKey);
    const chTopics = state.topics.filter((t) => t.chapterId === ch.id && !t.archived);
    const completedTopics = chTopics.filter((t) => t.completed || t.status === 'completed').length;
    const topicSeconds = chTopics.reduce((sum, t) => sum + (t.accumulatedSeconds || 0), 0);
    const combinedSeconds = (ch.accumulatedSeconds || 0) + topicSeconds;
    return [
      subj?.englishName || ch.subjectId,
      paper?.label || ch.paperKey,
      ch.title,
      ch.status,
      completedTopics,
      chTopics.length,
      formatDurationCompact(combinedSeconds),
      combinedSeconds,
      ch.completedAt || '',
    ]
      .map(escape)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function generateTopicsCsv(state: FullStudyState): string {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const chapterMap = new Map(state.chapters.map((c) => [c.id, c]));
  const headers = [
    'Subject',
    'Paper',
    'Chapter',
    'Topic',
    'Status',
    'Study Time',
    'Study Seconds',
    'Last Studied',
    'Completed Date',
  ];

  const rows = state.topics
    .filter((t) => !t.archived)
    .map((t) => {
      const subj = SUBJECT_MAP[t.subjectId];
      const paper = subj?.papers.find((p) => p.key === t.paperKey);
      const chapter = chapterMap.get(t.chapterId);
      const statusLabel =
        t.status === 'completed'
          ? 'Completed'
          : t.status === 'in_progress'
            ? 'In Progress'
            : 'Not Started';
      return [
        subj?.englishName || t.subjectId,
        paper?.label || t.paperKey,
        chapter?.title || t.chapterId,
        t.title,
        statusLabel,
        formatDurationCompact(t.accumulatedSeconds || 0),
        t.accumulatedSeconds || 0,
        t.lastStudiedAt || '',
        t.completedAt || '',
      ]
        .map(escape)
        .join(',');
    });

  return [headers.join(','), ...rows].join('\n');
}

export async function loadCustomStudyTargets(): Promise<CustomStudyTarget[]> {
  const db = await getDb();
  const record = await db.get('appState', 'custom_study_targets');
  if (record && record.id === 'custom_study_targets' && Array.isArray(record.targets)) {
    return record.targets;
  }
  return [];
}

export async function saveCustomStudyTargets(targets: CustomStudyTarget[]): Promise<void> {
  return enqueueWrite(async () => {
    const db = await getDb();
    const record: CustomStudyTargetsRecord = {
      id: 'custom_study_targets',
      targets,
      updatedAt: new Date().toISOString(),
    };
    await db.put('appState', record);
  });
}
