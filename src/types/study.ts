export type SubjectId =
  | 'bangla'
  | 'english'
  | 'ict'
  | 'physics'
  | 'chemistry'
  | 'biology'
  | 'higher_math';

export type PaperKey = 'paper_1' | 'paper_2' | 'single';

export interface SubjectDefinition {
  id: SubjectId;
  order: number;
  banglaName: string;
  englishName: string;
  hasTwoPapers: boolean;
  papers: {
    key: PaperKey;
    label: string;
    banglaLabel: string;
  }[];
  code: string;
}

export type ChapterStatus = 'not_started' | 'in_progress' | 'completed';
export type PriorityLevel = 'low' | 'medium' | 'high' | 'critical';

export interface Chapter {
  id: string;
  subjectId: SubjectId;
  paperKey: PaperKey;
  title: string;
  displayNumber?: string;
  sectionGroup?: string;
  order: number;
  status: ChapterStatus;
  priority?: PriorityLevel;
  accumulatedSeconds: number;
  createdAt: string;
  updatedAt: string;
  firstStudiedAt?: string;
  completedAt?: string;
  source: 'preloaded' | 'manual';
}

export type TopicStatus = 'not_started' | 'in_progress' | 'completed';

export interface Topic {
  id: string;
  chapterId: string;
  subjectId: SubjectId;
  paperKey: PaperKey;
  title: string;
  description: string;
  status: TopicStatus;
  completed: boolean;
  order: number;
  accumulatedSeconds: number;
  firstStudiedAt?: string;
  lastStudiedAt?: string;
  pinned?: boolean;
  archived?: boolean;
  tags?: string[];
  source?: 'preloaded' | 'manual';
  createdAt: string;
  completedAt?: string;
  updatedAt: string;
}

export interface StudyProblem {
  id: string;
  chapterId: string;
  topicId?: string | null;
  subjectId: SubjectId;
  paperKey: PaperKey;
  title: string;
  struggleReason: string;
  solution: string;
  solved: boolean;
  pinned?: boolean;
  archived?: boolean;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface FormulaItem {
  id: string;
  chapterId: string;
  topicId?: string | null;
  subjectId: SubjectId;
  paperKey: PaperKey;
  title: string;
  content: string;
  explanation: string;
  needsRevision?: boolean;
  lastPracticedAt?: string;
  pinned?: boolean;
  archived?: boolean;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DifficultQuestion {
  id: string;
  chapterId: string;
  topicId?: string | null;
  subjectId: SubjectId;
  paperKey: PaperKey;
  title: string;
  description: string;
  solution: string;
  solved: boolean;
  markedForRevision?: boolean;
  difficultyCount?: number;
  pinned?: boolean;
  archived?: boolean;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ChapterNote {
  id: string;
  chapterId: string;
  topicId?: string | null;
  subjectId: SubjectId;
  paperKey: PaperKey;
  title: string;
  content: string;
  pinned: boolean;
  archived?: boolean;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export type StudyTechniquePurpose =
  | 'initial_learning'
  | 'focus_time'
  | 'understanding'
  | 'retrieval'
  | 'review';

export interface ChapterWorkflowStep {
  id: string;
  techniqueId: string;
  status: 'pending' | 'completed' | 'skipped';
  completedCount: number;
  totalSeconds: number;
  lastCompletedAt?: string;
  notes?: string;
}

export interface ChapterStudyWorkflow {
  id: string;
  chapterId: string;
  subjectId: SubjectId;
  paperKey: PaperKey;
  presetName?: string;
  steps: ChapterWorkflowStep[];
  currentStepIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudySession {
  id: string;
  chapterId: string | null;
  topicId?: string | null;
  subjectId: SubjectId | null;
  paperKey: PaperKey | null;
  source: 'topic_timer' | 'chapter_timer' | 'pomodoro';
  durationSeconds: number;
  dateKey: string;
  startedAt: string;
  endedAt: string;
  techniqueId?: string | null;
  techniqueName?: string | null;
  workflowId?: string | null;
  workflowStepId?: string | null;
  reflection?: {
    studied: string;
    understood: string;
    struggledWith: string;
    nextStep: string;
  };
}

export interface PomodoroRecord {
  id: string;
  mode: 'focus' | 'break';
  durationSeconds: number;
  completed: boolean;
  chapterId: string | null;
  topicId?: string | null;
  subjectId: SubjectId | null;
  paperKey: PaperKey | null;
  dateKey: string;
  startedAt: string;
  endedAt: string;
  sessionNotes?: string;
  techniqueId?: string | null;
  techniqueName?: string | null;
  workflowId?: string | null;
  workflowStepId?: string | null;
}

export type RevisionStatus = 'pending' | 'completed';
export type RecallRating = 'again' | 'difficult' | 'good' | 'easy';
export type RevisionPerformanceRating = 'easy' | 'partial' | 'difficult';

export interface RevisionRuleConfig {
  easyMultiplier: number;
  easyMinDays: number;
  partialMultiplier: number;
  partialMinDays: number;
  difficultDays: number;
}

export interface RevisionItem {
  id: string;
  chapterId: string;
  topicId?: string | null;
  subjectId: SubjectId;
  paperKey: PaperKey;
  revisionNumber: number;
  totalRevisions: number;
  intervalDays: number;
  scheduledDateKey: string;
  status: RevisionStatus;
  recallRating?: RecallRating;
  performanceRating?: RevisionPerformanceRating;
  sourceType?: 'chapter' | 'topic' | 'active_recall' | 'mistake';
  sourceCompletedDateKey?: string;
  reason?: string;
  completedAt?: string;
  completedDateKey?: string;
  postponedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface JournalEntry {
  id: string;
  dateKey: string;
  chapterId?: string | null;
  studiedToday: string;
  learned: string;
  problemsFaced: string;
  improvementsNeeded: string;
  planForTomorrow: string;
  createdAt: string;
  updatedAt: string;
}

// Feature 01 & 11: Smart Study Planner
export interface PlannerTask {
  id: string;
  title: string;
  subjectId: SubjectId | null;
  paperKey: PaperKey | null;
  chapterId: string | null;
  topicId?: string | null;
  scheduledDateKey: string;
  estimatedMinutes: number;
  priority: PriorityLevel;
  completed: boolean;
  source: 'manual' | 'suggested';
  notes: string;
  createdAt: string;
  updatedAt: string;
}

// Feature 03: Active Recall Mode
export type ActiveRecallMethod =
  | 'free_recall'
  | 'brain_dump'
  | 'question_based'
  | 'formula_recall'
  | 'concept_explanation'
  | 'self_testing'
  | 'step_by_step';

export type ActiveRecallPerformance = 'full' | 'partial' | 'none';

export interface ActiveRecallRecord {
  id: string;
  subjectId: SubjectId;
  paperKey: PaperKey;
  chapterId: string;
  topicId?: string | null;
  method?: ActiveRecallMethod;
  performance?: ActiveRecallPerformance;
  sourceNoteId?: string | null;
  promptQuestion: string;
  userAnswer: string;
  referenceText: string;
  rating: RecallRating;
  confidence: number; // 1-5
  dateKey: string;
  createdAt: string;
}

// Feature 04: Flashcard System
export interface Flashcard {
  id: string;
  subjectId: SubjectId;
  paperKey: PaperKey;
  chapterId: string;
  front: string;
  back: string;
  difficulty: 'easy' | 'medium' | 'hard';
  tags: string[];
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewDateKey: string;
  lastRating?: RecallRating;
  lastReviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

// Feature 05, 06, 07: Question Bank, Quizzes, Mock Exams
export type QuestionType = 'mcq' | 'multi_select' | 'short_answer' | 'written';
export type QuestionOrigin = 'board' | 'model_test' | 'practice' | 'important';

export interface BankQuestion {
  id: string;
  subjectId: SubjectId;
  paperKey: PaperKey;
  chapterId: string;
  questionType: QuestionType;
  origin: QuestionOrigin;
  difficulty: 'easy' | 'medium' | 'hard';
  prompt: string;
  options: string[]; // For MCQ / multi_select
  correctIndices: number[]; // Empty if no key
  correctTextAnswer: string; // For short_answer if known
  explanation: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface StudyQuiz {
  id: string;
  title: string;
  subjectId: SubjectId | null;
  paperKey: PaperKey | null;
  chapterId: string | null;
  questionIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface QuizAttemptAnswer {
  questionId: string;
  selectedIndices: number[];
  textAnswer: string;
  isCorrect: boolean | null; // null = requires self-assessment (no key)
  selfAssessedCorrect?: boolean | null;
}

export interface QuizAttempt {
  id: string;
  mode: 'quiz' | 'mock_exam';
  title: string;
  quizId: string | null;
  subjectId: SubjectId | null;
  paperKey?: PaperKey | null;
  chapterIds: string[];
  durationMinutes: number;
  elapsedSeconds: number;
  obtainedMarks?: number;
  totalMarks?: number;
  notes?: string;
  answers?: QuizAttemptAnswer[];
  autoScoredCount: number;
  autoCorrectCount: number;
  pendingSelfAssessmentCount: number;
  dateKey: string;
  startedAt: string;
  submittedAt: string;
}

// Feature 08: Mistake Intelligence System
export type MistakeCategory =
  | 'calculation'
  | 'conceptual'
  | 'formula'
  | 'sign_error'
  | 'misunderstood_question'
  | 'incorrect_method'
  | 'forgotten_information'
  | 'other'
  | 'memory'
  | 'carelessness'
  | 'time_management'
  | 'incomplete_answer';

export interface MistakeImageItem {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
  order: number;
  addedAt: string;
}

export interface MistakeReviewEvent {
  id: string;
  action:
    | 'created'
    | 'edited'
    | 'corrected'
    | 'reopened'
    | 'reviewed'
    | 'linked_revision'
    | 'linked_recall';
  note?: string;
  timestamp: string;
}

export type MistakeStatus = 'open' | 'needs_practice' | 'corrected';

export interface MistakeEntry {
  id: string;
  subjectId: SubjectId;
  paperKey: PaperKey;
  chapterId: string;
  topicId?: string | null;
  category: MistakeCategory;
  title: string;
  details: string;
  correction: string;
  sourceQuestionId?: string | null;
  images?: MistakeImageItem[];
  reviewHistory?: MistakeReviewEvent[];
  status?: MistakeStatus;
  resolved: boolean;
  dateKey: string;
  createdAt: string;
  updatedAt: string;
}

// Feature 30: Study Resource Library
export interface StudyResource {
  id: string;
  subjectId: SubjectId;
  paperKey: PaperKey;
  chapterId: string | null;
  title: string;
  resourceType: 'link' | 'book_reference' | 'video' | 'note';
  urlOrReference: string;
  description: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

// Feature 22: Multiple Exam Deadlines
export interface ExamDeadline {
  id: string;
  title: string;
  examDateIso: string; // YYYY-MM-DDTHH:mm
  subjectId?: SubjectId | null;
  notes: string;
  createdAt: string;
}

// Feature 29: Custom Tagging System
export interface CustomTag {
  id: string;
  name: string;
  category: 'topic' | 'concept' | 'question' | 'priority' | 'formula' | 'general';
  createdAt: string;
}

export interface ActiveChapterTimer {
  chapterId: string;
  status: 'running' | 'paused';
  accumulatedBeforeRunSeconds: number;
  runStartedAtMs: number | null;
  sessionStartedAtIso: string;
}

export interface ActiveTopicTimer {
  topicId: string;
  chapterId: string;
  status: 'running' | 'paused';
  accumulatedBeforeRunSeconds: number;
  runStartedAtMs: number | null;
  sessionStartedAtIso: string;
}

export interface ActivePomodoroState {
  mode: 'focus' | 'break';
  status: 'idle' | 'running' | 'paused';
  focusDurationMinutes: number;
  breakDurationMinutes: number;
  accumulatedBeforeRunSeconds: number;
  runStartedAtMs: number | null;
  sessionStartedAtIso: string | null;
  linkedChapterId: string | null;
  linkedTopicId?: string | null;
  linkedTechniqueId?: string | null;
  linkedWorkflowId?: string | null;
  linkedWorkflowStepId?: string | null;
  sessionNotes: string;
  activeFocusSessionId?: string | null;
  flushedFocusSeconds?: number;
  isLongBreak?: boolean;
  longBreakDurationMinutes?: number;
}

export type DashboardWidgetId =
  | 'overview_metrics'
  | 'goals_progress'
  | 'exam_countdown'
  | 'recommended_tasks'
  | 'subject_progress'
  | 'revisions_summary'
  | 'weakness_radar'
  | 'performance_graph'
  | 'recent_activity'
  | 'calendar_preview';

export interface DashboardWidgetConfig {
  id: DashboardWidgetId;
  label: string;
  visible: boolean;
}

export interface StudySettings {
  id: 'user_settings';
  theme: 'dark' | 'light';
  dailyStudyMinutesTarget: number;
  weeklyStudyMinutesTarget: number;
  monthlyStudyMinutesTarget: number;
  dailyTopicTarget: number;
  dailyPomodoroTarget: number;
  weeklyChapterTarget: number;
  weeklyRevisionTarget: number;
  availableDailyStudyHours: number;
  examDateIso: string | null;
  revisionIntervals: number[];
  revisionRules?: RevisionRuleConfig;
  completedTechniqueIds?: string[];
  pomodoroFocusMinutes: number;
  pomodoroBreakMinutes: number;
  preferredCalendarView: 'day' | 'week' | 'month';
  subjectPriorities: Record<SubjectId, PriorityLevel>;
  dashboardWidgets: DashboardWidgetConfig[];
  notificationsEnabled: boolean;
  notifiedRevisionKeys: string[];
  lastBackupAt: string | null;
  updatedAt: string;
}

// FLOURISH Living Tree System
export type FlourishStageId =
  | 'seedling'
  | 'young_growth'
  | 'flourishing_development'
  | 'mature_tree'
  | 'grand_flourish';

export type FlourishEnvironmentId =
  | 'forest_clearing'
  | 'botanical_dawn'
  | 'mountain_mist'
  | 'night_conservatory';

export type FlourishFoliageId =
  | 'emerald_canopy'
  | 'spring_blossom'
  | 'autumn_amber'
  | 'moonlit_jade';

export type FlourishSeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

export type FlourishEnvironmentMode = 'day' | 'night' | 'morning';

export interface FlourishRainEvent {
  id: string;
  chapterId: string;
  chapterTitle: string;
  triggeredAt: string;
}

export interface PersistedPlanetRecord {
  id: string;
  planetNumber: number;
  name: string;
  category: string;
  seed: number;
  discoveredAt: string;
}

export interface FlourishState {
  id: 'flourish_state';
  cumulativeValidSeconds: number;
  growthPoints: number;
  currentStage: FlourishStageId;
  highestStageReached: 1 | 2 | 3 | 4 | 5;
  selectedEnvironment: FlourishEnvironmentId;
  selectedEnvironmentMode?: FlourishEnvironmentMode;
  selectedFoliage: FlourishFoliageId;
  selectedSeason: FlourishSeasonId;
  saplingCount?: number;
  celebratedChapterIds?: string[];
  discoveredCosmicIds?: string[];
  discoveredPlanets?: PersistedPlanetRecord[];
  totalPlanetsUnlocked?: number;
  awardedSessionSeconds: Record<string, number>;
  stageUnlockDates: Partial<Record<FlourishStageId, string>>;
  achievedForestMilestones?: Record<string, string>;
  updatedAt: string;
}

// Calendar Personal Academic Notes
export type CalendarNoteCategory =
  | 'exam_date'
  | 'assignment'
  | 'goal'
  | 'reminder'
  | 'planned_revision'
  | 'note';

export interface CalendarNote {
  id: string;
  dateKey: string; // YYYY-MM-DD (Asia/Dhaka)
  category: CalendarNoteCategory;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

// Flashcard Review History (SM-2 & Weekly Knowledge Review)
export type FlashcardReviewOutcome = 'remembered' | 'needs_practice';
export type FlashcardReviewMode = 'sm2' | 'weekly';

export interface FlashcardReviewRecord {
  id: string;
  flashcardId: string;
  subjectId: SubjectId;
  chapterId: string;
  mode: FlashcardReviewMode;
  outcome: FlashcardReviewOutcome;
  rating?: RecallRating;
  dateKey: string;
  weekKey: string; // YYYY-MM-DD (Monday of Dhaka week)
  reviewedAt: string;
}

// Reward Engine & Achievements
export type AchievementCategory =
  | 'study_milestones'
  | 'consistency'
  | 'revision'
  | 'flashcard'
  | 'academic_progress'
  | 'flourish_growth'
  | 'personal_improvement';

export interface AchievementUnlockRecord {
  id: string; // matches achievement id
  title: string;
  category: AchievementCategory;
  unlockedAt: string;
  unlockedDateKey: string;
}

export interface PersonalProgressRecord {
  id: string;
  type:
    | 'milestone_unlocked'
    | 'flourish_stage'
    | 'personal_best_day'
    | 'personal_best_week'
    | 'weekly_improvement'
    | 'flashcard_weekly_review';
  title: string;
  detail: string;
  metricValue?: number;
  dateKey: string;
  createdAt: string;
}

export interface CelebrationEvent {
  id: string;
  kind: 'achievement' | 'flourish_stage';
  title: string;
  subtitle: string;
  description: string;
  badgeLabel: string;
  stageNumber?: number;
}

export interface MissionSettingsState {
  id: 'missions_state';
  enabled: boolean;
  dailyFocusMinutesTarget: number;
  dailyTopicsTarget: number;
  dailyRevisionsTarget: number;
  weeklyStudyHoursTarget: number;
  weeklyFlashcardTarget: number;
  weeklyRevisionsTarget: number;
  updatedAt: string;
}

export interface StudyBackupPayload {
  version: number;
  appName: 'ORCA' | 'LUMORA' | 'শিকড়' | 'TUHIN';
  exportedAt: string;
  data: {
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
    chapterWorkflows?: ChapterStudyWorkflow[];
    calendarNotes?: CalendarNote[];
    flashcardReviews?: FlashcardReviewRecord[];
    achievementUnlocks?: AchievementUnlockRecord[];
    personalRecords?: PersonalProgressRecord[];
    flourishState?: FlourishState;
    missionState?: MissionSettingsState;
    customStudyTargets?: CustomStudyTarget[];
    endgameState?: Endgame50State;
    wifeyState?: WifeyState;
    examConfigsState?: ExamConfigsState;
    studyTubeState?: StudyTubeState;
    studyMusicState?: StudyMusicState;
    fixedExamState?: FixedExamState;
    syllabusDecoderState?: SyllabusDecoderState;
    orcaEconomyState?: OrcaEconomyState;
    settings: StudySettings;
  };
}

// ============================================================
// ORCA 50 Day Endgame (Independent Data Architecture)
// ============================================================
export type EndgameSubjectKey =
  | 'higher_math'
  | 'biology'
  | 'bangla'
  | 'physics'
  | 'english'
  | 'chemistry'
  | 'ict'
  | 'revision';

export interface EndgameTaskCheckboxState {
  mcq: boolean;
  cq: boolean;
  engineering: boolean;
  mainBook: boolean;
  updatedAt?: string;
}

export interface Endgame50State {
  id: 'endgame_50_day_state';
  taskProgress: Record<string, EndgameTaskCheckboxState>;
  manuallyUnlockedDays: number[];
  dayCompletedAt: Record<string, string>;
  updatedAt: string;
}

// ============================================================
// ORCA WIFEY: 17 Study Routines & Daily Target Control
// ============================================================
export interface WifeyDailyRecord {
  dateKey: string; // local calendar YYYY-MM-DD
  routineId: string;
  targetSeconds: number;
  completedAt?: string | null;
}

export interface WifeyState {
  id: 'wifey_state';
  activeRoutineId: string | null;
  activeDateKey: string | null;
  dailyHistory: Record<string, WifeyDailyRecord>;
  updatedAt: string;
}

// ============================================================
// ORCA Exam Configurations (NO scoring, NO answer checking, NO upload)
// ============================================================
export type ExamConfigType = 'mcq' | 'written';

export interface ExamConfigItem {
  id: string;
  name: string;
  subjectId: SubjectId;
  examType: ExamConfigType;
  totalMarks: number;
  durationMinutes: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExamConfigsState {
  id: 'exam_configs_state';
  items: ExamConfigItem[];
  updatedAt: string;
}

// ============================================================
// ORCA Resources -> Study Tube (User-provided YouTube links)
// ============================================================
export interface StudyTubeVideo {
  id: string;
  youtubeId: string;
  originalUrl: string;
  title: string;
  subjectId?: SubjectId | null;
  addedAt: string;
}

export interface StudyTubeState {
  id: 'study_tube_state';
  videos: StudyTubeVideo[];
  activeVideoId: string | null;
  updatedAt: string;
}

// ============================================================
// ORCA Study Music (Independent Main Section, 7 Categories)
// ============================================================
export type StudyMusicCategoryId =
  | 'deep_focus'
  | 'memorization'
  | 'exam_mode'
  | 'general_study'
  | 'morning_focus'
  | 'night_focus'
  | 'midnight_focus';

export interface StudyMusicState {
  id: 'study_music_state';
  selectedCategory: StudyMusicCategoryId;
  selectedTrackId: string | null;
  volume: number; // 0..100
  muted: boolean;
  updatedAt: string;
}

// ============================================================
// ORCA Fixed Exam System (vorti-porikkha-manbonton.pdf)
// Independent data store; result-entry only (no answer upload/auto-grading)
// ============================================================
export type FixedExamGroup =
  | 'medical_engineering'
  | 'general_science'
  | 'private_other'
  | 'hsc_board';

export interface FixedExamComponentMark {
  id: string;
  label: string;
  maxMarks: number;
  obtainedMarks: number;
}

export interface ActiveFixedExamSession {
  sessionId: string;
  examId: string;
  examName: string;
  variantId: string;
  variantLabel: string;
  group: FixedExamGroup;
  formatLabel: string;
  durationMinutes: number;
  totalMaxMarks: number;
  components: Array<{
    id: string;
    label: string;
    maxMarks: number;
  }>;
  startedAtMs: number;
  endsAtMs: number;
  status: 'running' | 'awaiting_result';
  endedEarly: boolean;
  endedAtMs: number | null;
}

export interface FixedExamAttemptRecord {
  id: string;
  examId: string;
  examName: string;
  variantId: string;
  variantLabel: string;
  group: FixedExamGroup;
  formatLabel: string;
  durationMinutes: number;
  elapsedSeconds: number;
  endedEarly: boolean;
  completionStatus: 'completed' | 'time_up' | 'ended_early';
  maxMarks: number;
  obtainedMarks: number;
  percentage: number;
  components: FixedExamComponentMark[];
  startedAt: string;
  completedAt: string;
}

export interface FixedExamState {
  id: 'fixed_exam_state';
  activeSession: ActiveFixedExamSession | null;
  attempts: FixedExamAttemptRecord[];
  updatedAt: string;
}

// ============================================================
// ORCA Syllabus Decoder (HSC_Chapter_Serial.pdf — C1 to B50)
// Independent data store keyed by stable serial codes
// ============================================================
export interface SyllabusDecoderState {
  id: 'syllabus_decoder_state';
  completedSerials: Record<string, boolean>;
  completedAt: Record<string, string>;
  updatedAt: string;
}

// ============================================================
// ORCA Coins, Rewards Store, Exclusive Badges & Coin History
// Stored independently inside appState with per-user account isolation
// ============================================================
export type OrcaCoinTransactionType = 'earned' | 'spent';

export type OrcaCoinTransactionSource =
  | 'wifey_routine'
  | 'achievement_unlock'
  | 'store_purchase'
  | 'badge_redemption'
  | 'mystery_box'
  | 'admin_adjustment';

export interface OrcaCoinTransaction {
  id: string;
  userId: string;
  type: OrcaCoinTransactionType;
  source: OrcaCoinTransactionSource;
  /** Deterministic unique reward/idempotency key (e.g. wifey:user:routine:date or achievement:user:id) */
  rewardKey?: string;
  label: string;
  detail?: string;
  amount: number; // always positive integer
  balanceAfter: number;
  createdAt: string; // ISO timestamp
}

export type OrcaRewardCategory =
  | 'theme'
  | 'wallpaper'
  | 'profile'
  | 'widget'
  | 'environment'
  | 'mystery_box'
  | 'admin_voucher';

export interface OrcaOwnedItem {
  itemId: string;
  purchasedAt: string;
  expiresAt: string | null; // null = permanent
  source: 'store' | 'mystery_box' | 'admin';
  purchaseCount: number;
}

export interface OrcaBadgeOwnership {
  badgeId: string;
  acquisitionType: 'redeemed' | 'verified';
  acquiredAt: string;
  verifiedBy?: string;
  verificationNote?: string;
}

export interface OrcaBadgeVerificationRecord {
  id: string;
  userId: string;
  badgeId: string;
  status: 'approved' | 'rejected' | 'pending_review';
  reviewedBy: string;
  note: string;
  recordedAt: string;
}

export interface OrcaEquippedCosmetics {
  themeId: string | null;
  wallpaperId: string | null;
  profileFrameId: string | null;
  titleId: string | null;
  widgetStyleId: string | null;
  environmentId: string | null;
  activeBadgeId: string | null;
}

export interface OrcaMysteryBoxDraw {
  id: string;
  boxItemId: string;
  wonRewardId: string;
  wonRewardName: string;
  wonRarity: 'common' | 'rare' | 'epic' | 'legendary';
  duplicateBonusCoins: number;
  openedAt: string;
}

export interface OrcaCoinAccountState {
  userId: string;
  balance: number;
  totalEarned: number;
  totalSpent: number;
  transactions: OrcaCoinTransaction[];
  /** Unique keys: wifey:${userId}:${routineId}:${localDateKey} */
  claimedRoutineRewardKeys: Record<string, string>;
  /** Unique keys: achievement:${userId}:${achievementId} */
  claimedAchievementRewardKeys: Record<string, string>;
  ownedItems: Record<string, OrcaOwnedItem>;
  ownedBadges: Record<string, OrcaBadgeOwnership>;
  verificationHistory: OrcaBadgeVerificationRecord[];
  mysteryBoxHistory: OrcaMysteryBoxDraw[];
  equipped: OrcaEquippedCosmetics;
  updatedAt: string;
}

export interface OrcaEconomyState {
  id: 'orca_economy_state';
  activeUserId: string;
  accounts: Record<string, OrcaCoinAccountState>;
  updatedAt: string;
}

// Custom Study Target Generator (Smart Planner)
export interface CustomTargetScheduledTopic {
  topicId: string;
  chapterId: string;
  subjectId: SubjectId;
  paperKey: string;
  weight: number;
  allocatedMinutes: number;
  assignedDateKey: string;
  dayNumber: number;
  completedAtSnapshot?: string | null;
}

export interface CustomTargetDayPlan {
  dayNumber: number;
  dateKey: string; // YYYY-MM-DD in Asia/Dhaka
  targetMinutes: number;
  topics: CustomTargetScheduledTopic[];
}

export interface CustomStudyTarget {
  id: string;
  name: string;
  durationDays: number;
  totalTargetMinutes: number;
  startDateKey: string; // YYYY-MM-DD in Asia/Dhaka
  endDateKey: string; // YYYY-MM-DD in Asia/Dhaka
  selectedSubjectIds: SubjectId[];
  selectedChapterIds: string[];
  selectedTopicIds: string[];
  completedTopicIdsPreserved: string[];
  days: CustomTargetDayPlan[];
  createdAt: string;
  updatedAt: string;
}

export interface CustomStudyTargetsRecord {
  id: 'custom_study_targets';
  targets: CustomStudyTarget[];
  updatedAt: string;
}

export type AppView =
  | 'dashboard'
  | 'subjects'
  | 'subject_detail'
  | 'chapter_workspace'
  | 'topic_workspace'
  | 'planner'
  | 'endgame'
  | 'wifey'
  | 'pomodoro'
  | 'revisions'
  | 'recall'
  | 'exam'
  | 'analytics'
  | 'resources'
  | 'study_music'
  | 'achievements'
  | 'data_management'
  | 'settings';

export type ChapterSectionTab =
  | 'topics'
  | 'problems'
  | 'formulas'
  | 'questions'
  | 'notes'
  | 'revisions'
  | 'history'
  | 'analysis';

export type TopicSectionTab =
  | 'notes'
  | 'formulas'
  | 'problems'
  | 'questions'
  | 'revisions'
  | 'history';
