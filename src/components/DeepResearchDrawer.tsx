import React, { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  Globe,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { pollDeepResearch, startDeepResearch } from '../utils/aiClient';
import { COPY, Lang } from '../utils/i18n';
import { ParsedResearchInteraction } from '../utils/researchParser';

interface DeepResearchDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Lang;
  businessName: string;
  pillarsLabel: string;
}

export const DeepResearchDrawer: React.FC<DeepResearchDrawerProps> = ({
  isOpen,
  onClose,
  lang,
  businessName,
  pillarsLabel,
}) => {
  const t = COPY[lang];
  const isAr = lang === 'ar';

  const buildDefaultPrompt = () =>
    isAr
      ? `ابحث عن متوسط أسعار السوق، تكاليف التشغيل والعمالة والتوصيل، وأهم التحديات الحالية لنشاط "${businessName}" في مصر في مجالات (${pillarsLabel}).`
      : `Research current market prices, operating, staffing, and delivery cost benchmarks for a "${businessName}" business focusing on (${pillarsLabel}).`;

  const [query, setQuery] = useState(buildDefaultPrompt);
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [researchData, setResearchData] =
    useState<ParsedResearchInteraction | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isOpen && !running && !researchData) {
      setQuery(buildDefaultPrompt());
      setErrorMsg(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, businessName, pillarsLabel, lang]);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  const schedulePoll = (interactionId: string) => {
    stopPolling();
    pollTimerRef.current = window.setTimeout(async () => {
      if (!mountedRef.current) return;
      try {
        const snapshot = await pollDeepResearch(interactionId);
        if (!mountedRef.current) return;
        setResearchData(snapshot);
        if (snapshot.status === 'completed') {
          setRunning(false);
          return;
        }
        if (snapshot.status === 'failed' || snapshot.status === 'cancelled') {
          setRunning(false);
          setErrorMsg(snapshot.errorMessage || 'Research failed');
          return;
        }
        schedulePoll(interactionId);
      } catch (err: unknown) {
        if (!mountedRef.current) return;
        setRunning(false);
        setErrorMsg(
          err instanceof Error ? err.message : 'Failed to fetch progress'
        );
      }
    }, 4000);
  };

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (running) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setErrorMsg(t.deepResearchEmptyError);
      return;
    }

    stopPolling();
    setErrorMsg(null);
    setResearchData(null);
    setRunning(true);

    try {
      const started = await startDeepResearch(trimmed);
      if (!mountedRef.current) return;
      setResearchData({
        id: started.interactionId,
        status: started.status,
        reportText: '',
        progressSteps: [],
        citations: [],
      });
      if (started.status === 'completed') {
        const finalSnap = await pollDeepResearch(started.interactionId);
        if (mountedRef.current) {
          setResearchData(finalSnap);
          setRunning(false);
        }
      } else {
        schedulePoll(started.interactionId);
      }
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      setRunning(false);
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to start Deep Research'
      );
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="deep-research-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex justify-end bg-[#1C1917]/30 backdrop-blur-[1px] print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t.deepResearchTitle}
        >
          <motion.div
            key="deep-research-panel"
            initial={{ x: isAr ? '-100%' : '100%' }}
            animate={{ x: 0 }}
            exit={{ x: isAr ? '-100%' : '100%' }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="w-[92vw] sm:w-full max-w-xl bg-white h-full border-s border-[#E5E2DC] flex flex-col shadow-xl"
          >
            <div className="px-5 py-4 border-b border-[#E5E2DC] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#1B4332] text-white flex items-center justify-center shrink-0">
                  <Globe className="w-4 h-4" aria-hidden="true" />
                </div>
                <h2 className="text-sm font-bold text-[#1C1917] truncate">
                  {t.deepResearchTitle}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={isAr ? 'إغلاق البحث' : 'Close Research'}
                className="p-2 text-[#57534E] hover:text-[#1C1917] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-[#F7F6F2]/50">
              <form
                onSubmit={handleStart}
                className="bg-white border border-[#E5E2DC] rounded-xl p-4 space-y-3"
              >
                <label
                  htmlFor="deep-research-query"
                  className="block text-xs font-semibold text-[#1C1917]"
                >
                  {t.deepResearchQueryLabel}
                </label>
                <textarea
                  id="deep-research-query"
                  data-testid="deep-research-query"
                  rows={3}
                  disabled={running}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7F6F2] border border-[#E5E2DC] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#1B4332] disabled:opacity-60 leading-relaxed"
                />
                <div className="flex items-center justify-end">
                  <button
                    type="submit"
                    data-testid="run-deep-research-btn"
                    disabled={running}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] disabled:opacity-65 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {running ? (
                      <>
                        <Loader2
                          className="w-4 h-4 animate-spin"
                          aria-hidden="true"
                        />
                        <span>{t.deepResearchRunning}</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4" aria-hidden="true" />
                        <span>{t.deepResearchRunBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {errorMsg && (
                <div
                  data-testid="deep-research-error"
                  role="alert"
                  className="bg-white border border-[#B91C1C]/30 text-[#B91C1C] rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold"
                >
                  {errorMsg}
                </div>
              )}

              {researchData && researchData.progressSteps.length > 0 && (
                <div
                  data-testid="deep-research-steps"
                  className="bg-white border border-[#E5E2DC] rounded-xl p-4 space-y-2.5"
                >
                  <div className="text-xs font-bold text-[#1B4332]">
                    {t.deepResearchStepsTitle}
                  </div>
                  <ul className="space-y-2">
                    {researchData.progressSteps.slice(-8).map((step) => (
                      <li
                        key={step.id}
                        className="text-xs text-[#57534E] bg-[#F7F6F2] border border-[#E5E2DC] rounded-lg px-3 py-2 flex items-start gap-2"
                      >
                        <Search
                          className="w-3.5 h-3.5 text-[#1B4332] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span className="leading-relaxed break-words">
                          {step.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {researchData && researchData.reportText && (
                <div
                  data-testid="deep-research-report"
                  className="bg-white border border-[#E5E2DC] rounded-xl p-5 space-y-3"
                >
                  <div className="text-xs font-bold text-[#1B4332]">
                    {t.deepResearchFindingsTitle}
                  </div>
                  <div className="text-sm text-[#1C1917] whitespace-pre-line leading-relaxed">
                    {researchData.reportText}
                  </div>
                </div>
              )}

              {researchData && researchData.citations.length > 0 && (
                <div
                  data-testid="deep-research-citations"
                  className="bg-white border border-[#E5E2DC] rounded-xl p-4 space-y-2.5"
                >
                  <div className="text-xs font-bold text-[#1B4332]">
                    {t.deepResearchCitationsTitle}
                  </div>
                  <div className="space-y-1.5">
                    {researchData.citations.map((c) => (
                      <a
                        key={c.url}
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 text-xs font-medium text-[#1B4332] bg-[#F7F6F2] border border-[#E5E2DC] rounded-lg px-3 py-2 hover:border-[#1B4332] transition-colors"
                      >
                        <span className="truncate">{c.title}</span>
                        <ExternalLink
                          className="w-3.5 h-3.5 shrink-0"
                          aria-hidden="true"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
