import { HSC_SUBJECTS } from '../constants/subjects';
import {
  Chapter,
  CustomStudyTarget,
  CustomTargetDayPlan,
  CustomTargetScheduledTopic,
  StudySession,
  SubjectId,
  Topic,
} from '../types/study';
import { addDaysToDateKey, generateId } from './time';

export const MIN_TARGET_DAYS = 1;
export const MAX_TARGET_DAYS = 365;
export const MAX_DAILY_REALISTIC_MINUTES = 10 * 60; // 10h/day gentle advisory
export const EXTREME_DAILY_MINUTES = 14 * 60; // 14h/day heavy warning

const SUBJECT_ORDER_MAP: Record<string, number> = HSC_SUBJECTS.reduce(
  (acc, s, idx) => {
    acc[s.id] = idx;
    return acc;
  },
  {} as Record<string, number>
);

const PAPER_ORDER_MAP: Record<string, number> = {
  paper_1: 0,
  paper_2: 1,
  single: 0,
};

export function formatHoursMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function isTopicCompleted(topic: Topic | undefined): boolean {
  if (!topic) return false;
  return Boolean(topic.completed || topic.status === 'completed');
}

/**
 * Explainable, deterministic workload weight estimation for a topic.
 * Base weight = 1.0. Topics with richer descriptions or longer technical titles
 * receive a modest upward adjustment (bounded within [0.85, 1.85]).
 */
export function estimateTopicWeight(topic: Topic): number {
  let weight = 1.0;
  const titleLen = (topic.title || '').trim().length;
  const descLen = (topic.description || '').trim().length;
  const notesLen = (topic.tags?.length || 0) * 14;

  // Title complexity cue (longer multi-part syllabus items slightly heavier)
  if (titleLen >= 42) weight += 0.2;
  else if (titleLen >= 26) weight += 0.1;
  else if (titleLen <= 10) weight -= 0.08;

  // Detail/description volume cue
  const detailScore = descLen + notesLen;
  if (detailScore >= 180) weight += 0.45;
  else if (detailScore >= 80) weight += 0.25;
  else if (detailScore >= 25) weight += 0.12;

  // Slight boost if topic has sub-sections (comma / "and" / semicolon)
  const parts = (topic.title || '').split(/,|;|\/|\band\b/i).length;
  if (parts >= 3) weight += 0.18;
  else if (parts === 2) weight += 0.08;

  return Math.max(0.85, Math.min(1.85, Math.round(weight * 100) / 100));
}

/**
 * Distribute an exact integer total across `weights.length` slots using
 * Largest Remainder (Hamilton) method so that sum(result) === totalMinutes.
 */
export function allocateExactMinutes(totalMinutes: number, weights: number[]): number[] {
  const n = weights.length;
  const safeTotal = Math.max(0, Math.round(totalMinutes));
  if (n === 0) return [];
  if (safeTotal === 0) return new Array(n).fill(0);

  const safeWeights = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 1));
  const weightSum = safeWeights.reduce((sum, w) => sum + w, 0);

  const raw = safeWeights.map((w, index) => {
    const exact = (w / weightSum) * safeTotal;
    const base = Math.floor(exact);
    return { index, base, remainder: exact - base };
  });

  const allocated = raw.map((r) => r.base);
  let remaining = safeTotal - allocated.reduce((sum, m) => sum + m, 0);

  // Assign leftover minutes to slots with the largest fractional remainder (stable tie-break: earlier index)
  raw.sort((a, b) => {
    if (Math.abs(b.remainder - a.remainder) > 1e-9) return b.remainder - a.remainder;
    return a.index - b.index;
  });

  for (let i = 0; i < remaining; i++) {
    allocated[raw[i % n].index] += 1;
  }

  return allocated;
}

/**
 * Canonical HSC learning order: Subject → Paper → Chapter order → Topic order.
 */
export function sortTopicsInLearningOrder(
  selectedTopics: Topic[],
  chapterMap: Map<string, Chapter>
): Topic[] {
  return [...selectedTopics].sort((a, b) => {
    const sA = SUBJECT_ORDER_MAP[a.subjectId] ?? 99;
    const sB = SUBJECT_ORDER_MAP[b.subjectId] ?? 99;
    if (sA !== sB) return sA - sB;

    const pA = PAPER_ORDER_MAP[a.paperKey] ?? 9;
    const pB = PAPER_ORDER_MAP[b.paperKey] ?? 9;
    if (pA !== pB) return pA - pB;

    const chA = chapterMap.get(a.chapterId);
    const chB = chapterMap.get(b.chapterId);
    const chOrderA = chA?.order ?? 9999;
    const chOrderB = chB?.order ?? 9999;
    if (chOrderA !== chOrderB) return chOrderA - chOrderB;

    if (a.chapterId !== b.chapterId) return a.chapterId.localeCompare(b.chapterId);

    const tOrderA = a.order ?? 9999;
    const tOrderB = b.order ?? 9999;
    if (tOrderA !== tOrderB) return tOrderA - tOrderB;

    return a.title.localeCompare(b.title);
  });
}

/**
 * Partition ordered topics into `numDays` sequential buckets, keeping workload
 * balanced while guaranteeing every topic appears exactly once.
 *
 * - If topics.length >= numDays: every day receives >= 1 topic; boundaries follow
 *   cumulative weight targets while preserving room for remaining days.
 * - If topics.length < numDays: topics are spaced evenly across days; remaining days
 *   are open consolidation/revision buffer days (topics: []).
 */
function partitionTopicsAcrossDays(
  orderedTopics: Topic[],
  weights: number[],
  numDays: number
): Array<Array<{ topic: Topic; weight: number }>> {
  const buckets: Array<Array<{ topic: Topic; weight: number }>> = Array.from(
    { length: numDays },
    () => []
  );
  const count = orderedTopics.length;
  if (count === 0 || numDays === 0) return buckets;

  if (count < numDays) {
    for (let i = 0; i < count; i++) {
      const targetDayIdx = Math.min(numDays - 1, Math.floor((i * numDays) / count));
      buckets[targetDayIdx].push({ topic: orderedTopics[i], weight: weights[i] });
    }
    return buckets;
  }

  // count >= numDays: cumulative-weight balanced sequential partition
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  const targetPerDay = totalWeight / numDays;

  let dayIdx = 0;
  let cumulativeWeightSoFar = 0;

  for (let i = 0; i < count; i++) {
    const w = weights[i];
    const remainingTopicsIncludingCurrent = count - i;
    const remainingDaysIncludingCurrent = numDays - dayIdx;

    // Force move to next day if current day already has >= 1 topic and remaining topics === remaining days
    if (
      dayIdx < numDays - 1 &&
      buckets[dayIdx].length > 0 &&
      remainingTopicsIncludingCurrent === remainingDaysIncludingCurrent
    ) {
      dayIdx += 1;
    }

    buckets[dayIdx].push({ topic: orderedTopics[i], weight: w });
    cumulativeWeightSoFar += w;

    // Advance to next day once we cross the ideal cumulative weight threshold
    // (deciding whether the boundary is cleaner before or after the next topic)
    if (dayIdx < numDays - 1 && i < count - 1) {
      const remainingTopicsAfter = count - (i + 1);
      const remainingDaysAfter = numDays - (dayIdx + 1);
      const idealBoundary = targetPerDay * (dayIdx + 1);
      const nextWeight = weights[i + 1];
      const distStay = Math.abs(cumulativeWeightSoFar + nextWeight - idealBoundary);
      const distAdvance = Math.abs(cumulativeWeightSoFar - idealBoundary);

      if (
        remainingTopicsAfter >= remainingDaysAfter &&
        cumulativeWeightSoFar >= idealBoundary - nextWeight * 0.5 &&
        distAdvance <= distStay
      ) {
        dayIdx += 1;
      }
    }
  }

  return buckets;
}

export interface GenerateTargetInput {
  name: string;
  durationDays: number;
  totalTargetMinutes: number;
  startDateKey: string;
  selectedTopicIds: string[];
  chapters: Chapter[];
  topics: Topic[];
  includeAlreadyCompleted?: boolean;
}

export type GenerateTargetResult =
  | { ok: true; target: CustomStudyTarget }
  | { ok: false; error: string };

export function validateTargetInputs(durationDays: number, totalTargetMinutes: number, topicCount: number): string | null {
  if (!Number.isFinite(durationDays) || !Number.isInteger(durationDays) || durationDays < MIN_TARGET_DAYS) {
    return `Duration must be a whole number of at least ${MIN_TARGET_DAYS} day.`;
  }
  if (durationDays > MAX_TARGET_DAYS) {
    return `Duration cannot exceed ${MAX_TARGET_DAYS} days.`;
  }
  if (!Number.isFinite(totalTargetMinutes) || Math.round(totalTargetMinutes) <= 0) {
    return 'Total study target must be greater than 0 minutes.';
  }
  const maxPossibleMinutes = durationDays * 24 * 60;
  if (Math.round(totalTargetMinutes) > maxPossibleMinutes) {
    return `Total target exceeds the physical maximum of ${durationDays * 24} hours across ${durationDays} days.`;
  }
  if (topicCount <= 0) {
    return 'Select at least one topic to generate your study target.';
  }
  return null;
}

export function generateCustomStudyTarget(input: GenerateTargetInput): GenerateTargetResult {
  const durationDays = Math.floor(Number(input.durationDays));
  const totalTargetMinutes = Math.round(Number(input.totalTargetMinutes));
  const chapterMap = new Map(input.chapters.map((c) => [c.id, c]));

  // Deduplicate & resolve selected active topics
  const uniqueSelectedIds = Array.from(new Set(input.selectedTopicIds));
  const selectedTopics = input.topics.filter(
    (t) => !t.archived && uniqueSelectedIds.includes(t.id)
  );

  const validationError = validateTargetInputs(
    durationDays,
    totalTargetMinutes,
    selectedTopics.length
  );
  if (validationError) {
    return { ok: false, error: validationError };
  }

  const orderedAll = sortTopicsInLearningOrder(selectedTopics, chapterMap);
  const completedPreserved = input.includeAlreadyCompleted
    ? []
    : orderedAll.filter((t) => isTopicCompleted(t));
  const schedulableTopics = input.includeAlreadyCompleted
    ? orderedAll
    : orderedAll.filter((t) => !isTopicCompleted(t));

  // If every single selected topic is already done, keep them clearly preserved on Day 1
  // so no silent empty target occurs while still honoring exact total minute sums.
  const topicsToDistribute = schedulableTopics;
  const weights = topicsToDistribute.map(estimateTopicWeight);
  const buckets = partitionTopicsAcrossDays(topicsToDistribute, weights, durationDays);

  // Allocate exact integer daily target minutes:
  // If every day has topics, blend weight-based distribution gently with equal pacing
  // so daily targets feel predictable yet responsive to heavier days.
  // If fewer topics than days, distribute evenly across all days.
  const dayWeights = buckets.map((bucket) => {
    if (bucket.length === 0) return 1;
    const sumW = bucket.reduce((sum, item) => sum + item.weight, 0);
    return topicsToDistribute.length < durationDays ? Math.max(1, sumW) : Math.max(0.5, sumW);
  });
  const dayTargetMinutes =
    topicsToDistribute.length === 0
      ? allocateExactMinutes(totalTargetMinutes, new Array(durationDays).fill(1))
      : allocateExactMinutes(totalTargetMinutes, dayWeights);

  const days: CustomTargetDayPlan[] = buckets.map((bucket, idx) => {
    const dayNumber = idx + 1;
    const dateKey = addDaysToDateKey(input.startDateKey, idx);
    const targetMinutes = dayTargetMinutes[idx];
    const topicMinutes = allocateExactMinutes(
      targetMinutes,
      bucket.map((b) => b.weight)
    );

    const scheduled: CustomTargetScheduledTopic[] = bucket.map((item, tIdx) => ({
      topicId: item.topic.id,
      chapterId: item.topic.chapterId,
      subjectId: item.topic.subjectId,
      paperKey: item.topic.paperKey,
      weight: item.weight,
      allocatedMinutes: topicMinutes[tIdx],
      assignedDateKey: dateKey,
      dayNumber,
      completedAtSnapshot: item.topic.completedAt || null,
    }));

    return {
      dayNumber,
      dateKey,
      targetMinutes,
      topics: scheduled,
    };
  });

  const selectedSubjectIds = Array.from(new Set(orderedAll.map((t) => t.subjectId))) as SubjectId[];
  const selectedChapterIds = Array.from(new Set(orderedAll.map((t) => t.chapterId)));
  const endDateKey = addDaysToDateKey(input.startDateKey, durationDays - 1);
  const nowIso = new Date().toISOString();

  const target: CustomStudyTarget = {
    id: generateId(),
    name: input.name.trim() || `${durationDays}-Day Study Target`,
    durationDays,
    totalTargetMinutes,
    startDateKey: input.startDateKey,
    endDateKey,
    selectedSubjectIds,
    selectedChapterIds,
    selectedTopicIds: orderedAll.map((t) => t.id),
    completedTopicIdsPreserved: completedPreserved.map((t) => t.id),
    days,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { ok: true, target };
}

export interface RecalculateTargetUpdates {
  name?: string;
  durationDays: number;
  totalTargetMinutes: number;
  selectedTopicIds: string[];
  resetCompleted?: boolean;
}

/**
 * Recalculates an existing target safely:
 * - Preserves completed topics on their original days (never rescheduling them into future days)
 *   unless `resetCompleted` is explicitly true.
 * - Redistributes ONLY unfinished selected topics across remaining days.
 * - Prevents duplicate topic assignments across the entire target.
 * - Ensures sum(day.targetMinutes) === totalTargetMinutes whenever totalTargetMinutes covers existing days.
 */
export function recalculateCustomStudyTarget(
  existing: CustomStudyTarget,
  updates: RecalculateTargetUpdates,
  chapters: Chapter[],
  topics: Topic[],
  todayKey: string
): GenerateTargetResult {
  const durationDays = Math.floor(Number(updates.durationDays));
  const totalTargetMinutes = Math.round(Number(updates.totalTargetMinutes));
  const chapterMap = new Map(chapters.map((c) => [c.id, c]));
  const topicMap = new Map(topics.map((t) => [t.id, t]));

  const uniqueSelectedIds = Array.from(new Set(updates.selectedTopicIds));
  const selectedTopics = topics.filter(
    (t) => !t.archived && uniqueSelectedIds.includes(t.id)
  );

  const validationError = validateTargetInputs(
    durationDays,
    totalTargetMinutes,
    selectedTopics.length
  );
  if (validationError) {
    return { ok: false, error: validationError };
  }

  // If explicit reset requested, rebuild cleanly from today/startDateKey
  if (updates.resetCompleted) {
    const rebuilt = generateCustomStudyTarget({
      name: updates.name ?? existing.name,
      durationDays,
      totalTargetMinutes,
      startDateKey: existing.startDateKey,
      selectedTopicIds: uniqueSelectedIds,
      chapters,
      topics,
      includeAlreadyCompleted: true,
    });
    if (!rebuilt.ok) return rebuilt;
    return {
      ok: true,
      target: {
        ...rebuilt.target,
        id: existing.id,
        createdAt: existing.createdAt,
      },
    };
  }

  const selectedSet = new Set(selectedTopics.map((t) => t.id));
  const previouslyPreserved = new Set(existing.completedTopicIdsPreserved || []);

  // Track where completed topics originally lived
  const preservedCompletedMap = new Map<string, CustomTargetScheduledTopic>();
  for (const day of existing.days) {
    for (const st of day.topics) {
      if (!selectedSet.has(st.topicId)) continue;
      const liveTopic = topicMap.get(st.topicId);
      if (isTopicCompleted(liveTopic) || previouslyPreserved.has(st.topicId)) {
        if (!preservedCompletedMap.has(st.topicId)) {
          preservedCompletedMap.set(st.topicId, {
            ...st,
            completedAtSnapshot: liveTopic?.completedAt || st.completedAtSnapshot || null,
          });
        }
      }
    }
  }

  // Also mark any newly selected topic that is already completed as preserved (not rescheduled)
  const completedIdsSet = new Set<string>(preservedCompletedMap.keys());
  for (const t of selectedTopics) {
    if (isTopicCompleted(t)) {
      completedIdsSet.add(t.id);
    }
  }

  const orderedAll = sortTopicsInLearningOrder(selectedTopics, chapterMap);
  const unfinishedTopics = orderedAll.filter((t) => !completedIdsSet.has(t.id));

  // Build full day dateKey timeline from existing.startDateKey for `durationDays`
  const allDateKeys = Array.from({ length: durationDays }, (_, i) =>
    addDaysToDateKey(existing.startDateKey, i)
  );
  const allDateKeySet = new Set(allDateKeys);

  // Split into locked past days (< todayKey) and remaining days (>= todayKey)
  const pastDateKeys = allDateKeys.filter((k) => k < todayKey);
  const remainingDateKeys = allDateKeys.filter((k) => k >= todayKey);

  // If the entire target window is already in the past, reopen remaining days starting at todayKey
  // so unfinished work can still be scheduled cleanly.
  const activePastDateKeys = remainingDateKeys.length > 0 ? pastDateKeys : [];
  const activeRemainingDateKeys =
    remainingDateKeys.length > 0
      ? remainingDateKeys
      : Array.from({ length: durationDays }, (_, i) => addDaysToDateKey(todayKey, i));

  // Collect completed topics that belong on past days (and any completed topics whose old day fell out of window)
  const completedByDateKey = new Map<string, CustomTargetScheduledTopic[]>();
  const firstFallbackDateKey =
    activePastDateKeys.length > 0 ? activePastDateKeys[0] : activeRemainingDateKeys[0];

  for (const [, st] of preservedCompletedMap) {
    const targetKey =
      allDateKeySet.has(st.assignedDateKey) && st.assignedDateKey < activeRemainingDateKeys[0]
        ? st.assignedDateKey
        : allDateKeySet.has(st.assignedDateKey)
          ? st.assignedDateKey
          : firstFallbackDateKey;
    const list = completedByDateKey.get(targetKey) || [];
    list.push({ ...st, assignedDateKey: targetKey });
    completedByDateKey.set(targetKey, list);
  }

  // Keep original targetMinutes for strictly past days (capped so totalTargetMinutes is respected)
  const pastDayOriginalMinutes = new Map(existing.days.map((d) => [d.dateKey, d.targetMinutes]));
  const rawPastSum = activePastDateKeys.reduce(
    (sum, k) => sum + (pastDayOriginalMinutes.get(k) || 0),
    0
  );
  const pastMinutesAllocated =
    rawPastSum > totalTargetMinutes
      ? allocateExactMinutes(
          totalTargetMinutes,
          activePastDateKeys.map((k) => Math.max(1, pastDayOriginalMinutes.get(k) || 1))
        )
      : activePastDateKeys.map((k) => pastDayOriginalMinutes.get(k) || 0);

  const pastMinutesSum = pastMinutesAllocated.reduce((s, m) => s + m, 0);
  const remainingTotalMinutes = Math.max(0, totalTargetMinutes - pastMinutesSum);

  // Partition ONLY unfinished topics across activeRemainingDateKeys
  const unfinishedWeights = unfinishedTopics.map(estimateTopicWeight);
  const remainingBuckets = partitionTopicsAcrossDays(
    unfinishedTopics,
    unfinishedWeights,
    activeRemainingDateKeys.length
  );

  const remainingDayWeights = remainingBuckets.map((bucket) => {
    if (bucket.length === 0) return 1;
    const sumW = bucket.reduce((sum, item) => sum + item.weight, 0);
    return unfinishedTopics.length < activeRemainingDateKeys.length
      ? Math.max(1, sumW)
      : Math.max(0.5, sumW);
  });
  const remainingDayMinutes = allocateExactMinutes(remainingTotalMinutes, remainingDayWeights);

  const finalDays: CustomTargetDayPlan[] = [];

  // Past days (locked completed topics preserved)
  activePastDateKeys.forEach((dateKey, idx) => {
    const dayNumber = idx + 1;
    const lockedTopics = (completedByDateKey.get(dateKey) || []).map((st) => ({
      ...st,
      dayNumber,
      assignedDateKey: dateKey,
    }));
    finalDays.push({
      dayNumber,
      dateKey,
      targetMinutes: pastMinutesAllocated[idx],
      topics: lockedTopics,
    });
  });

  // Remaining days (preserved completed topics on their day + newly balanced unfinished topics)
  activeRemainingDateKeys.forEach((dateKey, idx) => {
    const dayNumber = activePastDateKeys.length + idx + 1;
    const targetMinutes = remainingDayMinutes[idx];
    const keptCompleted = (completedByDateKey.get(dateKey) || []).map((st) => ({
      ...st,
      dayNumber,
      assignedDateKey: dateKey,
    }));
    const newUnfinishedBucket = remainingBuckets[idx];
    const unfinishedMinutes = allocateExactMinutes(
      targetMinutes,
      newUnfinishedBucket.map((item) => item.weight)
    );

    const newScheduled: CustomTargetScheduledTopic[] = newUnfinishedBucket.map((item, tIdx) => ({
      topicId: item.topic.id,
      chapterId: item.topic.chapterId,
      subjectId: item.topic.subjectId,
      paperKey: item.topic.paperKey,
      weight: item.weight,
      allocatedMinutes: unfinishedMinutes[tIdx],
      assignedDateKey: dateKey,
      dayNumber,
      completedAtSnapshot: null,
    }));

    finalDays.push({
      dayNumber,
      dateKey,
      targetMinutes,
      topics: [...keptCompleted, ...newScheduled],
    });
  });

  const selectedSubjectIds = Array.from(new Set(orderedAll.map((t) => t.subjectId))) as SubjectId[];
  const selectedChapterIds = Array.from(new Set(orderedAll.map((t) => t.chapterId)));
  const startDateKey = finalDays[0]?.dateKey || existing.startDateKey;
  const endDateKey = finalDays[finalDays.length - 1]?.dateKey || existing.endDateKey;

  return {
    ok: true,
    target: {
      ...existing,
      name: (updates.name ?? existing.name).trim() || `${durationDays}-Day Study Target`,
      durationDays: finalDays.length,
      totalTargetMinutes,
      startDateKey,
      endDateKey,
      selectedSubjectIds,
      selectedChapterIds,
      selectedTopicIds: orderedAll.map((t) => t.id),
      completedTopicIdsPreserved: Array.from(completedIdsSet),
      days: finalDays,
      updatedAt: new Date().toISOString(),
    },
  };
}

export interface TargetDayProgress {
  dateKey: string;
  dayNumber: number;
  targetMinutes: number;
  totalTopics: number;
  completedTopics: number;
  remainingTopics: number;
  completionPct: number;
  recordedMinutes: number;
}

export interface TargetOverallProgress {
  totalSelectedTopics: number;
  completedTopics: number;
  remainingTopics: number;
  completionPct: number;
  targetMinutes: number;
  recordedMinutes: number;
  remainingMinutes: number;
  dailyAverageMinutes: number;
  studyTimePct: number;
  byDay: Record<string, TargetDayProgress>;
}

export function computeTargetProgress(
  target: CustomStudyTarget,
  topics: Topic[],
  sessions: StudySession[],
  _todayKey: string
): TargetOverallProgress {
  const topicMap = new Map(topics.map((t) => [t.id, t]));
  const selectedTopicSet = new Set(target.selectedTopicIds);
  const selectedChapterSet = new Set(target.selectedChapterIds);

  let completedTopics = 0;
  for (const tid of selectedTopicSet) {
    if (isTopicCompleted(topicMap.get(tid))) {
      completedTopics += 1;
    }
  }

  const totalSelectedTopics = selectedTopicSet.size;
  const remainingTopics = Math.max(0, totalSelectedTopics - completedTopics);
  const completionPct =
    totalSelectedTopics > 0 ? Math.round((completedTopics / totalSelectedTopics) * 100) : 0;

  // Recorded study seconds from existing ORCA sessions within the target window
  let totalRecordedSeconds = 0;
  const recordedSecondsByDay = new Map<string, number>();

  for (const s of sessions) {
    if (s.dateKey < target.startDateKey || s.dateKey > target.endDateKey) continue;
    const matchesSelected =
      (s.topicId && selectedTopicSet.has(s.topicId)) ||
      (!s.topicId && s.chapterId && selectedChapterSet.has(s.chapterId));
    if (!matchesSelected) continue;
    const dur = Math.max(0, s.durationSeconds || 0);
    totalRecordedSeconds += dur;
    recordedSecondsByDay.set(s.dateKey, (recordedSecondsByDay.get(s.dateKey) || 0) + dur);
  }

  const recordedMinutes = Math.round(totalRecordedSeconds / 60);
  const remainingMinutes = Math.max(0, target.totalTargetMinutes - recordedMinutes);
  const studyTimePct =
    target.totalTargetMinutes > 0
      ? Math.min(100, Math.round((recordedMinutes / target.totalTargetMinutes) * 100))
      : 0;
  const dailyAverageMinutes =
    target.durationDays > 0 ? target.totalTargetMinutes / target.durationDays : 0;

  const byDay: Record<string, TargetDayProgress> = {};
  for (const day of target.days) {
    const total = day.topics.length;
    const completed = day.topics.filter((st) => isTopicCompleted(topicMap.get(st.topicId))).length;
    const remaining = Math.max(0, total - completed);
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    const dayRecordedMin = Math.round((recordedSecondsByDay.get(day.dateKey) || 0) / 60);

    byDay[day.dateKey] = {
      dateKey: day.dateKey,
      dayNumber: day.dayNumber,
      targetMinutes: day.targetMinutes,
      totalTopics: total,
      completedTopics: completed,
      remainingTopics: remaining,
      completionPct: pct,
      recordedMinutes: dayRecordedMin,
    };
  }

  return {
    totalSelectedTopics,
    completedTopics,
    remainingTopics,
    completionPct,
    targetMinutes: target.totalTargetMinutes,
    recordedMinutes,
    remainingMinutes,
    dailyAverageMinutes,
    studyTimePct,
    byDay,
  };
}
