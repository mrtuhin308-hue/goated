import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  History,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FIXED_EXAMS } from '../../constants/fixedExams';
import { FixedExamAttemptRecord } from '../../types/study';
import { formatDurationCompact } from '../../utils/time';

interface ExamHistoryAnalyticsProps {
  attempts: FixedExamAttemptRecord[];
}

export const ExamHistoryAnalytics: React.FC<ExamHistoryAnalyticsProps> = ({ attempts }) => {
  const [filterExamId, setFilterExamId] = useState<string>('all');

  const sortedChronological = useMemo(
    () => [...attempts].sort((a, b) => a.completedAt.localeCompare(b.completedAt)),
    [attempts]
  );

  const sortedNewest = useMemo(
    () => [...attempts].sort((a, b) => b.completedAt.localeCompare(a.completedAt)),
    [attempts]
  );

  const filteredHistory = useMemo(() => {
    if (filterExamId === 'all') return sortedNewest;
    return sortedNewest.filter((a) => a.examId === filterExamId);
  }, [sortedNewest, filterExamId]);

  const summary = useMemo(() => {
    if (attempts.length === 0) {
      return {
        distinctExamsCompleted: 0,
        totalAttempts: 0,
        averagePct: 0,
        bestAttempt: null as FixedExamAttemptRecord | null,
      };
    }
    const distinctIds = new Set(attempts.map((a) => a.examId));
    const avg = attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length;
    const best = attempts.reduce((prev, cur) => (cur.percentage > prev.percentage ? cur : prev));
    return {
      distinctExamsCompleted: distinctIds.size,
      totalAttempts: attempts.length,
      averagePct: avg,
      bestAttempt: best,
    };
  }, [attempts]);

  // Performance over time chart data (real saved results only)
  const overTimeData = useMemo(() => {
    return sortedChronological.map((a, idx) => ({
      index: `#${idx + 1}`,
      exam: a.examName,
      percentage: Number(a.percentage.toFixed(1)),
      date: new Date(a.completedAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      }),
    }));
  }, [sortedChronological]);

  // Exam-wise comparison: best vs most recent percentage + attempts count
  const examWiseSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        examId: string;
        examName: string;
        attempts: FixedExamAttemptRecord[];
      }
    >();
    for (const a of sortedChronological) {
      const existing = map.get(a.examId);
      if (existing) {
        existing.attempts.push(a);
      } else {
        map.set(a.examId, { examId: a.examId, examName: a.examName, attempts: [a] });
      }
    }
    return Array.from(map.values()).map((entry) => {
      const best = Math.max(...entry.attempts.map((x) => x.percentage));
      const latest = entry.attempts[entry.attempts.length - 1].percentage;
      const avg =
        entry.attempts.reduce((sum, x) => sum + x.percentage, 0) / entry.attempts.length;
      return {
        examId: entry.examId,
        examName: entry.examName,
        shortName:
          entry.examName.length > 16 ? `${entry.examName.slice(0, 15)}…` : entry.examName,
        count: entry.attempts.length,
        best: Number(best.toFixed(1)),
        latest: Number(latest.toFixed(1)),
        avg: Number(avg.toFixed(1)),
      };
    });
  }, [sortedChronological]);

  // MCQ vs Written component performance across real saved attempts
  const componentSummary = useMemo(() => {
    let mcqObt = 0;
    let mcqMax = 0;
    let writtenObt = 0;
    let writtenMax = 0;

    for (const a of attempts) {
      for (const comp of a.components) {
        const key = comp.id.toLowerCase();
        if (key.includes('mcq')) {
          mcqObt += comp.obtainedMarks;
          mcqMax += comp.maxMarks;
        } else if (key.includes('written') || key.includes('cq') || key.includes('composition')) {
          writtenObt += comp.obtainedMarks;
          writtenMax += comp.maxMarks;
        }
      }
    }

    const rows: Array<{ name: string; percentage: number; obtained: number; max: number }> = [];
    if (mcqMax > 0) {
      rows.push({
        name: 'MCQ Components',
        percentage: Number(((mcqObt / mcqMax) * 100).toFixed(1)),
        obtained: mcqObt,
        max: mcqMax,
      });
    }
    if (writtenMax > 0) {
      rows.push({
        name: 'Written / CQ Components',
        percentage: Number(((writtenObt / writtenMax) * 100).toFixed(1)),
        obtained: writtenObt,
        max: writtenMax,
      });
    }
    return rows;
  }, [attempts]);

  // Same-exam attempt comparison when a specific exam is filtered and has >= 2 attempts
  const selectedExamComparisonData = useMemo(() => {
    if (filterExamId === 'all') return [];
    const list = sortedChronological.filter((a) => a.examId === filterExamId);
    if (list.length < 2) return [];
    return list.map((a, idx) => ({
      attempt: `Attempt ${idx + 1}`,
      percentage: Number(a.percentage.toFixed(1)),
      obtained: a.obtainedMarks,
      max: a.maxMarks,
    }));
  }, [filterExamId, sortedChronological]);

  const distinctAttemptedExams = useMemo(() => {
    const ids = new Set(attempts.map((a) => a.examId));
    return FIXED_EXAMS.filter((e) => ids.has(e.id));
  }, [attempts]);

  if (attempts.length === 0) {
    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center rounded-3xl border border-dashed border-[#22302B] bg-[#0D1311] p-10 text-center">
        <BarChart3 className="h-11 w-11 text-[#5B6B66]" />
        <h3 className="mt-4 text-base font-bold text-[#F3F6F4]">No Exam Results Yet</h3>
        <p className="mt-1.5 max-w-md text-sm text-[#98A6A2]">
          Results, attempt history, and real performance analytics will appear here after you complete an examination and enter your obtained marks.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Performance Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#98A6A2]">
            <span>Exams Completed</span>
            <CheckCircle2 className="h-4 w-4 text-[#B4D580]" />
          </div>
          <div className="mt-2 text-3xl font-extrabold tabular-nums text-[#F3F6F4]">
            {summary.distinctExamsCompleted}
          </div>
          <p className="mt-1 text-[11px] text-[#6F807B]">Distinct exam formats</p>
        </div>

        <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#98A6A2]">
            <span>Total Attempts</span>
            <History className="h-4 w-4 text-[#B4D580]" />
          </div>
          <div className="mt-2 text-3xl font-extrabold tabular-nums text-[#F3F6F4]">
            {summary.totalAttempts}
          </div>
          <p className="mt-1 text-[11px] text-[#6F807B]">Saved independently</p>
        </div>

        <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#98A6A2]">
            <span>Average Score</span>
            <TrendingUp className="h-4 w-4 text-[#B4D580]" />
          </div>
          <div className="mt-2 text-3xl font-extrabold tabular-nums text-[#B4D580]">
            {summary.averagePct.toFixed(1)}%
          </div>
          <p className="mt-1 text-[11px] text-[#6F807B]">Across all attempts</p>
        </div>

        <div className="rounded-3xl bg-[#B4D580] p-5 text-[#000000]">
          <div className="flex items-center justify-between text-xs font-bold text-[#000000]/75">
            <span>Best Result</span>
            <Award className="h-4 w-4" />
          </div>
          <div className="mt-2 text-3xl font-extrabold tabular-nums">
            {summary.bestAttempt ? `${summary.bestAttempt.percentage.toFixed(1)}%` : '—'}
          </div>
          <p className="mt-1 truncate text-[11px] font-semibold text-[#000000]/75">
            {summary.bestAttempt?.examName || ''}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Performance Over Time */}
        <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-6">
          <h3 className="text-base font-bold text-[#F3F6F4]">Performance Over Time</h3>
          <p className="mt-0.5 text-xs text-[#98A6A2]">Percentage across every saved attempt</p>
          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={overTimeData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1D2824" />
                <XAxis dataKey="index" stroke="#8C9C97" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#8C9C97" fontSize={11} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B0F0E',
                    borderColor: '#22302B',
                    borderRadius: 12,
                    color: '#F3F6F4',
                    fontSize: 12,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="percentage"
                  name="Score %"
                  stroke="#B4D580"
                  strokeWidth={2.5}
                  dot={{ fill: '#B4D580', r: 4 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Exam-wise Best vs Recent */}
        <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-6">
          <h3 className="text-base font-bold text-[#F3F6F4]">Exam-wise Best vs Most Recent</h3>
          <p className="mt-0.5 text-xs text-[#98A6A2]">
            Comparison of highest and latest saved score per exam
          </p>
          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={examWiseSummary}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1D2824" />
                <XAxis dataKey="shortName" stroke="#8C9C97" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#8C9C97" fontSize={11} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B0F0E',
                    borderColor: '#22302B',
                    borderRadius: 12,
                    color: '#F3F6F4',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="best" name="Best %" fill="#B4D580" radius={[6, 6, 0, 0]} />
                <Bar dataKey="latest" name="Latest %" fill="#3A747A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Component-wise MCQ vs Written Performance */}
      {componentSummary.length > 0 && (
        <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-6">
          <h3 className="text-base font-bold text-[#F3F6F4]">
            MCQ vs Written / CQ Component Performance
          </h3>
          <p className="mt-0.5 text-xs text-[#98A6A2]">
            Calculated directly from component marks entered across your saved attempts
          </p>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {componentSummary.map((row) => (
              <div key={row.name} className="rounded-2xl border border-[#1E2B27] bg-[#111816] p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-[#F3F6F4]">{row.name}</span>
                  <span className="font-bold tabular-nums text-[#B4D580]">{row.percentage}%</span>
                </div>
                <div className="mt-2 orca-hatch-track h-2 w-full overflow-hidden rounded-full">
                  <div
                    className="h-full rounded-full bg-[#B4D580]"
                    style={{ width: `${row.percentage}%` }}
                  />
                </div>
                <div className="mt-2 text-xs tabular-nums text-[#98A6A2]">
                  {row.obtained} / {row.max} total marks
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Attempt History Table + Same-Exam Comparison */}
      <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#F3F6F4]">
              Saved Attempt History ({filteredHistory.length})
            </h3>
            <p className="text-xs text-[#98A6A2]">
              Every attempt is stored separately so older results are never overwritten
            </p>
          </div>

          <select
            value={filterExamId}
            onChange={(e) => setFilterExamId(e.target.value)}
            aria-label="Filter results by exam"
            className="rounded-2xl border border-[#22302B] bg-[#141D1A] px-3.5 py-2 text-xs font-medium text-[#F3F6F4] focus:border-[#B4D580] focus:outline-none"
          >
            <option value="all">All Examinations ({attempts.length})</option>
            {distinctAttemptedExams.map((exam) => (
              <option key={exam.id} value={exam.id}>
                {exam.name} ({attempts.filter((a) => a.examId === exam.id).length})
              </option>
            ))}
          </select>
        </div>

        {/* Same-exam comparison bar chart when >= 2 attempts */}
        {selectedExamComparisonData.length >= 2 && (
          <div className="mb-6 rounded-2xl border border-[#1E2B27] bg-[#090D0C] p-4">
            <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#B4D580]">
              Attempt-by-Attempt Comparison
            </h4>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={selectedExamComparisonData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1D2824" />
                  <XAxis dataKey="attempt" stroke="#8C9C97" fontSize={11} />
                  <YAxis domain={[0, 100]} stroke="#8C9C97" fontSize={11} unit="%" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0B0F0E',
                      borderColor: '#22302B',
                      borderRadius: 12,
                      color: '#F3F6F4',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="percentage" name="Score %" fill="#B4D580" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {filteredHistory.map((att) => (
            <div
              key={att.id}
              className="rounded-2xl border border-[#22302B] bg-[#111816] p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-[#F3F6F4]">{att.examName}</h4>
                    <span className="rounded-full bg-[#0B2E33] px-2.5 py-0.5 text-[10px] font-semibold text-[#B4D580]">
                      {att.formatLabel}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        att.completionStatus === 'time_up'
                          ? 'bg-amber-500/15 text-amber-300'
                          : att.completionStatus === 'ended_early'
                            ? 'bg-[#1D2824] text-[#D0E4A8]'
                            : 'bg-[#B4D580]/15 text-[#B4D580]'
                      }`}
                    >
                      {att.completionStatus === 'time_up'
                        ? 'Time Up'
                        : att.completionStatus === 'ended_early'
                          ? 'Finished Early'
                          : 'Completed'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#98A6A2]">
                    <span>
                      {new Date(att.completedAt).toLocaleString(undefined, {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      Fixed {att.durationMinutes} min · Took {formatDurationCompact(att.elapsedSeconds)}
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xl font-extrabold tabular-nums text-[#B4D580]">
                    {att.percentage.toFixed(1)}%
                  </div>
                  <div className="text-xs font-semibold tabular-nums text-[#F3F6F4]">
                    {att.obtainedMarks} / {att.maxMarks}
                  </div>
                </div>
              </div>

              {att.components.length > 1 && (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-[#1D2824] pt-3">
                  {att.components.map((comp) => (
                    <span
                      key={comp.id}
                      className="rounded-xl bg-[#0D1311] px-3 py-1 text-xs tabular-nums text-[#D8E2DE]"
                    >
                      {comp.label}:{' '}
                      <strong className="text-[#B4D580]">
                        {comp.obtainedMarks} / {comp.maxMarks}
                      </strong>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
