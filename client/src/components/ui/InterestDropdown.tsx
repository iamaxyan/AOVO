import { useState, useRef, useEffect } from 'react';
import { SUGGESTED_INTERESTS } from '../../types';

interface InterestDropdownProps {
  selectedInterests: string[];
  onChange: (interests: string[]) => void;
  label?: string;
  placeholder?: string;
  helperText?: string;
}

export function InterestDropdown({
  selectedInterests,
  onChange,
  label = 'Interests',
  placeholder = 'Select your interests...',
  helperText,
}: InterestDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [customTag, setCustomTag] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  // Close on outside click (ignore clicks on outer/window scrollbars)
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (event.clientX >= document.documentElement.clientWidth) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        typeof target.getBoundingClientRect === 'function' &&
        target.clientWidth > 0 &&
        event.clientX >= target.getBoundingClientRect().left + target.clientWidth
      ) {
        return;
      }
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleInterest = (tag: string) => {
    if (selectedInterests.includes(tag)) {
      onChange(selectedInterests.filter((t) => t !== tag));
    } else {
      onChange([...selectedInterests, tag]);
    }
  };

  const removeInterest = (e: React.MouseEvent, tag: string) => {
    e.stopPropagation();
    onChange(selectedInterests.filter((t) => t !== tag));
  };

  const addCustomTag = () => {
    const trimmed = customTag.trim().toLowerCase().replace(/^#/, '');
    if (trimmed && !selectedInterests.includes(trimmed)) {
      onChange([...selectedInterests, trimmed]);
      setCustomTag('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustomTag();
    }
  };

  const filteredSuggestions = SUGGESTED_INTERESTS.filter((tag) =>
    tag.toLowerCase().includes(searchQuery.toLowerCase().trim())
  );

  return (
    <div className="space-y-1.5" ref={containerRef}>
      {/* Label and Selected Counter */}
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wide">
          {label}
        </label>
        {selectedInterests.length > 0 && (
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            {selectedInterests.length} selected
          </span>
        )}
      </div>

      {/* Trigger Box */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className={`w-full min-h-[46px] px-3.5 py-2 rounded-xl text-left bg-white border transition-all flex items-center justify-between gap-2 shadow-sm cursor-pointer ${
            isOpen
              ? 'border-emerald-600 ring-2 ring-emerald-600/15'
              : 'border-slate-200 hover:border-slate-300'
          }`}
          aria-expanded={isOpen}
        >
          {/* Selected Pills or Placeholder */}
          <div className="flex-1 flex flex-wrap gap-1.5 items-center py-0.5 max-h-24 overflow-y-auto custom-scrollbar">
            {selectedInterests.length === 0 ? (
              <span className="text-sm text-slate-400 select-none font-normal">
                {placeholder}
              </span>
            ) : (
              selectedInterests.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 animate-scale-in"
                >
                  #{tag}
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => removeInterest(e, tag)}
                    onKeyDown={(e) => e.key === 'Enter' && removeInterest(e as unknown as React.MouseEvent, tag)}
                    className="hover:text-emerald-950 hover:bg-emerald-200 rounded p-0.5 transition-colors cursor-pointer"
                    title={`Remove ${tag}`}
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </span>
                </span>
              ))
            )}
          </div>

          {/* Down Arrow / Chevron */}
          <div className="flex items-center gap-1 pl-1 text-slate-400 shrink-0">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              className={`transform transition-transform duration-200 ${
                isOpen ? 'rotate-180 text-emerald-600' : 'rotate-0'
              }`}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </div>
        </button>

        {/* Dropdown Menu Panel */}
        {isOpen && (
          <div className="relative z-50 w-full mt-2 p-3.5 bg-white border border-slate-200 rounded-2xl shadow-xl animate-fade-in-down flex flex-col gap-2.5 max-h-[min(52vh,310px)]">
            {/* Search & Custom Tag Input */}
            <div className="space-y-2 shrink-0">
              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search popular topics…"
                  className="w-full pl-8 pr-3 py-2 rounded-xl text-xs bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 focus:bg-white transition-all shadow-sm"
                />
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  className="absolute left-3 top-2.5 text-slate-400"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </div>

              {/* Add Custom Tag Bar */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customTag}
                  onChange={(e) => setCustomTag(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Add custom topic (e.g. design, anime)"
                  className="flex-1 px-3 py-1.5 rounded-xl text-xs bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 focus:bg-white transition-all shadow-sm"
                />
                <button
                  type="button"
                  onClick={addCustomTag}
                  disabled={!customTag.trim()}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 transition-all cursor-pointer shadow-sm"
                >
                  + Add
                </button>
              </div>
            </div>

            {/* Suggested Tags Grid */}
            <div className="flex flex-col gap-1.5 min-h-0 flex-1">
              <div className="flex items-center justify-between text-xs text-slate-500 font-semibold shrink-0">
                <span>Suggested Topics</span>
                {selectedInterests.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onChange([])}
                    className="text-emerald-600 hover:text-emerald-700 font-bold cursor-pointer"
                  >
                    Clear all
                  </button>
                )}
              </div>

              <div className="max-h-32 flex-1 min-h-0 overflow-y-scroll pr-2 flex flex-wrap gap-1.5 content-start custom-scrollbar">
                {filteredSuggestions.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">
                    No matching tags found. You can add it using the custom box above.
                  </p>
                ) : (
                  filteredSuggestions.map((tag) => {
                    const isSelected = selectedInterests.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleInterest(tag)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
                            : 'bg-slate-50 text-slate-700 border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50'
                        }`}
                      >
                        {isSelected && (
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        )}
                        #{tag}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Done button */}
            <div className="pt-2 border-t border-slate-100 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-4 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition-all cursor-pointer shadow-sm"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>

      {helperText && (
        <p className="text-xs text-slate-500">{helperText}</p>
      )}
    </div>
  );
}
