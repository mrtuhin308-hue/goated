import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Edit3,
  History,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { HSC_SUBJECTS, SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import {
  MistakeCategory,
  MistakeEntry,
  MistakeImageItem,
  MistakeStatus,
  PaperKey,
  SubjectId,
} from '../../types/study';
import {
  analyzeWeaknessesAndRetention,
  getMistakeCategoryLabel,
  RepeatedMistakeTopicItem,
} from '../../utils/intelligence';
import { formatDateKeyReadable, formatIsoDateTime, generateId } from '../../utils/time';

interface MistakeCenterViewProps {
  onOpenChapter: (chapterId: string) => void;
  onOpenTopic?: (topicId: string) => void;
  onPracticeRecall?: (selection: {
    subjectId: SubjectId;
    chapterId: string;
    topicId?: string | null;
  }) => void;
}

const PRIMARY_MISTAKE_CATEGORIES: { id: MistakeCategory; label: string }[] = [
  { id: 'conceptual', label: 'Conceptual Error' },
  { id: 'calculation', label: 'Calculation Error' },
  { id: 'formula', label: 'Formula Error' },
  { id: 'sign_error', label: 'Sign Error' },
  { id: 'misunderstood_question', label: 'Misunderstood Question' },
  { id: 'incorrect_method', label: 'Incorrect Method' },
  { id: 'forgotten_information', label: 'Forgotten Information' },
  { id: 'other', label: 'Other' },
];

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

function getEffectiveMistakeStatus(m: MistakeEntry): MistakeStatus {
  if (m.status) return m.status;
  return m.resolved ? 'corrected' : 'open';
}

function readImageFileAsMistakeItem(file: File, order: number): Promise<MistakeImageItem> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error('Could not read image file.'));
        return;
      }

      const finish = (finalUrl: string, mimeType: string, sizeBytes: number) => {
        resolve({
          id: generateId(),
          name: file.name,
          mimeType,
          dataUrl: finalUrl,
          sizeBytes,
          order,
          addedAt: new Date().toISOString(),
        });
      };

      // Compress images larger than 800 KB via offscreen canvas so IndexedDB stays fast
      if (file.size > 800 * 1024 && typeof Image !== 'undefined') {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1600;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const scale = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            finish(rawDataUrl, file.type || 'image/png', file.size);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const targetMime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
          const compressed = canvas.toDataURL(targetMime, 0.84);
          const approxBytes = Math.round((compressed.length * 3) / 4);
          finish(
            approxBytes < file.size ? compressed : rawDataUrl,
            approxBytes < file.size ? targetMime : file.type || 'image/png',
            Math.min(file.size, approxBytes)
          );
        };
        img.onerror = () => finish(rawDataUrl, file.type || 'image/png', file.size);
        img.src = rawDataUrl;
        return;
      }

      finish(rawDataUrl, file.type || 'image/png', file.size);
    };
    reader.onerror = () => reject(new Error('Failed to load image file.'));
    reader.readAsDataURL(file);
  });
}

function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const MistakeCenterView: React.FC<MistakeCenterViewProps> = ({
  onOpenChapter,
  onOpenTopic,
  onPracticeRecall,
}) => {
  const {
    chapters,
    topics,
    revisions,
    mistakes,
    recallSessions,
    quizAttempts,
    sessions,
    todayKey,
    addMistake,
    updateMistake,
    deleteMistake,
    scheduleCustomRevision,
    requestConfirm,
    addToast,
  } = useStudy();

  const [tab, setTab] = useState<'mistakes' | 'weaknesses'>('mistakes');

  // Search & Multi-Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSubject, setFilterSubject] = useState<SubjectId | 'all'>('all');
  const [filterChapter, setFilterChapter] = useState<string>('all');
  const [filterTopic, setFilterTopic] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<MistakeCategory | 'all'>('all');
  const [filterStatus, setFilterStatus] = useState<
    'unresolved' | 'open' | 'needs_practice' | 'resolved' | 'all'
  >('unresolved');
  const [filterFromDate, setFilterFromDate] = useState('');
  const [filterToDate, setFilterToDate] = useState('');

  // Create / Edit Form State
  const [showForm, setShowForm] = useState(false);
  const [editingMistakeId, setEditingMistakeId] = useState<string | null>(null);
  const [subjectId, setSubjectId] = useState<SubjectId>('physics');
  const [paperKey, setPaperKey] = useState<PaperKey>('paper_1');
  const [chapterId, setChapterId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [category, setCategory] = useState<MistakeCategory>('conceptual');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [correction, setCorrection] = useState('');
  const [formImages, setFormImages] = useState<MistakeImageItem[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceIndexRef = useRef<number | null>(null);

  // Per-card Review History & Inline Review Note
  const [openHistoryIds, setOpenHistoryIds] = useState<Record<string, boolean>>({});
  const [reviewNoteDrafts, setReviewNoteDrafts] = useState<Record<string, string>>({});

  // Image Lightbox State
  const [lightboxState, setLightboxState] = useState<{
    images: MistakeImageItem[];
    index: number;
    mistakeId?: string;
    title?: string;
  } | null>(null);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);

  useEffect(() => {
    if (!lightboxState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxState(null);
        setLightboxZoomed(false);
      } else if (e.key === 'ArrowLeft') {
        setLightboxState((prev) =>
          prev
            ? {
                ...prev,
                index: (prev.index - 1 + prev.images.length) % prev.images.length,
              }
            : null
        );
      } else if (e.key === 'ArrowRight') {
        setLightboxState((prev) =>
          prev
            ? {
                ...prev,
                index: (prev.index + 1) % prev.images.length,
              }
            : null
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxState]);

  const subjectDef = SUBJECT_MAP[subjectId];
  const effectivePaperKey: PaperKey = useMemo(() => {
    if (!subjectDef.hasTwoPapers) return 'single';
    if (subjectDef.papers.some((p) => p.key === paperKey)) return paperKey;
    return subjectDef.papers[0]?.key || 'paper_1';
  }, [paperKey, subjectDef]);

  const subjectChapters = useMemo(
    () =>
      chapters.filter(
        (c) =>
          c.subjectId === subjectId &&
          (!subjectDef.hasTwoPapers || c.paperKey === effectivePaperKey)
      ),
    [chapters, effectivePaperKey, subjectDef.hasTwoPapers, subjectId]
  );

  const effectiveChapterId = useMemo(() => {
    if (chapterId && subjectChapters.some((c) => c.id === chapterId)) {
      return chapterId;
    }
    return subjectChapters[0]?.id || '';
  }, [chapterId, subjectChapters]);

  const chapterTopics = useMemo(
    () =>
      topics
        .filter((t) => t.chapterId === effectiveChapterId && !t.archived)
        .sort((a, b) => a.order - b.order),
    [effectiveChapterId, topics]
  );

  const effectiveTopicId = useMemo(() => {
    if (topicId && chapterTopics.some((t) => t.id === topicId)) {
      return topicId;
    }
    return '';
  }, [chapterTopics, topicId]);

  const chapterMap = useMemo(
    () => new Map(chapters.map((c) => [c.id, c])),
    [chapters]
  );
  const topicMap = useMemo(
    () => new Map(topics.map((t) => [t.id, t])),
    [topics]
  );

  const weaknessAnalysis = useMemo(
    () =>
      analyzeWeaknessesAndRetention({
        chapters,
        topics,
        revisions,
        mistakes,
        recallSessions,
        quizAttempts,
        sessions,
        todayKey,
      }),
    [chapters, mistakes, quizAttempts, recallSessions, revisions, sessions, todayKey, topics]
  );

  // Repeated Mistake Topic Detection (>= 2 mistakes per topic or general chapter)
  const repeatedTopics = useMemo<RepeatedMistakeTopicItem[]>(() => {
    const groups = new Map<string, RepeatedMistakeTopicItem>();
    for (const m of mistakes) {
      const key = m.topicId ? `tp:${m.topicId}` : `ch:${m.chapterId}`;
      const ch = chapterMap.get(m.chapterId);
      const tp = m.topicId ? topicMap.get(m.topicId) : undefined;
      const existing = groups.get(key) || {
        topicId: m.topicId ?? null,
        topicTitle: tp?.title || `${ch?.title || 'Chapter'} (General)`,
        chapterId: m.chapterId,
        chapterTitle: ch?.title || 'Chapter',
        subjectId: m.subjectId,
        subjectName: SUBJECT_MAP[m.subjectId]?.englishName || m.subjectId,
        totalMistakes: 0,
        unresolvedMistakes: 0,
      };
      existing.totalMistakes += 1;
      if (!m.resolved) existing.unresolvedMistakes += 1;
      groups.set(key, existing);
    }
    return Array.from(groups.values())
      .filter((x) => x.totalMistakes >= 2)
      .sort(
        (a, b) =>
          b.unresolvedMistakes - a.unresolvedMistakes || b.totalMistakes - a.totalMistakes
      );
  }, [chapterMap, mistakes, topicMap]);

  const allCategoryFilterOptions = useMemo(() => {
    const known = new Set(PRIMARY_MISTAKE_CATEGORIES.map((c) => c.id));
    const list = [...PRIMARY_MISTAKE_CATEGORIES];
    for (const m of mistakes) {
      if (!known.has(m.category)) {
        known.add(m.category);
        list.push({ id: m.category, label: getMistakeCategoryLabel(m.category) });
      }
    }
    return list;
  }, [mistakes]);

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<MistakeCategory, number>();
    for (const m of mistakes) {
      counts.set(m.category, (counts.get(m.category) || 0) + 1);
    }
    return allCategoryFilterOptions
      .map((c) => ({
        ...c,
        count: counts.get(c.id) || 0,
      }))
      .sort((a, b) => b.count - a.count);
  }, [allCategoryFilterOptions, mistakes]);

  const filterChapterOptions = useMemo(() => {
    if (filterSubject === 'all') return chapters;
    return chapters.filter((c) => c.subjectId === filterSubject);
  }, [chapters, filterSubject]);

  const filterTopicOptions = useMemo(() => {
    if (filterChapter === 'all') return [];
    return topics
      .filter((t) => t.chapterId === filterChapter && !t.archived)
      .sort((a, b) => a.order - b.order);
  }, [filterChapter, topics]);

  const filteredMistakes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mistakes.filter((m) => {
      if (filterSubject !== 'all' && m.subjectId !== filterSubject) return false;
      if (filterChapter !== 'all' && m.chapterId !== filterChapter) return false;
      if (filterTopic !== 'all' && (m.topicId || '') !== filterTopic) return false;
      if (filterCategory !== 'all' && m.category !== filterCategory) return false;
      const st = getEffectiveMistakeStatus(m);
      if (filterStatus === 'unresolved' && st === 'corrected') return false;
      if (filterStatus === 'open' && st !== 'open') return false;
      if (filterStatus === 'needs_practice' && st !== 'needs_practice') return false;
      if (filterStatus === 'resolved' && st !== 'corrected') return false;
      if (filterFromDate && m.dateKey < filterFromDate) return false;
      if (filterToDate && m.dateKey > filterToDate) return false;
      if (q) {
        const chTitle = chapterMap.get(m.chapterId)?.title.toLowerCase() || '';
        const tpTitle = m.topicId ? topicMap.get(m.topicId)?.title.toLowerCase() || '' : '';
        const subjName = SUBJECT_MAP[m.subjectId]?.englishName.toLowerCase() || '';
        const hay = `${m.title} ${m.details} ${m.correction} ${chTitle} ${tpTitle} ${subjName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    chapterMap,
    filterCategory,
    filterChapter,
    filterFromDate,
    filterStatus,
    filterSubject,
    filterToDate,
    filterTopic,
    mistakes,
    searchQuery,
    topicMap,
  ]);

  const resetForm = () => {
    setEditingMistakeId(null);
    setTopicId('');
    setTitle('');
    setDetails('');
    setCorrection('');
    setFormImages([]);
    setShowForm(false);
  };

  const openEditForm = (m: MistakeEntry) => {
    setEditingMistakeId(m.id);
    setSubjectId(m.subjectId);
    setPaperKey(m.paperKey);
    setChapterId(m.chapterId);
    setTopicId(m.topicId || '');
    setCategory(m.category);
    setTitle(m.title);
    setDetails(m.details);
    setCorrection(m.correction);
    setFormImages(m.images ? [...m.images].sort((a, b) => a.order - b.order) : []);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImageFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingImages(true);
    try {
      const added: MistakeImageItem[] = [];
      let skipped = 0;
      for (const file of Array.from(files)) {
        const lower = file.name.toLowerCase();
        const validExt =
          lower.endsWith('.jpg') ||
          lower.endsWith('.jpeg') ||
          lower.endsWith('.png') ||
          lower.endsWith('.webp');
        if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type) && !validExt) {
          skipped += 1;
          continue;
        }
        if (file.size > MAX_IMAGE_SIZE_BYTES) {
          addToast({
            title: `${file.name} exceeds 5 MB limit`,
            tone: 'warning',
          });
          continue;
        }
        const item = await readImageFileAsMistakeItem(file, formImages.length + added.length);
        added.push(item);
      }
      if (skipped > 0) {
        addToast({
          title: 'Only JPG, JPEG, PNG, or WEBP images are supported',
          tone: 'warning',
        });
      }
      if (added.length > 0) {
        setFormImages((prev) =>
          [...prev, ...added].map((img, idx) => ({ ...img, order: idx }))
        );
      }
    } finally {
      setUploadingImages(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleReplaceFormImage = async (files: FileList | null) => {
    const idx = replaceIndexRef.current;
    replaceIndexRef.current = null;
    if (idx === null || !files || files.length === 0) return;
    const file = files[0];
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      addToast({ title: `${file.name} exceeds 5 MB limit`, tone: 'warning' });
      return;
    }
    const item = await readImageFileAsMistakeItem(file, idx);
    setFormImages((prev) =>
      prev.map((img, i) => (i === idx ? { ...item, order: idx } : img))
    );
    if (replaceInputRef.current) replaceInputRef.current.value = '';
  };

  const moveFormImage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= formImages.length) return;
    setFormImages((prev) => {
      const next = [...prev];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return next.map((img, i) => ({ ...img, order: i }));
    });
  };

  const removeFormImage = (id: string) => {
    setFormImages((prev) =>
      prev.filter((img) => img.id !== id).map((img, i) => ({ ...img, order: i }))
    );
  };

  const handleSaveMistake = async (e: React.FormEvent) => {
    e.preventDefault();
    const ch = chapters.find((c) => c.id === effectiveChapterId);
    if (!ch || !title.trim()) return;

    const normalizedImages = formImages.map((img, idx) => ({ ...img, order: idx }));

    if (editingMistakeId) {
      await updateMistake(
        editingMistakeId,
        {
          subjectId: ch.subjectId,
          paperKey: ch.paperKey,
          chapterId: ch.id,
          topicId: effectiveTopicId || null,
          category,
          title: title.trim(),
          details: details.trim(),
          correction: correction.trim(),
          images: normalizedImages,
        },
        { action: 'edited', reviewNote: 'Updated mistake details or attachments' }
      );
      addToast({ title: 'Mistake updated', tone: 'success' });
    } else {
      await addMistake({
        subjectId: ch.subjectId,
        paperKey: ch.paperKey,
        chapterId: ch.id,
        topicId: effectiveTopicId || null,
        category,
        title: title.trim(),
        details: details.trim(),
        correction: correction.trim(),
        images: normalizedImages,
        resolved: false,
      });
      addToast({ title: 'Mistake logged for review', tone: 'success' });
    }

    resetForm();
  };

  const handleDeleteLightboxImage = async () => {
    if (!lightboxState) return;
    const currentImg = lightboxState.images[lightboxState.index];
    if (!currentImg) return;

    const removeFromEntry = async () => {
      if (lightboxState.mistakeId) {
        const entry = mistakes.find((m) => m.id === lightboxState.mistakeId);
        if (entry) {
          const nextImgs = (entry.images || [])
            .filter((img) => img.id !== currentImg.id)
            .map((img, i) => ({ ...img, order: i }));
          await updateMistake(
            entry.id,
            { images: nextImgs },
            { action: 'edited', reviewNote: `Removed image "${currentImg.name}"` }
          );
          if (nextImgs.length === 0) {
            setLightboxState(null);
          } else {
            setLightboxState((prev) =>
              prev
                ? {
                    ...prev,
                    images: nextImgs,
                    index: Math.min(prev.index, nextImgs.length - 1),
                  }
                : null
            );
          }
        }
      } else {
        // Removing from formImages preview
        const nextImgs = formImages
          .filter((img) => img.id !== currentImg.id)
          .map((img, i) => ({ ...img, order: i }));
        setFormImages(nextImgs);
        if (nextImgs.length === 0) {
          setLightboxState(null);
        } else {
          setLightboxState((prev) =>
            prev
              ? {
                  ...prev,
                  images: nextImgs,
                  index: Math.min(prev.index, nextImgs.length - 1),
                }
              : null
          );
        }
      }
    };

    requestConfirm({
      title: 'Delete Attached Image?',
      message: `Remove "${currentImg.name}" from this mistake entry?`,
      confirmLabel: 'Delete Image',
      destructive: true,
      onConfirm: removeFromEntry,
    });
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    filterSubject !== 'all' ||
    filterChapter !== 'all' ||
    filterTopic !== 'all' ||
    filterCategory !== 'all' ||
    filterStatus !== 'unresolved' ||
    Boolean(filterFromDate) ||
    Boolean(filterToDate);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
            Mistake Intelligence & Weakness Radar
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#94A3B8] mt-1">
            Log errors with problem photos and fixes, track root causes, inspect repeated weak topics, and trigger targeted revision or Active Recall drills.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#101B2A] border border-slate-200 dark:border-[#1E3148]">
            <button
              type="button"
              onClick={() => setTab('mistakes')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                tab === 'mistakes'
                  ? 'bg-white dark:bg-[#142337] text-slate-900 dark:text-[#F1F5F9] shadow-sm'
                  : 'text-slate-500 dark:text-[#94A3B8]'
              }`}
            >
              Mistake Log ({mistakes.filter((m) => !m.resolved).length} open)
            </button>
            <button
              type="button"
              onClick={() => setTab('weaknesses')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                tab === 'weaknesses'
                  ? 'bg-white dark:bg-[#142337] text-[#22C55E] shadow-sm'
                  : 'text-slate-500 dark:text-[#94A3B8]'
              }`}
            >
              Weakness Report ({weaknessAnalysis.chapterWeaknesses.length + repeatedTopics.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (showForm) {
                resetForm();
              } else {
                setEditingMistakeId(null);
                setShowForm(true);
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14] whitespace-nowrap"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {showForm ? 'Close Form' : 'Log Mistake'}
          </button>
        </div>
      </div>

      {/* Add / Edit Mistake Form */}
      {showForm && (
        <form
          onSubmit={handleSaveMistake}
          className="rounded-xl border border-[#22C55E]/50 bg-white dark:bg-[#142337] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              {editingMistakeId ? 'Edit Logged Mistake' : 'Log Academic Mistake'}
            </h2>
            {editingMistakeId && (
              <span className="text-xs font-medium text-[#22C55E]">Editing existing entry</span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Subject
              </label>
              <select
                value={subjectId}
                onChange={(e) => {
                  const nextSubj = e.target.value as SubjectId;
                  setSubjectId(nextSubj);
                  setPaperKey(SUBJECT_MAP[nextSubj].papers[0]?.key || 'single');
                  setChapterId('');
                  setTopicId('');
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
              >
                {HSC_SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.englishName}
                  </option>
                ))}
              </select>
            </div>

            {subjectDef.hasTwoPapers && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                  Paper
                </label>
                <select
                  value={effectivePaperKey}
                  onChange={(e) => {
                    setPaperKey(e.target.value as PaperKey);
                    setChapterId('');
                    setTopicId('');
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
                >
                  {subjectDef.papers.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Chapter
              </label>
              <select
                value={effectiveChapterId}
                onChange={(e) => {
                  setChapterId(e.target.value);
                  setTopicId('');
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
              >
                {subjectChapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Topic (Optional)
              </label>
              <select
                value={effectiveTopicId}
                disabled={chapterTopics.length === 0}
                onChange={(e) => setTopicId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9] disabled:opacity-60"
              >
                <option value="">
                  {chapterTopics.length === 0 ? 'No topics in chapter' : 'Whole Chapter'}
                </option>
                {chapterTopics.map((tp) => (
                  <option key={tp.id} value={tp.id}>
                    {tp.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Mistake Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MistakeCategory)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
              >
                {PRIMARY_MISTAKE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
              What went wrong? (Question / Error Summary)
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Forgot minus sign in work done by conservative force"
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Explanation / Context (Optional)
              </label>
              <textarea
                rows={2}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Where this happened or why the error occurred..."
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Correct Approach / Solution
              </label>
              <textarea
                rows={2}
                value={correction}
                onChange={(e) => setCorrection(e.target.value)}
                placeholder="Exact formula, step, or fix to prevent repeating this mistake..."
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
              />
            </div>
          </div>

          {/* Multi-Image Upload & Manager */}
          <div className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-800 dark:text-[#F1F5F9] flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#22C55E]" />
                  Attach Problem & Solution Photos (JPG, PNG, WEBP)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                  Stored locally in IndexedDB so your question images, rough work, and solution photos remain available offline.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                multiple
                onChange={(e) => void handleImageFilesSelected(e.target.files)}
                className="hidden"
              />
              <input
                ref={replaceInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(e) => void handleReplaceFormImage(e.target.files)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingImages}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E] hover:bg-[#22C55E]/20"
              >
                <Upload className="w-3.5 h-3.5" />
                {uploadingImages ? 'Loading...' : 'Add Photos'}
              </button>
            </div>

            {formImages.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                {formImages.map((img, idx) => (
                  <div
                    key={img.id}
                    className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-1.5 space-y-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setLightboxZoomed(false);
                        setLightboxState({
                          images: formImages,
                          index: idx,
                          title: title || 'Draft Mistake Photo',
                        });
                      }}
                      className="block w-full aspect-square rounded overflow-hidden bg-slate-100 dark:bg-[#080D14]"
                    >
                      <img
                        src={img.dataUrl}
                        alt={img.name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <p className="text-[10px] text-slate-500 dark:text-[#94A3B8] truncate">
                      {img.name}
                    </p>
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveFormImage(idx, -1)}
                          aria-label="Move image left"
                          className="p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-[#F1F5F9] disabled:opacity-30"
                        >
                          <ChevronLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === formImages.length - 1}
                          onClick={() => moveFormImage(idx, 1)}
                          aria-label="Move image right"
                          className="p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-[#F1F5F9] disabled:opacity-30"
                        >
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            replaceIndexRef.current = idx;
                            replaceInputRef.current?.click();
                          }}
                          title="Replace photo"
                          aria-label="Replace image"
                          className="p-1 rounded text-slate-400 hover:text-[#22C55E]"
                        >
                          <RefreshCw className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFormImage(img.id)}
                          title="Remove photo"
                          aria-label="Remove image"
                          className="p-1 rounded text-slate-400 hover:text-rose-500"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
            >
              {editingMistakeId ? 'Update Mistake' : 'Save Mistake'}
            </button>
          </div>
        </form>
      )}

      {tab === 'mistakes' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Mistake List (8 cols) */}
          <div className="lg:col-span-8 space-y-4">
            {/* Search & Multi-Filter Controls */}
            <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search mistakes, corrections, topics, or chapters..."
                    className="w-full rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
                  />
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterSubject('all');
                      setFilterChapter('all');
                      setFilterTopic('all');
                      setFilterCategory('all');
                      setFilterStatus('unresolved');
                      setFilterFromDate('');
                      setFilterToDate('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-400 hover:underline"
                  >
                    Reset Filters
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by subject"
                  value={filterSubject}
                  onChange={(e) => {
                    setFilterSubject(e.target.value as SubjectId | 'all');
                    setFilterChapter('all');
                    setFilterTopic('all');
                  }}
                  className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                >
                  <option value="all">All Subjects</option>
                  {HSC_SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.englishName}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by chapter"
                  value={filterChapter}
                  onChange={(e) => {
                    setFilterChapter(e.target.value);
                    setFilterTopic('all');
                  }}
                  className="max-w-[190px] rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                >
                  <option value="all">All Chapters</option>
                  {filterChapterOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>

                {filterChapter !== 'all' && filterTopicOptions.length > 0 && (
                  <select
                    aria-label="Filter by topic"
                    value={filterTopic}
                    onChange={(e) => setFilterTopic(e.target.value)}
                    className="max-w-[190px] rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                  >
                    <option value="all">All Topics</option>
                    {filterTopicOptions.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  aria-label="Filter by category"
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value as MistakeCategory | 'all')}
                  className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                >
                  <option value="all">All Categories</option>
                  {allCategoryFilterOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by status"
                  value={filterStatus}
                  onChange={(e) =>
                    setFilterStatus(
                      e.target.value as
                        | 'unresolved'
                        | 'open'
                        | 'needs_practice'
                        | 'resolved'
                        | 'all'
                    )
                  }
                  className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2.5 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9]"
                >
                  <option value="unresolved">Needs Attention (Open & Practice)</option>
                  <option value="open">Open Only</option>
                  <option value="needs_practice">Needs More Practice</option>
                  <option value="resolved">Corrected</option>
                  <option value="all">All Status</option>
                </select>

                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#94A3B8]">
                  <input
                    type="date"
                    aria-label="From date"
                    value={filterFromDate}
                    onChange={(e) => setFilterFromDate(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2 py-1 text-xs text-slate-900 dark:text-[#F1F5F9]"
                  />
                  <span>to</span>
                  <input
                    type="date"
                    aria-label="To date"
                    value={filterToDate}
                    onChange={(e) => setFilterToDate(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-2 py-1 text-xs text-slate-900 dark:text-[#F1F5F9]"
                  />
                </div>
              </div>
            </div>

            {filteredMistakes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-10 text-center">
                <AlertTriangle className="w-7 h-7 mx-auto text-slate-400" />
                <h2 className="mt-3 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  No Mistakes Matching This Filter
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8]">
                  Log errors with photos above, adjust your search/filter criteria, or complete quizzes and mock exams.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredMistakes.map((m) => {
                  const ch = chapterMap.get(m.chapterId);
                  const topic = m.topicId ? topicMap.get(m.topicId) : undefined;
                  const subj = SUBJECT_MAP[m.subjectId];
                  const paperLabel = subj?.hasTwoPapers
                    ? subj.papers.find((p) => p.key === m.paperKey)?.label
                    : null;
                  const catLabel = getMistakeCategoryLabel(m.category);
                  const imgs = m.images ? [...m.images].sort((a, b) => a.order - b.order) : [];
                  const historyOpen = Boolean(openHistoryIds[m.id]);
                  const reviewNote = reviewNoteDrafts[m.id] || '';

                  return (
                    <div
                      key={m.id}
                      className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              updateMistake(
                                m.id,
                                { resolved: !m.resolved },
                                { action: m.resolved ? 'reopened' : 'corrected' }
                              )
                            }
                            aria-label={m.resolved ? 'Reopen mistake' : 'Mark corrected'}
                            title={m.resolved ? 'Reopen mistake' : 'Mark as corrected'}
                            className="mt-0.5 text-[#22C55E] shrink-0"
                          >
                            {m.resolved ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <Circle className="w-4 h-4 text-amber-400 hover:text-[#22C55E]" />
                            )}
                          </button>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#94A3B8]">
                              <span className="font-medium text-slate-700 dark:text-[#F1F5F9]">
                                {subj?.englishName}
                                {paperLabel ? ` · ${paperLabel}` : ''}
                              </span>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => ch && onOpenChapter(ch.id)}
                                className="hover:text-[#22C55E]"
                              >
                                {ch?.title || 'Chapter'}
                              </button>
                              {topic && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  {onOpenTopic ? (
                                    <button
                                      type="button"
                                      onClick={() => onOpenTopic(topic.id)}
                                      className="text-sky-400 hover:underline"
                                    >
                                      {topic.title}
                                    </button>
                                  ) : (
                                    <span className="text-sky-400">{topic.title}</span>
                                  )}
                                </>
                              )}
                              <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 text-[11px] font-medium">
                                {catLabel}
                              </span>
                              {(() => {
                                const st = getEffectiveMistakeStatus(m);
                                if (st === 'corrected') {
                                  return (
                                    <span className="px-2 py-0.5 rounded bg-[#22C55E]/15 text-[#22C55E] text-[11px] font-semibold">
                                      Corrected
                                    </span>
                                  );
                                }
                                if (st === 'needs_practice') {
                                  return (
                                    <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-400 text-[11px] font-semibold">
                                      Needs More Practice
                                    </span>
                                  );
                                }
                                return (
                                  <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-400 text-[11px] font-semibold">
                                    Open
                                  </span>
                                );
                              })()}
                              <span>· {formatDateKeyReadable(m.dateKey)}</span>
                            </div>
                            <p
                              className={`mt-1 text-sm font-semibold ${
                                getEffectiveMistakeStatus(m) === 'corrected'
                                  ? 'line-through text-slate-500'
                                  : 'text-slate-900 dark:text-[#F1F5F9]'
                              }`}
                            >
                              {m.title}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditForm(m)}
                            aria-label="Edit mistake"
                            title="Edit mistake"
                            className="p-1.5 rounded text-slate-400 hover:text-[#22C55E]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              requestConfirm({
                                title: 'Delete Mistake Entry?',
                                message: 'Remove this logged mistake and its attached photos?',
                                confirmLabel: 'Delete',
                                destructive: true,
                                onConfirm: () => deleteMistake(m.id),
                              })
                            }
                            aria-label="Delete mistake"
                            className="p-1.5 rounded text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {m.details && (
                        <p className="text-xs text-slate-600 dark:text-[#94A3B8] pl-6 whitespace-pre-wrap">
                          {m.details}
                        </p>
                      )}
                      {m.correction && (
                        <p className="text-xs text-[#22C55E] pl-6 whitespace-pre-wrap">
                          Fix: {m.correction}
                        </p>
                      )}

                      {/* Attached Image Thumbnails */}
                      {imgs.length > 0 && (
                        <div className="pl-6 flex flex-wrap gap-2 pt-1">
                          {imgs.map((img, idx) => (
                            <button
                              key={img.id}
                              type="button"
                              onClick={() => {
                                setLightboxZoomed(false);
                                setLightboxState({
                                  images: imgs,
                                  index: idx,
                                  mistakeId: m.id,
                                  title: m.title,
                                });
                              }}
                              className="group relative w-16 h-16 rounded-lg border border-slate-200 dark:border-[#1E3148] overflow-hidden bg-slate-100 dark:bg-[#080D14] hover:border-[#22C55E]"
                            >
                              <img
                                src={img.dataUrl}
                                alt={img.name}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                                <ZoomIn className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100" />
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Actions & Review History Toggle */}
                      <div className="pl-6 pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              scheduleCustomRevision({
                                chapterId: m.chapterId,
                                topicId: m.topicId || null,
                                sourceType: 'mistake',
                                reason: `Mistake review: ${m.title}`,
                                daysOffset: 1,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#22C55E]/35 text-[#22C55E] hover:bg-[#22C55E]/10 font-medium"
                          >
                            <CalendarPlus className="w-3 h-3" />
                            +1d Revision
                          </button>

                          {onPracticeRecall && (
                            <button
                              type="button"
                              onClick={() =>
                                onPracticeRecall({
                                  subjectId: m.subjectId,
                                  chapterId: m.chapterId,
                                  topicId: m.topicId || null,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-500/35 text-sky-400 hover:bg-sky-500/10 font-medium"
                            >
                              <Brain className="w-3 h-3" />
                              Active Recall
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              setOpenHistoryIds((prev) => ({
                                ...prev,
                                [m.id]: !prev[m.id],
                              }))
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-[#1E3148] text-slate-500 dark:text-[#94A3B8] hover:text-slate-900 dark:hover:text-[#F1F5F9]"
                          >
                            <History className="w-3 h-3" />
                            Review History ({m.reviewHistory?.length || 0})
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              { id: 'open' as MistakeStatus, label: 'Open' },
                              { id: 'needs_practice' as MistakeStatus, label: 'Needs Practice' },
                              { id: 'corrected' as MistakeStatus, label: 'Corrected' },
                            ] as const
                          ).map((opt) => {
                            const curSt = getEffectiveMistakeStatus(m);
                            const isCurrent = curSt === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  updateMistake(
                                    m.id,
                                    {
                                      status: opt.id,
                                      resolved: opt.id === 'corrected',
                                    },
                                    {
                                      action:
                                        opt.id === 'corrected'
                                          ? 'corrected'
                                          : opt.id === 'needs_practice'
                                            ? 'reviewed'
                                            : 'reopened',
                                      reviewNote: `Status changed to ${opt.label}`,
                                    }
                                  )
                                }
                                className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                                  isCurrent
                                    ? opt.id === 'corrected'
                                      ? 'bg-[#22C55E] text-[#080D14]'
                                      : opt.id === 'needs_practice'
                                        ? 'bg-sky-500 text-[#080D14]'
                                        : 'bg-rose-500 text-white'
                                    : 'border border-slate-200 dark:border-[#1E3148] text-slate-500 dark:text-[#94A3B8] hover:border-[#22C55E]'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {historyOpen && (
                        <div className="ml-6 rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3 space-y-2.5">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={reviewNote}
                              onChange={(e) =>
                                setReviewNoteDrafts((prev) => ({
                                  ...prev,
                                  [m.id]: e.target.value,
                                }))
                              }
                              placeholder="Log a quick review note (e.g., Re-solved cleanly without hint)..."
                              className="flex-1 rounded border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] px-2.5 py-1 text-xs text-slate-900 dark:text-[#F1F5F9]"
                            />
                            <button
                              type="button"
                              disabled={!reviewNote.trim()}
                              onClick={async () => {
                                if (!reviewNote.trim()) return;
                                await updateMistake(
                                  m.id,
                                  {},
                                  { action: 'reviewed', reviewNote: reviewNote.trim() }
                                );
                                setReviewNoteDrafts((prev) => ({ ...prev, [m.id]: '' }));
                                addToast({ title: 'Review event logged', tone: 'success' });
                              }}
                              className="px-3 py-1 rounded text-xs font-semibold bg-[#22C55E] text-[#080D14] disabled:opacity-40"
                            >
                              Log Review
                            </button>
                          </div>

                          {!m.reviewHistory || m.reviewHistory.length === 0 ? (
                            <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">
                              No review history events logged yet.
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {[...m.reviewHistory].reverse().map((ev) => (
                                <div
                                  key={ev.id}
                                  className="flex items-start justify-between gap-2 text-[11px] text-slate-600 dark:text-[#94A3B8]"
                                >
                                  <span>
                                    <strong className="capitalize text-slate-800 dark:text-[#F1F5F9]">
                                      {ev.action.replace('_', ' ')}
                                    </strong>
                                    {ev.note ? `: ${ev.note}` : ''}
                                  </span>
                                  <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                                    {formatIsoDateTime(ev.timestamp)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Sidebar: Repeated Topics + Root-Cause Breakdown (4 cols) */}
          <div className="lg:col-span-4 space-y-5">
            {repeatedTopics.length > 0 && (
              <div className="rounded-xl border border-amber-500/35 bg-white dark:bg-[#142337] p-5 space-y-3">
                <div>
                  <h2 className="text-sm font-semibold text-amber-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    Repeated Mistake Topics ({repeatedTopics.length})
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] mt-0.5">
                    Topics with 2 or more logged errors — schedule extra revision or Active Recall.
                  </p>
                </div>

                <div className="space-y-2">
                  {repeatedTopics.slice(0, 6).map((rt) => (
                    <div
                      key={`${rt.chapterId}_${rt.topicId || 'ch'}`}
                      className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-2.5 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-[#F1F5F9] truncate">
                            {rt.topicTitle}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate">
                            {rt.subjectName} · {rt.totalMistakes} total ({rt.unresolvedMistakes} open)
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            scheduleCustomRevision({
                              chapterId: rt.chapterId,
                              topicId: rt.topicId,
                              sourceType: 'mistake',
                              reason: `Repeated mistakes (${rt.totalMistakes})`,
                              daysOffset: 1,
                            })
                          }
                          className="px-2 py-1 rounded text-[11px] font-semibold bg-[#22C55E]/15 text-[#22C55E] hover:bg-[#22C55E]/25"
                        >
                          +1d Revision
                        </button>
                        {onPracticeRecall && (
                          <button
                            type="button"
                            onClick={() =>
                              onPracticeRecall({
                                subjectId: rt.subjectId,
                                chapterId: rt.chapterId,
                                topicId: rt.topicId,
                              })
                            }
                            className="px-2 py-1 rounded text-[11px] font-medium border border-sky-500/35 text-sky-400 hover:bg-sky-500/10"
                          >
                            Practice Recall
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Root-Cause Breakdown
              </h2>
              <div className="space-y-2.5">
                {categoryBreakdown.map((cat) => {
                  const max = Math.max(1, categoryBreakdown[0]?.count || 1);
                  const pct = mistakes.length > 0 ? Math.round((cat.count / max) * 100) : 0;
                  return (
                    <div key={cat.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 dark:text-[#F1F5F9]">{cat.label}</span>
                        <span className="font-mono-tabular text-slate-500 dark:text-[#94A3B8]">
                          {cat.count}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#080D14] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Weakness Report Tab */
        <div className="space-y-6">
          {repeatedTopics.length > 0 && (
            <div className="rounded-xl border border-amber-500/35 bg-white dark:bg-[#142337] p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Repeated Mistake Topics (&gt;= 2 Errors)
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                  Automatically flagged from repeated mistakes — link directly to an extra Spaced Revision or Active Recall session.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {repeatedTopics.map((rt) => (
                  <div
                    key={`weak_rt_${rt.chapterId}_${rt.topicId || 'ch'}`}
                    className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3.5 space-y-2.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                        {rt.topicTitle}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
                        {rt.subjectName} · {rt.chapterTitle}
                      </p>
                      <p className="text-xs font-medium text-amber-400 mt-1 tabular-nums">
                        {rt.totalMistakes} mistakes logged ({rt.unresolvedMistakes} unresolved)
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          scheduleCustomRevision({
                            chapterId: rt.chapterId,
                            topicId: rt.topicId,
                            sourceType: 'mistake',
                            reason: `Repeated mistakes (${rt.totalMistakes})`,
                            daysOffset: 1,
                          })
                        }
                        className="px-2.5 py-1 rounded text-xs font-semibold bg-[#22C55E] text-[#080D14]"
                      >
                        Schedule Extra Revision
                      </button>
                      {onPracticeRecall && (
                        <button
                          type="button"
                          onClick={() =>
                            onPracticeRecall({
                              subjectId: rt.subjectId,
                              chapterId: rt.chapterId,
                              topicId: rt.topicId,
                            })
                          }
                          className="px-2.5 py-1 rounded text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-700 dark:text-[#F1F5F9] hover:border-[#22C55E]"
                        >
                          Active Recall
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Chapters Flagged for Review
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                  Detected strictly from unresolved mistakes, overdue revisions, low quiz/recall performance, and stalled topic progress.
                </p>
              </div>

              {weaknessAnalysis.chapterWeaknesses.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-[#94A3B8]">
                  <ShieldAlert className="w-7 h-7 mx-auto mb-2 opacity-40" />
                  Not enough negative evidence to flag weak chapters yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {weaknessAnalysis.chapterWeaknesses.map((w) => (
                    <button
                      key={w.chapter.id}
                      type="button"
                      onClick={() => onOpenChapter(w.chapter.id)}
                      className="w-full text-left rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3.5 hover:border-[#22C55E] transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9] truncate">
                          {w.chapter.title}
                        </span>
                        <span className="text-xs font-mono-tabular font-semibold text-rose-500 shrink-0">
                          Risk {w.score}/100
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-1">
                        {w.subjectName} · {w.reasons.join(' · ')}
                        {w.retentionEstimate !== null
                          ? ` · Est. retention ${w.retentionEstimate}%`
                          : ''}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Subject Evidence Summary
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#94A3B8] mt-0.5">
                  Shows "Not Enough Evidence" until mistakes, revisions, recall ratings, or quizzes provide real signal.
                </p>
              </div>
              <div className="space-y-2.5">
                {weaknessAnalysis.subjectSummaries.map((s) => (
                  <div
                    key={s.subjectId}
                    className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] p-3"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                        {s.subjectName}
                      </span>
                      <span className="tabular-nums text-slate-500 dark:text-[#94A3B8]">
                        {!s.hasEnoughData
                          ? 'Not Enough Evidence'
                          : s.weaknessScore === 0
                          ? 'No Weakness Flagged'
                          : `Attention ${s.weaknessScore}/100`}
                      </span>
                    </div>
                    {s.reasons.length > 0 && (
                      <p className="mt-1 text-[11px] text-amber-400">
                        {s.reasons.join(' · ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Image Lightbox Modal */}
      {lightboxState && lightboxState.images[lightboxState.index] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mistake image viewer"
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col"
          onClick={() => {
            setLightboxState(null);
            setLightboxZoomed(false);
          }}
        >
          <div
            className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-white/10 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">
                {lightboxState.title || 'Mistake Photo'}
              </p>
              <p className="text-xs text-slate-400 truncate tabular-nums">
                {lightboxState.images[lightboxState.index].name} ·{' '}
                {formatBytesCompact(lightboxState.images[lightboxState.index].sizeBytes)} ·{' '}
                {lightboxState.index + 1} / {lightboxState.images.length}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setLightboxZoomed((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/20"
              >
                {lightboxZoomed ? (
                  <>
                    <ZoomOut className="w-3.5 h-3.5" />
                    Fit
                  </>
                ) : (
                  <>
                    <ZoomIn className="w-3.5 h-3.5" />
                    150%
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleDeleteLightboxImage()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>

              <button
                type="button"
                onClick={() => {
                  setLightboxState(null);
                  setLightboxZoomed(false);
                }}
                aria-label="Close lightbox"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 relative flex items-center justify-center overflow-auto p-4"
            onClick={(e) => e.stopPropagation()}
          >
            {lightboxState.images.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxState((prev) =>
                    prev
                      ? {
                          ...prev,
                          index: (prev.index - 1 + prev.images.length) % prev.images.length,
                        }
                      : null
                  )
                }
                aria-label="Previous image"
                className="fixed left-4 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/70 text-white border border-white/15 hover:border-[#22C55E]"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <img
              src={lightboxState.images[lightboxState.index].dataUrl}
              alt={lightboxState.images[lightboxState.index].name}
              onClick={() => setLightboxZoomed((v) => !v)}
              className={`rounded-lg shadow-2xl cursor-zoom-in transition-transform ${
                lightboxZoomed
                  ? 'max-w-none w-[150%] sm:w-auto sm:scale-150 cursor-zoom-out'
                  : 'max-h-[82vh] max-w-full object-contain'
              }`}
            />

            {lightboxState.images.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxState((prev) =>
                    prev
                      ? {
                          ...prev,
                          index: (prev.index + 1) % prev.images.length,
                        }
                      : null
                  )
                }
                aria-label="Next image"
                className="fixed right-4 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/70 text-white border border-white/15 hover:border-[#22C55E]"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
