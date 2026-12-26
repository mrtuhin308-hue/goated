import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Play,
  Plus,
  Trash2,
  Youtube,
} from 'lucide-react';
import { HSC_SUBJECTS, SUBJECT_MAP } from '../../constants/subjects';
import {
  createInitialStudyTubeState,
  loadStudyTubeState,
  saveStudyTubeState,
} from '../../services/storage';
import { StudyTubeState, StudyTubeVideo, SubjectId } from '../../types/study';
import { extractYouTubeVideoId } from '../../utils/localDate';
import { useStudy } from '../../context/StudyContext';

export const StudyTubeSection: React.FC = () => {
  const { addToast, requestConfirm } = useStudy();
  const [state, setState] = useState<StudyTubeState>(() => createInitialStudyTubeState());
  const [loading, setLoading] = useState(true);

  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [subjectInput, setSubjectInput] = useState<SubjectId | ''>('');
  const [filterSubject, setFilterSubject] = useState<SubjectId | 'all'>('all');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadStudyTubeState()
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
    };
  }, []);

  const persist = async (next: StudyTubeState) => {
    setState(next);
    await saveStudyTubeState(next);
  };

  const activeVideo = useMemo(() => {
    if (!state.activeVideoId) return state.videos[0] || null;
    return state.videos.find((v) => v.id === state.activeVideoId) || state.videos[0] || null;
  }, [state.activeVideoId, state.videos]);

  const filteredVideos = useMemo(() => {
    if (filterSubject === 'all') return state.videos;
    return state.videos.filter((v) => v.subjectId === filterSubject);
  }, [state.videos, filterSubject]);

  const handleAddVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    const ytId = extractYouTubeVideoId(urlInput);
    if (!ytId) {
      setError('Please enter a valid YouTube URL (watch, youtu.be, embed, shorts, or live).');
      return;
    }

    setError(null);
    const nowIso = new Date().toISOString();
    const canonicalUrl = `https://www.youtube.com/watch?v=${ytId}`;
    const video: StudyTubeVideo = {
      id: `yt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      youtubeId: ytId,
      originalUrl: canonicalUrl,
      title: titleInput.trim() || `YouTube Study Video (${ytId})`,
      subjectId: subjectInput || null,
      addedAt: nowIso,
    };

    const next: StudyTubeState = {
      ...state,
      videos: [video, ...state.videos],
      activeVideoId: video.id,
      updatedAt: nowIso,
    };

    try {
      await persist(next);
      setUrlInput('');
      setTitleInput('');
      setSubjectInput('');
      addToast({ title: 'Video added to Study Tube.', tone: 'success' });
    } catch (err) {
      addToast({ title: err instanceof Error ? err.message : 'Failed to save video.', tone: 'error' });
    }
  };

  const handleSelectVideo = async (id: string) => {
    await persist({ ...state, activeVideoId: id, updatedAt: new Date().toISOString() });
  };

  const handleDeleteVideo = (video: StudyTubeVideo) => {
    requestConfirm({
      title: 'Remove video from Study Tube?',
      message: `Remove "${video.title}" from your saved Study Tube list?`,
      confirmLabel: 'Remove',
      destructive: true,
      onConfirm: async () => {
        const remaining = state.videos.filter((v) => v.id !== video.id);
        await persist({
          ...state,
          videos: remaining,
          activeVideoId:
            state.activeVideoId === video.id ? remaining[0]?.id || null : state.activeVideoId,
          updatedAt: new Date().toISOString(),
        });
        addToast({ title: 'Video removed.', tone: 'info' });
      },
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-[240px] items-center justify-center rounded-3xl border border-[#22302B] bg-[#0D1311]">
        <p className="text-sm text-[#98A6A2]">Loading Study Tube...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Add Video Form */}
      <form
        onSubmit={handleAddVideo}
        className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5 sm:p-6"
      >
        <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#F3F6F4]">
          <Youtube className="h-4 w-4 text-[#B4D580]" />
          <span>Add YouTube Study Video</span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Paste YouTube URL (e.g., https://youtu.be/...)"
            className="rounded-2xl border border-[#22302B] bg-[#141D1A] px-3.5 py-2.5 text-sm text-[#F3F6F4] placeholder-[#5B6B66] focus:border-[#B4D580] focus:outline-none md:col-span-5"
          />
          <input
            type="text"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            placeholder="Video title (optional)"
            className="rounded-2xl border border-[#22302B] bg-[#141D1A] px-3.5 py-2.5 text-sm text-[#F3F6F4] placeholder-[#5B6B66] focus:border-[#B4D580] focus:outline-none md:col-span-3"
          />
          <select
            value={subjectInput}
            onChange={(e) => setSubjectInput(e.target.value as SubjectId | '')}
            className="rounded-2xl border border-[#22302B] bg-[#141D1A] px-3 py-2.5 text-sm text-[#F3F6F4] focus:border-[#B4D580] focus:outline-none md:col-span-2"
          >
            <option value="">All Subjects</option>
            {HSC_SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.englishName}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#B4D580] px-4 py-2.5 text-sm font-bold text-[#000000] transition-opacity hover:opacity-90 md:col-span-2"
          >
            <Plus className="h-4 w-4" />
            Save
          </button>
        </div>
        {error && (
          <p className="mt-2.5 flex items-center gap-1.5 text-xs text-red-300">
            <AlertCircle className="h-3.5 w-3.5" />
            {error}
          </p>
        )}
      </form>

      {/* Player + Saved List */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8">
          {activeVideo ? (
            <div className="overflow-hidden rounded-3xl border border-[#22302B] bg-[#0D1311]">
              <div className="relative aspect-video w-full bg-[#000000]">
                <iframe
                  key={activeVideo.youtubeId}
                  src={`https://www.youtube.com/embed/${activeVideo.youtubeId}?rel=0&modestbranding=1`}
                  title={activeVideo.title}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {activeVideo.subjectId && (
                      <span className="rounded-full bg-[#0B2E33] px-2.5 py-0.5 text-[10px] font-semibold text-[#B4D580]">
                        {SUBJECT_MAP[activeVideo.subjectId]?.englishName || activeVideo.subjectId}
                      </span>
                    )}
                    <span className="text-[11px] text-[#6F807B]">
                      If embedding is disabled by the owner, open directly on YouTube.
                    </span>
                  </div>
                  <h3 className="mt-1 truncate text-base font-bold text-[#F3F6F4]">
                    {activeVideo.title}
                  </h3>
                </div>
                <a
                  href={activeVideo.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl border border-[#B4D580]/50 bg-[#0B2E33] px-4 py-2 text-xs font-semibold text-[#B4D580] transition-colors hover:bg-[#B4D580] hover:text-[#000000]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open on YouTube
                </a>
              </div>
            </div>
          ) : (
            <div className="flex aspect-video flex-col items-center justify-center rounded-3xl border border-dashed border-[#22302B] bg-[#0D1311] p-8 text-center">
              <Youtube className="h-12 w-12 text-[#5B6B66]" />
              <h3 className="mt-3 text-base font-semibold text-[#F3F6F4]">
                No Study Tube videos saved yet
              </h3>
              <p className="mt-1 max-w-sm text-xs text-[#98A6A2]">
                Paste any YouTube lecture URL above to watch it inside ORCA with full playback controls and save it for later.
              </p>
            </div>
          )}
        </div>

        {/* Saved Videos Queue */}
        <div className="rounded-3xl border border-[#22302B] bg-[#0D1311] p-5 xl:col-span-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#F3F6F4]">
              Saved Videos ({filteredVideos.length})
            </h3>
            <select
              value={filterSubject}
              onChange={(e) => setFilterSubject(e.target.value as SubjectId | 'all')}
              className="rounded-xl border border-[#22302B] bg-[#141D1A] px-2.5 py-1 text-xs text-[#E5ECE9] focus:border-[#B4D580] focus:outline-none"
            >
              <option value="all">All</option>
              {HSC_SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.englishName}
                </option>
              ))}
            </select>
          </div>

          <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {filteredVideos.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#6F807B]">No matching saved videos.</p>
            ) : (
              filteredVideos.map((video) => {
                const isActive = activeVideo?.id === video.id;
                return (
                  <div
                    key={video.id}
                    className={`flex items-center gap-2.5 rounded-2xl border p-3 transition-colors ${
                      isActive
                        ? 'border-[#B4D580] bg-[#0B2E33]/65'
                        : 'border-[#22302B] bg-[#141D1A] hover:border-[#3A4F48]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectVideo(video.id)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          isActive
                            ? 'bg-[#B4D580] text-[#000000]'
                            : 'bg-[#0D1311] text-[#B4D580]'
                        }`}
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-[#F3F6F4]">
                          {video.title}
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#98A6A2]">
                          {video.subjectId
                            ? SUBJECT_MAP[video.subjectId]?.englishName
                            : 'General'}{' '}
                          · {video.youtubeId}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteVideo(video)}
                      aria-label="Remove saved video"
                      className="rounded-lg p-1.5 text-[#6F807B] hover:bg-red-500/15 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
