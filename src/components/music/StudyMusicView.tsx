import React, { useEffect, useMemo, useState } from 'react';
import {
  ExternalLink,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Radio,
  Waves,
} from 'lucide-react';
import {
  STUDY_MUSIC_CATEGORIES,
  STUDY_MUSIC_TRACKS,
  StudyMusicTrack,
} from '../../constants/studyMusic';
import {
  createInitialStudyMusicState,
  loadStudyMusicState,
  saveStudyMusicState,
} from '../../services/storage';
import { StudyMusicCategoryId, StudyMusicState } from '../../types/study';
import { ambientAudio } from '../../utils/ambientAudio';

export const StudyMusicView: React.FC = () => {
  const [state, setState] = useState<StudyMusicState>(() => createInitialStudyMusicState());
  const [loading, setLoading] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    let active = true;
    loadStudyMusicState()
      .then((loaded) => {
        if (!active) return;
        setState(loaded);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      ambientAudio.stop();
    };
  }, []);

  const persist = (next: StudyMusicState) => {
    setState(next);
    void saveStudyMusicState(next);
  };

  const categoryTracks = useMemo(
    () => STUDY_MUSIC_TRACKS.filter((t) => t.category === state.selectedCategory),
    [state.selectedCategory]
  );

  const currentTrack: StudyMusicTrack = useMemo(() => {
    return (
      STUDY_MUSIC_TRACKS.find((t) => t.id === state.selectedTrackId) ||
      categoryTracks[0] ||
      STUDY_MUSIC_TRACKS[0]
    );
  }, [state.selectedTrackId, categoryTracks]);

  const activeCategoryMeta =
    STUDY_MUSIC_CATEGORIES.find((c) => c.id === state.selectedCategory) ||
    STUDY_MUSIC_CATEGORIES[0];

  // Keep Web Audio engine volume & mute synced
  useEffect(() => {
    ambientAudio.setVolume(state.volume);
    ambientAudio.setMuted(state.muted);
  }, [state.volume, state.muted]);

  const playTrack = (track: StudyMusicTrack) => {
    persist({
      ...state,
      selectedCategory: track.category,
      selectedTrackId: track.id,
      updatedAt: new Date().toISOString(),
    });
    if (track.sourceType === 'ambient' && track.ambientPreset) {
      ambientAudio.play(track.ambientPreset, state.volume, state.muted);
      setIsPlaying(true);
    } else {
      ambientAudio.stop();
      setIsPlaying(true);
    }
  };

  const handleTogglePlay = () => {
    if (currentTrack.sourceType === 'ambient' && currentTrack.ambientPreset) {
      if (isPlaying) {
        ambientAudio.stop();
        setIsPlaying(false);
      } else {
        ambientAudio.play(currentTrack.ambientPreset, state.volume, state.muted);
        setIsPlaying(true);
      }
    } else {
      setIsPlaying((prev) => !prev);
    }
  };

  const handleSelectCategory = (catId: StudyMusicCategoryId) => {
    const first = STUDY_MUSIC_TRACKS.find((t) => t.category === catId);
    ambientAudio.stop();
    setIsPlaying(false);
    persist({
      ...state,
      selectedCategory: catId,
      selectedTrackId: first?.id || state.selectedTrackId,
      updatedAt: new Date().toISOString(),
    });
  };

  const handlePrev = () => {
    const idx = categoryTracks.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = idx <= 0 ? categoryTracks.length - 1 : idx - 1;
    const target = categoryTracks[prevIdx];
    if (target) playTrack(target);
  };

  const handleNext = () => {
    const idx = categoryTracks.findIndex((t) => t.id === currentTrack.id);
    const nextIdx = idx < 0 || idx >= categoryTracks.length - 1 ? 0 : idx + 1;
    const target = categoryTracks[nextIdx];
    if (target) playTrack(target);
  };

  const handleVolumeChange = (val: number) => {
    const clamped = Math.max(0, Math.min(100, val));
    ambientAudio.setVolume(clamped);
    persist({
      ...state,
      volume: clamped,
      muted: clamped === 0 ? true : false,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleMute = () => {
    const nextMuted = !state.muted;
    ambientAudio.setMuted(nextMuted);
    persist({
      ...state,
      muted: nextMuted,
      updatedAt: new Date().toISOString(),
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-[280px] items-center justify-center rounded-3xl border border-[#22302B] bg-[#0D1311]">
        <p className="text-sm text-[#98A6A2]">Loading Study Music...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div>
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B4D580]">
          <Music className="h-3.5 w-3.5" />
          <span>Independent Audio Space</span>
        </div>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F3F6F4] sm:text-3xl">
          Study Music
        </h1>
        <p className="mt-1 text-sm text-[#98A6A2]">
          Seven curated focus categories with offline Web Audio soundscapes and official YouTube study streams.
        </p>
      </div>

      {/* 7 Required Category Pills */}
      <div className="flex flex-wrap gap-2">
        {STUDY_MUSIC_CATEGORIES.map((cat) => {
          const isSelected = state.selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCategory(cat.id)}
              className={`rounded-2xl px-4 py-2.5 text-xs font-semibold transition-colors ${
                isSelected
                  ? 'bg-[#B4D580] text-[#000000]'
                  : 'border border-[#22302B] bg-[#0D1311] text-[#D8E2DE] hover:border-[#B4D580]/50'
              }`}
            >
              {cat.title}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Active Player Panel */}
        <div className="xl:col-span-7">
          <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2E33] px-2.5 py-1 text-[11px] font-semibold text-[#B4D580]">
                  {currentTrack.sourceType === 'ambient' ? (
                    <Waves className="h-3 w-3" />
                  ) : (
                    <Radio className="h-3 w-3" />
                  )}
                  {activeCategoryMeta.title}
                </span>
                <h2 className="mt-3 text-xl font-bold text-[#F3F6F4]">{currentTrack.title}</h2>
                <p className="mt-1 text-sm text-[#98A6A2]">
                  {currentTrack.artist} · {currentTrack.style} · {currentTrack.durationLabel}
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  isPlaying
                    ? 'bg-[#B4D580] text-[#000000]'
                    : 'bg-[#17221F] text-[#98A6A2]'
                }`}
              >
                {isPlaying ? 'Playing' : 'Paused'}
              </span>
            </div>

            {/* Visual Area / Official YouTube Stream */}
            <div className="mt-5 overflow-hidden rounded-2xl border border-[#22302B] bg-[#000000]">
              {currentTrack.sourceType === 'youtube' && currentTrack.youtubeId ? (
                <div>
                  <div className="aspect-video w-full">
                    {isPlaying ? (
                      <iframe
                        key={currentTrack.youtubeId}
                        src={`https://www.youtube.com/embed/${currentTrack.youtubeId}?autoplay=1&rel=0&modestbranding=1`}
                        title={currentTrack.title}
                        className="h-full w-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center bg-[#090F0E] p-6 text-center">
                        <Radio className="h-10 w-10 text-[#B4D580]" />
                        <p className="mt-3 text-sm font-medium text-[#E5ECE9]">
                          Official YouTube stream ready
                        </p>
                        <button
                          type="button"
                          onClick={handleTogglePlay}
                          className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#B4D580] px-5 py-2.5 text-xs font-bold text-[#000000]"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Load & Play Stream
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 bg-[#0D1311] px-4 py-2.5 text-xs text-[#98A6A2]">
                    <span>Audio controlled via stream player if restricted in your region.</span>
                    <a
                      href={`https://www.youtube.com/watch?v=${currentTrack.youtubeId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#B4D580] hover:underline"
                    >
                      Open on YouTube <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center bg-gradient-to-br from-[#0B2E33] via-[#091517] to-[#000000] px-6 py-12 text-center">
                  <div className="flex items-end gap-1.5" aria-hidden="true">
                    {[18, 34, 24, 42, 30, 48, 22, 36, 26, 40, 20].map((h, i) => (
                      <div
                        key={i}
                        className={`w-2 rounded-full bg-[#B4D580] transition-all duration-300 ${
                          isPlaying ? 'opacity-90' : 'opacity-30'
                        }`}
                        style={{ height: isPlaying ? h : Math.max(8, h * 0.35) }}
                      />
                    ))}
                  </div>
                  <p className="mt-5 text-xs font-medium text-[#D8E2DE]">
                    {isPlaying
                      ? 'Synthesizing live copyright-free ambient audio offline'
                      : 'Press Play for instant, distraction-free ambient audio'}
                  </p>
                </div>
              )}
            </div>

            {/* Playback & Volume Controls */}
            <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center justify-center gap-2 sm:justify-start">
                <button
                  type="button"
                  onClick={handlePrev}
                  aria-label="Previous track"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[#22302B] bg-[#141D1A] text-[#F3F6F4] hover:border-[#B4D580]/60"
                >
                  <SkipBack className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="flex h-13 w-13 items-center justify-center rounded-full bg-[#B4D580] text-[#000000] transition-transform hover:scale-105"
                >
                  {isPlaying ? (
                    <Pause className="h-5 w-5 fill-current" />
                  ) : (
                    <Play className="ml-0.5 h-5 w-5 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  aria-label="Next track"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[#22302B] bg-[#141D1A] text-[#F3F6F4] hover:border-[#B4D580]/60"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={state.muted ? 'Unmute' : 'Mute'}
                  className="rounded-xl border border-[#22302B] bg-[#141D1A] p-2.5 text-[#E5ECE9] hover:border-[#B4D580]/60"
                >
                  {state.muted || state.volume === 0 ? (
                    <VolumeX className="h-4 w-4 text-[#98A6A2]" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-[#B4D580]" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={state.muted ? 0 : state.volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="Volume"
                  className="w-32 accent-[#B4D580] sm:w-40"
                />
                <span className="w-9 text-right text-xs font-semibold tabular-nums text-[#98A6A2]">
                  {state.muted ? 0 : state.volume}%
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Category Track List */}
        <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-6 xl:col-span-5">
          <h3 className="text-base font-bold text-[#F3F6F4]">{activeCategoryMeta.title}</h3>
          <p className="mt-1 text-xs leading-relaxed text-[#98A6A2]">
            {activeCategoryMeta.subtitle}
          </p>

          <div className="mt-4 space-y-2.5">
            {categoryTracks.map((track) => {
              const isCurrent = currentTrack.id === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => playTrack(track)}
                  className={`flex w-full items-center gap-3.5 rounded-2xl border p-4 text-left transition-colors ${
                    isCurrent
                      ? 'border-[#B4D580] bg-[#0B2E33]/70'
                      : 'border-[#22302B] bg-[#141D1A] hover:border-[#3A4F48]'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      isCurrent && isPlaying
                        ? 'bg-[#B4D580] text-[#000000]'
                        : 'bg-[#0D1311] text-[#B4D580]'
                    }`}
                  >
                    {isCurrent && isPlaying ? (
                      <Pause className="h-4 w-4 fill-current" />
                    ) : (
                      <Play className="ml-0.5 h-4 w-4 fill-current" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-[#F3F6F4]">
                      {track.title}
                    </div>
                    <div className="mt-0.5 text-xs text-[#98A6A2]">
                      {track.artist} · {track.style}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#0D1311] px-2.5 py-0.5 text-[10px] font-medium text-[#98A6A2]">
                    {track.sourceType === 'ambient' ? 'Offline' : 'Stream'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
