import React, { useMemo, useRef, useState } from 'react';
import {
  History,
  Loader2,
  Paperclip,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { DecisionHistoryEntry } from '../types/or';
import { runSmartSearchMatch } from '../utils/aiClient';
import {
  formatHistoryResultSummary,
  formatHistoryTimestamp,
} from '../utils/decisionHistory';
import { formatPillarsBadge } from '../utils/domainGenerator';
import { COPY, formatNum, Lang } from '../utils/i18n';

interface DecisionHistorySidebarProps {
  lang: Lang;
  isOpen: boolean;
  onClose: () => void;
  entries: DecisionHistoryEntry[];
  activeEntryId: string | null;
  onNewDecision: () => void;
  onSelectEntry: (entry: DecisionHistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
}

export const DecisionHistorySidebar: React.FC<DecisionHistorySidebarProps> = ({
  lang,
  isOpen,
  onClose,
  entries,
  activeEntryId,
  onNewDecision,
  onSelectEntry,
  onDeleteEntry,
}) => {
  const t = COPY[lang];
  const isAr = lang === 'ar';

  const [searchQuery, setSearchQuery] = useState('');
  const [attachedMedia, setAttachedMedia] = useState<{
    name: string;
    data: string;
    mimeType: string;
  } | null>(null);
  const [searching, setSearching] = useState(false);
  const [matchScores, setMatchScores] = useState<Map<string, number> | null>(
    null
  );
  const [searchError, setSearchError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const displayedEntries = useMemo(() => {
    if (!matchScores) return entries;
    return [...entries].sort((a, b) => {
      const sa = matchScores.get(a.id) ?? -1;
      const sb = matchScores.get(b.id) ?? -1;
      return sb - sa;
    });
  }, [entries, matchScores]);

  if (!isOpen) return null;

  const handleAttachFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const resultStr = typeof reader.result === 'string' ? reader.result : '';
      const base64 = resultStr.includes(',')
        ? resultStr.split(',')[1]
        : resultStr;
      if (base64) {
        setAttachedMedia({
          name: file.name,
          data: base64,
          mimeType: file.type || 'application/octet-stream',
        });
        setSearchError(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setAttachedMedia(null);
    setMatchScores(null);
    setSearchError(null);
  };

  const handleSmartMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searching) return;
    if (!searchQuery.trim() && !attachedMedia) return;
    if (entries.length === 0) {
      setMatchScores(new Map());
      return;
    }

    setSearching(true);
    setSearchError(null);
    try {
      const candidates = entries.map((entry) => {
        const pillarsText = formatPillarsBadge(
          entry.model.pillars,
          entry.model.pillar,
          lang
        );
        const itemsText = entry.model.variables
          .map((v) => `${v.nameAr} ${v.nameEn} ${v.unitAr ?? ''} ${v.unitEn ?? ''}`)
          .join(' ');
        const rulesText = entry.model.constraints
          .map((c) => `${c.nameAr} ${c.nameEn}`)
          .join(' ');
        return {
          id: entry.id,
          text: `${entry.businessName} | ${pillarsText} | ${entry.titleAr} | ${entry.titleEn} | ${itemsText} | ${rulesText}`,
        };
      });

      const ranked = await runSmartSearchMatch({
        queryText: searchQuery.trim() || undefined,
        media: attachedMedia
          ? { data: attachedMedia.data, mimeType: attachedMedia.mimeType }
          : undefined,
        candidates,
      });

      const scoreMap = new Map<string, number>();
      ranked.forEach((m) => scoreMap.set(m.id, m.similarityPct));
      setMatchScores(scoreMap);
    } catch (err: unknown) {
      setSearchError(
        err instanceof Error ? err.message : 'Semantic match failed'
      );
    } finally {
      setSearching(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 lg:hidden bg-[#1C1917]/30 backdrop-blur-[1px] print:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        data-testid="decision-history-sidebar"
        aria-label={t.historyTitle}
        className="fixed inset-y-0 start-0 z-50 w-[92vw] max-w-sm bg-white border-e border-[#E5E2DC] shadow-xl lg:shadow-none lg:static lg:z-auto lg:w-72 lg:max-w-none lg:shrink-0 print:hidden"
      >
        <div className="flex flex-col h-full lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] bg-white">
          <div className="px-4 py-3.5 border-b border-[#E5E2DC] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <History
                className="w-4 h-4 text-[#1B4332] shrink-0"
                aria-hidden="true"
              />
              <h2 className="text-sm font-bold text-[#1C1917] truncate">
                {t.historyTitle}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق السجل' : 'Close History'}
              className="p-1.5 text-[#57534E] hover:text-[#1C1917] rounded-lg hover:bg-[#F7F6F2] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="p-3 border-b border-[#E5E2DC] space-y-2.5 shrink-0">
            <button
              type="button"
              data-testid="new-decision-btn"
              onClick={onNewDecision}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#C85A32] rounded-lg hover:bg-[#B34E29] active:scale-[0.98] transition-all duration-150 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.newDecisionBtn.replace(/^\+\s*/, '')}</span>
            </button>

            <form onSubmit={handleSmartMatch} className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  data-testid="smart-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.smartSearchPlaceholder}
                  aria-label={t.smartSearchPlaceholder}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[#F7F6F2] border border-[#E5E2DC] rounded-lg text-[#1C1917] placeholder:text-[#57534E]/70 focus:outline-none focus:border-[#1B4332]"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,audio/*"
                  onChange={handleAttachFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label={t.smartSearchAttachAria}
                  className={`p-1.5 rounded-lg border transition-colors shrink-0 cursor-pointer ${
                    attachedMedia
                      ? 'bg-[#1B4332]/10 border-[#1B4332] text-[#1B4332]'
                      : 'bg-[#F7F6F2] border-[#E5E2DC] text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="submit"
                  data-testid="smart-search-submit"
                  disabled={searching || (!searchQuery.trim() && !attachedMedia)}
                  aria-label={t.smartSearchBtn}
                  className="p-1.5 text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] disabled:opacity-50 shrink-0 cursor-pointer"
                >
                  {searching ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Search className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>

              {(attachedMedia || matchScores) && (
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#57534E]">
                  <span className="truncate">
                    {attachedMedia ? attachedMedia.name : ''}
                  </span>
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="text-[#C85A32] font-semibold hover:underline cursor-pointer shrink-0"
                  >
                    {t.smartSearchClear}
                  </button>
                </div>
              )}

              {searchError && (
                <p
                  data-testid="smart-search-error"
                  className="text-[11px] font-medium text-[#B91C1C]"
                >
                  {searchError}
                </p>
              )}
            </form>
          </div>

          <div
            data-testid="history-entries-list"
            className="flex-1 overflow-y-auto p-3 space-y-2"
          >
            {displayedEntries.length === 0 ? (
              <div
                data-testid="history-empty-state"
                className="px-3 py-8 text-center text-xs font-medium text-[#57534E]"
              >
                {t.historyEmpty}
              </div>
            ) : (
              displayedEntries.map((entry) => {
                const isActive = entry.id === activeEntryId;
                const summaryText = formatHistoryResultSummary(entry, lang);
                const timestampText = formatHistoryTimestamp(
                  entry.timestampIso,
                  lang
                );
                const isInfeasible =
                  entry.status === 'infeasible' || entry.status === 'unbounded';
                const similarityPct = matchScores?.get(entry.id);

                return (
                  <div
                    key={entry.id}
                    data-testid={`history-entry-${entry.id}`}
                    className={`group rounded-xl border transition-all duration-150 flex items-start justify-between gap-2 p-3 ${
                      isActive
                        ? 'border-[#1B4332] bg-[#1B4332]/[0.05]'
                        : 'border-[#E5E2DC] bg-[#F7F6F2] hover:border-[#1B4332]/50 hover:bg-white'
                    }`}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectEntry(entry)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectEntry(entry);
                        }
                      }}
                      className="flex-1 min-w-0 text-start cursor-pointer focus:outline-none"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="text-xs font-bold text-[#1C1917] truncate">
                          {entry.businessName}
                        </div>
                        {similarityPct !== undefined && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold text-[#1B4332] bg-[#1B4332]/10 rounded shrink-0 tabular-nums">
                            {t.smartSearchMatchLabel}{' '}
                            {formatNum(similarityPct, lang, 0)}
                            {isAr ? '٪' : '%'}
                          </span>
                        )}
                      </div>
                      <div
                        className={`mt-1 text-xs font-semibold tabular-nums truncate ${
                          isInfeasible ? 'text-[#B91C1C]' : 'text-[#1B4332]'
                        }`}
                      >
                        {summaryText}
                      </div>
                      {timestampText && (
                        <div className="mt-1 text-[11px] text-[#57534E] tabular-nums">
                          {timestampText}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      data-testid={`delete-history-${entry.id}`}
                      aria-label={
                        isAr
                          ? `حذف ${entry.businessName}`
                          : `Delete ${entry.businessName}`
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteEntry(entry.id);
                      }}
                      className="p-1.5 text-[#57534E] hover:text-[#B91C1C] rounded-md hover:bg-white transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>
    </>
  );
};
