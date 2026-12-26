import React from 'react';
import { Archive, Search, Tag } from 'lucide-react';
import { CustomTag } from '../../types/study';

interface KeepSectionToolbarProps {
  search: string;
  onSearchChange: (val: string) => void;
  selectedTag: string;
  onSelectTag: (tag: string) => void;
  showArchived: boolean;
  onToggleArchived: () => void;
  archivedCount: number;
  customTags: CustomTag[];
  placeholder?: string;
}

export const KeepSectionToolbar: React.FC<KeepSectionToolbarProps> = ({
  search,
  onSearchChange,
  selectedTag,
  onSelectTag,
  showArchived,
  onToggleArchived,
  archivedCount,
  customTags,
  placeholder = 'Search cards...',
}) => {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <div className="relative flex-1 min-w-[200px]">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#0D1724] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-[#F1F5F9] placeholder:text-slate-400 focus:outline-none focus:border-[#22C55E]"
        />
      </div>

      {customTags.length > 0 && (
        <div className="flex items-center gap-1.5">
          <Tag className="w-3.5 h-3.5 text-slate-400" />
          <select
            aria-label="Filter by tag"
            value={selectedTag}
            onChange={(e) => onSelectTag(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#0D1724] px-2.5 py-1.5 text-xs text-slate-700 dark:text-[#F1F5F9] focus:outline-none focus:border-[#22C55E]"
          >
            <option value="">All Tags</option>
            {customTags.map((t) => (
              <option key={t.id} value={t.name}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <button
        type="button"
        onClick={onToggleArchived}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
          showArchived
            ? 'border-[#22C55E] bg-[#22C55E]/10 text-[#22C55E]'
            : 'border-slate-200 dark:border-[#1E3148] bg-white dark:bg-[#0D1724] text-slate-600 dark:text-[#94A3B8]'
        }`}
      >
        <Archive className="w-3.5 h-3.5" />
        Archived ({archivedCount})
      </button>
    </div>
  );
};

export const TagMultiSelector: React.FC<{
  selectedTags: string[];
  customTags: CustomTag[];
  onChange: (next: string[]) => void;
}> = ({ selectedTags, customTags, onChange }) => {
  if (customTags.length === 0) return null;
  const toggle = (name: string) => {
    if (selectedTags.includes(name)) {
      onChange(selectedTags.filter((t) => t !== name));
    } else {
      onChange([...selectedTags, name]);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      <span className="text-[11px] text-slate-500 dark:text-[#94A3B8] mr-1">Tags:</span>
      {customTags.map((tag) => {
        const active = selectedTags.includes(tag.name);
        return (
          <button
            key={tag.id}
            type="button"
            onClick={() => toggle(tag.name)}
            className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-colors ${
              active
                ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#22C55E]'
                : 'border-slate-200 dark:border-[#1E3148] text-slate-500 dark:text-[#94A3B8] hover:border-[#22C55E]/50'
            }`}
          >
            {tag.name}
          </button>
        );
      })}
    </div>
  );
};
