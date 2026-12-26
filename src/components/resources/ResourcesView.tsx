import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  Plus,
  Search,
  Trash2,
  Video,
  X,
  Youtube,
} from 'lucide-react';
import { HSC_SUBJECTS, SUBJECT_MAP } from '../../constants/subjects';
import { useStudy } from '../../context/StudyContext';
import { StudyResource, SubjectId } from '../../types/study';
import { TagMultiSelector } from '../chapter/KeepSectionToolbar';
import { formatIsoShort } from '../../utils/time';
import { StudyTubeSection } from './StudyTubeSection';

interface ResourcesViewProps {
  onOpenChapter: (chapterId: string) => void;
}

export const ResourcesView: React.FC<ResourcesViewProps> = ({
  onOpenChapter,
}) => {
  const {
    chapters,
    studyResources,
    customTags,
    addStudyResource,
    deleteStudyResource,
    requestConfirm,
    addToast,
  } = useStudy();

  const [sectionTab, setSectionTab] = useState<'library' | 'study_tube'>('library');
  const [search, setSearch] = useState('');
  const [filterSubject, setFilterSubject] = useState<SubjectId | 'all'>('all');
  const [filterType, setFilterType] = useState<StudyResource['resourceType'] | 'all'>('all');
  const [showForm, setShowForm] = useState(false);

  const [subjectId, setSubjectId] = useState<SubjectId>('physics');
  const [chapterId, setChapterId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [resourceType, setResourceType] =
    useState<StudyResource['resourceType']>('book_reference');
  const [urlOrReference, setUrlOrReference] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);

  const subjectChapters = useMemo(
    () => chapters.filter((c) => c.subjectId === subjectId),
    [chapters, subjectId]
  );

  const chapterMap = useMemo(
    () => new Map(chapters.map((c) => [c.id, c])),
    [chapters]
  );

  const filteredResources = useMemo(() => {
    const q = search.trim().toLowerCase();
    return studyResources.filter((r) => {
      if (filterSubject !== 'all' && r.subjectId !== filterSubject) return false;
      if (filterType !== 'all' && r.resourceType !== filterType) return false;
      if (q) {
        const hay = `${r.title} ${r.urlOrReference} ${r.description} ${r.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filterSubject, filterType, search, studyResources]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !urlOrReference.trim()) return;
    const linkedCh = chapterId ? chapterMap.get(chapterId) : null;
    await addStudyResource({
      subjectId: linkedCh ? linkedCh.subjectId : subjectId,
      paperKey: linkedCh ? linkedCh.paperKey : SUBJECT_MAP[subjectId].papers[0].key,
      chapterId: linkedCh ? linkedCh.id : null,
      title: title.trim(),
      resourceType,
      urlOrReference: urlOrReference.trim(),
      description: description.trim(),
      tags,
    });
    setTitle('');
    setUrlOrReference('');
    setDescription('');
    setTags([]);
    setShowForm(false);
    addToast({ title: 'Study resource added', tone: 'success' });
  };

  const iconForType = (t: StudyResource['resourceType']) => {
    switch (t) {
      case 'link':
        return <Link2 className="w-4 h-4 text-[#22C55E]" />;
      case 'video':
        return <Video className="w-4 h-4 text-sky-400" />;
      case 'book_reference':
        return <BookOpen className="w-4 h-4 text-amber-400" />;
      case 'note':
        return <FileText className="w-4 h-4 text-slate-400" />;
    }
  };

  const isSafeHttpUrl = (val: string) => /^https?:\/\//i.test(val.trim());

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#B4D580]">
            Study Materials & Video
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#F3F6F4] sm:text-3xl">
            Resources
          </h1>
          <p className="mt-1 text-sm text-[#98A6A2]">
            Manage textbook references, links, and embedded YouTube study videos via Study Tube.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex rounded-2xl border border-[#22302B] bg-[#0D1311] p-1">
            <button
              type="button"
              onClick={() => setSectionTab('library')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                sectionTab === 'library'
                  ? 'bg-[#B4D580] text-[#000000]'
                  : 'text-[#98A6A2] hover:text-[#F3F6F4]'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              Resource Library
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('study_tube')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                sectionTab === 'study_tube'
                  ? 'bg-[#B4D580] text-[#000000]'
                  : 'text-[#98A6A2] hover:text-[#F3F6F4]'
              }`}
            >
              <Youtube className="h-3.5 w-3.5" />
              Study Tube
            </button>
          </div>
          {sectionTab === 'library' && (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-2xl bg-[#B4D580] px-4 py-2.5 text-xs font-bold text-[#000000] transition-opacity hover:opacity-90"
            >
              {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {showForm ? 'Close' : 'Add Resource'}
            </button>
          )}
        </div>
      </div>

      {sectionTab === 'study_tube' ? (
        <StudyTubeSection />
      ) : (
        <>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved textbooks, links, or tags..."
            className="w-full rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
          />
        </div>
        <select
          aria-label="Filter by subject"
          value={filterSubject}
          onChange={(e) => setFilterSubject(e.target.value as SubjectId | 'all')}
          className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
        >
          <option value="all">All Subjects</option>
          {HSC_SUBJECTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.englishName}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by resource type"
          value={filterType}
          onChange={(e) =>
            setFilterType(e.target.value as StudyResource['resourceType'] | 'all')
          }
          className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-xs text-slate-900 dark:text-[#F1F5F9]"
        >
          <option value="all">All Types</option>
          <option value="book_reference">Book Reference</option>
          <option value="link">Web Link</option>
          <option value="video">Lecture Video</option>
          <option value="note">Reference Note</option>
        </select>
      </div>

      {/* Add Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#22C55E]/50 bg-white dark:bg-[#142337] p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Add Personal Study Resource
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Subject
              </label>
              <select
                value={subjectId}
                onChange={(e) => {
                  setSubjectId(e.target.value as SubjectId);
                  setChapterId('');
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
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Chapter (Optional)
              </label>
              <select
                value={chapterId}
                onChange={(e) => setChapterId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
              >
                <option value="">General Subject Resource</option>
                {subjectChapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Resource Type
              </label>
              <select
                value={resourceType}
                onChange={(e) =>
                  setResourceType(e.target.value as StudyResource['resourceType'])
                }
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
              >
                <option value="book_reference">Book Reference</option>
                <option value="link">Web Link</option>
                <option value="video">Lecture Video</option>
                <option value="note">Reference Note</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Tapan Sir Physics — Vector Worked Examples"
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
                URL or Book / Page Reference
              </label>
              <input
                type="text"
                required
                value={urlOrReference}
                onChange={(e) => setUrlOrReference(e.target.value)}
                placeholder="https://... or Chapter 2, Pages 48–62"
                className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-[#94A3B8] mb-1">
              Notes / Description (Optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Key chapters, formulas, or timestamps inside this resource..."
              className="w-full rounded-lg border border-slate-300 dark:border-[#1E3148] bg-slate-50 dark:bg-[#080D14] px-3 py-2 text-sm text-slate-900 dark:text-[#F1F5F9]"
            />
          </div>

          <TagMultiSelector
            selectedTags={tags}
            customTags={customTags}
            onChange={setTags}
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-[#1E3148] text-slate-600 dark:text-[#94A3B8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg text-xs font-semibold bg-[#22C55E] hover:bg-[#16A34A] text-[#080D14]"
            >
              Save Resource
            </button>
          </div>
        </form>
      )}

      {/* List */}
      {filteredResources.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3148] p-12 text-center">
          <FolderOpen className="w-8 h-8 mx-auto text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
            No Study Resources Saved Yet
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#94A3B8] max-w-md mx-auto">
            Add your own textbook page markers, study links, or video references. Zero external links are pre-filled automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredResources.map((res) => {
            const ch = res.chapterId ? chapterMap.get(res.chapterId) : null;
            const isUrl = isSafeHttpUrl(res.urlOrReference);
            return (
              <div
                key={res.id}
                className="rounded-xl border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#142337] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-[#080D14] shrink-0">
                      {iconForType(res.resourceType)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs text-slate-500 dark:text-[#94A3B8]">
                        <span className="font-medium text-slate-700 dark:text-[#F1F5F9]">
                          {SUBJECT_MAP[res.subjectId]?.englishName}
                        </span>
                        {ch && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <button
                              type="button"
                              onClick={() => onOpenChapter(ch.id)}
                              className="hover:text-[#22C55E]"
                            >
                              {ch.title}
                            </button>
                          </>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9] truncate mt-0.5">
                        {res.title}
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      requestConfirm({
                        title: 'Delete Resource?',
                        message: `Remove "${res.title}" from your library?`,
                        confirmLabel: 'Delete',
                        destructive: true,
                        onConfirm: () => deleteStudyResource(res.id),
                      })
                    }
                    aria-label="Delete resource"
                    className="p-1.5 rounded text-slate-400 hover:text-rose-500 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {isUrl ? (
                  <a
                    href={res.urlOrReference}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-[#22C55E] hover:underline break-all"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    {res.urlOrReference}
                  </a>
                ) : (
                  <p className="text-xs font-mono text-slate-700 dark:text-[#86D6A5] bg-slate-50 dark:bg-[#080D14] rounded px-2.5 py-1.5">
                    {res.urlOrReference}
                  </p>
                )}

                {res.description && (
                  <p className="text-xs text-slate-600 dark:text-[#94A3B8] leading-relaxed">
                    {res.description}
                  </p>
                )}

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                  <span>{res.tags.length > 0 ? res.tags.join(', ') : 'No tags'}</span>
                  <span>Updated {formatIsoShort(res.updatedAt)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}
    </div>
  );
};
