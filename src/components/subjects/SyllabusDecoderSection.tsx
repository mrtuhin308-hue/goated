import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ListChecks,
} from 'lucide-react';
import {
  SYLLABUS_DECODER_ALL_SERIALS,
  SYLLABUS_DECODER_GROUPS,
  SYLLABUS_DECODER_TOTAL_SERIALS,
  SyllabusDecoderGroupId,
} from '../../constants/syllabusDecoder';
import {
  createInitialSyllabusDecoderState,
  loadSyllabusDecoderState,
  saveSyllabusDecoderState,
} from '../../services/storage';
import { SyllabusDecoderState } from '../../types/study';
import { useStudy } from '../../context/StudyContext';

export const SyllabusDecoderSection: React.FC = () => {
  const { addToast } = useStudy();
  const [state, setState] = useState<SyllabusDecoderState>(() =>
    createInitialSyllabusDecoderState()
  );
  const [loading, setLoading] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [collapsedGroups, setCollapsedGroups] = useState<
    Partial<Record<SyllabusDecoderGroupId, boolean>>
  >({});

  useEffect(() => {
    let active = true;
    loadSyllabusDecoderState()
      .then((loaded) => {
        if (!active) return;
        setState(loaded);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setSaveError(
          err instanceof Error ? err.message : 'Failed to load Syllabus Decoder progress.'
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const persistState = async (next: SyllabusDecoderState) => {
    setState(next);
    setSaveError(null);
    try {
      await saveSyllabusDecoderState(next);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to save Syllabus Decoder progress.';
      setSaveError(msg);
      addToast({ title: msg, tone: 'error' });
    }
  };

  const handleToggleSerial = async (code: string) => {
    const isCurrentlyDone = Boolean(state.completedSerials[code]);
    const nextCompleted = { ...state.completedSerials };
    const nextCompletedAt = { ...state.completedAt };

    if (isCurrentlyDone) {
      delete nextCompleted[code];
      delete nextCompletedAt[code];
    } else {
      nextCompleted[code] = true;
      nextCompletedAt[code] = new Date().toISOString();
    }

    await persistState({
      ...state,
      completedSerials: nextCompleted,
      completedAt: nextCompletedAt,
      updatedAt: new Date().toISOString(),
    });
  };

  const toggleGroupCollapse = (groupId: SyllabusDecoderGroupId) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const allCollapsed = SYLLABUS_DECODER_GROUPS.every((g) => collapsedGroups[g.id]);

  const setAllGroupsCollapsed = (collapsed: boolean) => {
    const next: Partial<Record<SyllabusDecoderGroupId, boolean>> = {};
    for (const g of SYLLABUS_DECODER_GROUPS) next[g.id] = collapsed;
    setCollapsedGroups(next);
  };

  const overallStats = useMemo(() => {
    const completed = SYLLABUS_DECODER_ALL_SERIALS.reduce(
      (sum, s) => sum + (state.completedSerials[s.code] ? 1 : 0),
      0
    );
    const total = SYLLABUS_DECODER_TOTAL_SERIALS; // always 50
    const remaining = Math.max(0, total - completed);
    const percentage = total > 0 ? (completed / total) * 100 : 0;
    return { total, completed, remaining, percentage };
  }, [state.completedSerials]);

  if (loading) {
    return (
      <div className="flex min-h-[260px] items-center justify-center rounded-3xl border border-[#22302B] bg-[#0D1311]">
        <p className="text-sm text-[#98A6A2]">Loading Syllabus Decoder...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {saveError && (
        <div className="rounded-2xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {saveError}
        </div>
      )}

      {/* Overall Syllabus Decoder Progress Card */}
      <div className="rounded-3xl bg-[#B4D580] p-6 text-[#000000] sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#000000]/70">
              <ListChecks className="h-4 w-4" />
              <span>HSC চ্যাপ্টার পড়ার সিরিয়াল · C1 to B50</span>
            </div>
            <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Syllabus Decoder
            </h2>
            <p className="mt-1 text-sm font-medium text-[#000000]/80">
              Follow the exact sequence from C1 to B50. Check each serial only after completing all items inside it.
            </p>
            <div className="mt-4 orca-hatch-track-light h-2.5 w-full overflow-hidden rounded-full">
              <div
                className="h-full rounded-full bg-[#000000] transition-all duration-300"
                style={{ width: `${overallStats.percentage}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:shrink-0">
            <div className="rounded-2xl bg-[#000000]/10 px-4 py-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#000000]/70">
                Total Serials
              </div>
              <div className="mt-0.5 text-2xl font-extrabold tabular-nums">
                {overallStats.total}
              </div>
            </div>
            <div className="rounded-2xl bg-[#000000]/10 px-4 py-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#000000]/70">
                Completed
              </div>
              <div className="mt-0.5 text-2xl font-extrabold tabular-nums">
                {overallStats.completed}
              </div>
            </div>
            <div className="rounded-2xl bg-[#000000]/10 px-4 py-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#000000]/70">
                Remaining
              </div>
              <div className="mt-0.5 text-2xl font-extrabold tabular-nums">
                {overallStats.remaining}
              </div>
            </div>
            <div className="rounded-2xl bg-[#000000] px-4 py-3 text-[#B4D580]">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#B4D580]/75">
                Progress
              </div>
              <div className="mt-0.5 text-2xl font-extrabold tabular-nums">
                {overallStats.percentage.toFixed(0)}%
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Group Summary Grid & Controls */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="grid w-full grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {SYLLABUS_DECODER_GROUPS.map((group) => {
              const done = group.serials.reduce(
                (sum, s) => sum + (state.completedSerials[s.code] ? 1 : 0),
                0
              );
              const total = group.serials.length;
              const pct = total > 0 ? (done / total) * 100 : 0;
              return (
                <a
                  key={group.id}
                  href={`#sd-group-${group.id}`}
                  className="rounded-2xl border border-[#22302B] bg-[#0D1311] p-3.5 transition-colors hover:border-[#B4D580]/55"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-xs font-bold text-[#F3F6F4]">
                      {group.title}
                    </span>
                    <span className="text-[10px] font-semibold tabular-nums text-[#B4D580]">
                      {pct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] font-medium text-[#6F807B]">
                    {group.rangeLabel} · {done}/{total}
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#1C2824]">
                    <div
                      className="h-full rounded-full bg-[#B4D580] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </a>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setAllGroupsCollapsed(!allCollapsed)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#22302B] bg-[#0D1311] px-3.5 py-1.5 text-xs font-medium text-[#A9B7B2] hover:border-[#B4D580]/50 hover:text-[#F3F6F4]"
          >
            {allCollapsed ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" /> Expand All Groups
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5" /> Collapse All Groups
              </>
            )}
          </button>
        </div>
      </div>

      {/* All 5 Groups in Exact PDF Order */}
      <div className="space-y-5">
        {SYLLABUS_DECODER_GROUPS.map((group) => {
          const total = group.serials.length;
          const completed = group.serials.reduce(
            (sum, s) => sum + (state.completedSerials[s.code] ? 1 : 0),
            0
          );
          const remaining = total - completed;
          const pct = total > 0 ? (completed / total) * 100 : 0;
          const isCollapsed = Boolean(collapsedGroups[group.id]);

          return (
            <section
              key={group.id}
              id={`sd-group-${group.id}`}
              className="overflow-hidden rounded-3xl border border-[#22302B] bg-[#0D1311]"
            >
              {/* Group Header */}
              <button
                type="button"
                onClick={() => toggleGroupCollapse(group.id)}
                className="flex w-full flex-col gap-3 px-5 py-5 text-left transition-colors hover:bg-[#111816] sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#0B2E33] text-xs font-bold text-[#B4D580]">
                    {group.order}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[#F3F6F4] sm:text-lg">
                        {group.title}
                      </h3>
                      <span className="rounded-full bg-[#16201D] px-2.5 py-0.5 text-[11px] font-semibold text-[#B4D580]">
                        {group.rangeLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs tabular-nums text-[#98A6A2]">
                      {completed} completed · {remaining} remaining · {total} serials
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 sm:min-w-[220px] sm:justify-end">
                  <div className="flex-1 sm:max-w-[140px]">
                    <div className="orca-hatch-track h-2 w-full overflow-hidden rounded-full">
                      <div
                        className="h-full rounded-full bg-[#B4D580] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  <span className="w-12 text-right text-sm font-bold tabular-nums text-[#B4D580]">
                    {pct.toFixed(0)}%
                  </span>
                  {isCollapsed ? (
                    <ChevronDown className="h-4.5 w-4.5 shrink-0 text-[#98A6A2]" />
                  ) : (
                    <ChevronUp className="h-4.5 w-4.5 shrink-0 text-[#98A6A2]" />
                  )}
                </div>
              </button>

              {/* Serial Cards inside Group */}
              {!isCollapsed && (
                <div className="space-y-2.5 border-t border-[#1D2824] bg-[#080C0B] p-4 sm:p-5">
                  {group.serials.map((serial) => {
                    const isDone = Boolean(state.completedSerials[serial.code]);
                    return (
                      <div
                        key={serial.code}
                        className={`flex items-start gap-3.5 rounded-2xl border p-4 transition-colors sm:gap-4 ${
                          isDone
                            ? 'border-[#B4D580]/50 bg-[#0B2E33]/35'
                            : 'border-[#22302B] bg-[#0D1311] hover:border-[#364942]'
                        }`}
                      >
                        {/* Prominent Serial Code Badge */}
                        <div
                          className={`flex h-11 min-w-[54px] shrink-0 items-center justify-center rounded-xl px-2 font-mono text-sm font-extrabold tracking-tight ${
                            isDone
                              ? 'bg-[#B4D580] text-[#000000]'
                              : 'bg-[#0B2E33] text-[#B4D580] ring-1 ring-[#B4D580]/25'
                          }`}
                        >
                          {serial.code}
                        </div>

                        {/* Preserved Exact Item List */}
                        <div className="min-w-0 flex-1">
                          <div className="mb-1.5 flex flex-wrap items-center gap-2">
                            {isDone ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#B4D580]/15 px-2 py-0.5 text-[10px] font-semibold text-[#B4D580]">
                                <CheckCircle2 className="h-3 w-3" /> Completed
                              </span>
                            ) : (
                              <span className="rounded-full bg-[#16201D] px-2 py-0.5 text-[10px] font-medium text-[#8C9C97]">
                                Incomplete
                              </span>
                            )}
                            <span className="text-[11px] text-[#6F807B]">
                              {serial.items.length} item{serial.items.length === 1 ? '' : 's'}
                            </span>
                          </div>

                          {serial.numbered ? (
                            <ol className="space-y-1 text-sm leading-relaxed">
                              {serial.items.map((itemText, idx) => (
                                <li
                                  key={`${serial.code}_${idx}`}
                                  className={`flex items-start gap-2 ${
                                    isDone ? 'text-[#C6D5CF]' : 'text-[#F0F5F3]'
                                  }`}
                                >
                                  <span className="mt-0.5 w-4 shrink-0 font-mono text-xs font-semibold text-[#B4D580]">
                                    {idx + 1}.
                                  </span>
                                  <span>{itemText}</span>
                                </li>
                              ))}
                            </ol>
                          ) : (
                            <ul className="space-y-1 text-sm leading-relaxed">
                              {serial.items.map((itemText, idx) => (
                                <li
                                  key={`${serial.code}_${idx}`}
                                  className={`flex items-start gap-2 ${
                                    isDone ? 'text-[#C6D5CF]' : 'text-[#F0F5F3]'
                                  }`}
                                >
                                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B4D580]" />
                                  <span>{itemText}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        {/* Single Serial Completion Checkbox */}
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={isDone}
                          aria-label={`Mark serial ${serial.code} as ${
                            isDone ? 'incomplete' : 'completed'
                          }`}
                          onClick={() => handleToggleSerial(serial.code)}
                          className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 transition-all ${
                            isDone
                              ? 'border-[#B4D580] bg-[#B4D580] text-[#000000]'
                              : 'border-[#3E524B] bg-[#141D1A] text-transparent hover:border-[#B4D580]'
                          }`}
                        >
                          <Check className="h-4.5 w-4.5 stroke-[3]" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Honest PDF source note */}
      <p className="rounded-2xl border border-[#1E2B27] bg-[#0D1311] px-4 py-3 text-xs leading-relaxed text-[#8C9C97]">
        Source: <span className="font-semibold text-[#D8E2DE]">HSC_Chapter_Serial.pdf</span> (all 50
        serials C1–B50 preserved verbatim). Progress is stored independently in IndexedDB using
        stable serial IDs.
      </p>
    </div>
  );
};
