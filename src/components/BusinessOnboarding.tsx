import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  Factory,
  Languages,
  Loader2,
  PackageCheck,
  Scale,
  Truck,
} from 'lucide-react';
import { motion } from 'motion/react';
import { DecisionPillarId } from '../types/or';
import { DECISION_PILLARS } from '../utils/domainGenerator';
import { COPY, Lang } from '../utils/i18n';

interface BusinessOnboardingProps {
  lang: Lang;
  onToggleLang: () => void;
  initialBusinessName?: string;
  initialPillars?: DecisionPillarId[];
  isGenerating?: boolean;
  onSubmitOnboarding: (
    businessName: string,
    pillars: DecisionPillarId[]
  ) => void | Promise<void>;
  canCancel?: boolean;
  onCancel?: () => void;
}

const PILLAR_ICONS: Record<
  DecisionPillarId,
  React.ComponentType<{ className?: string }>
> = {
  inventory: PackageCheck,
  production: Factory,
  logistics: Truck,
  scheduling: CalendarClock,
};

export const BusinessOnboarding: React.FC<BusinessOnboardingProps> = ({
  lang,
  onToggleLang,
  initialBusinessName = '',
  initialPillars = ['inventory'],
  isGenerating = false,
  onSubmitOnboarding,
  canCancel = false,
  onCancel,
}) => {
  const t = COPY[lang];
  const isAr = lang === 'ar';

  const [inputValue, setInputValue] = useState(initialBusinessName);
  const [selectedPillars, setSelectedPillars] = useState<DecisionPillarId[]>(
    initialPillars.length > 0 ? initialPillars : ['inventory']
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setInputValue(initialBusinessName);
    setSelectedPillars(
      initialPillars.length > 0 ? initialPillars : ['inventory']
    );
    setErrorMsg(null);
  }, [initialBusinessName, initialPillars]);

  const togglePillar = (pillarId: DecisionPillarId) => {
    setSelectedPillars((prev) =>
      prev.includes(pillarId)
        ? prev.filter((id) => id !== pillarId)
        : [...prev, pillarId]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGenerating || selectedPillars.length === 0) return;
    const trimmed = inputValue.trim();
    if (!trimmed) {
      setErrorMsg(t.onboardingEmptyError);
      return;
    }
    setErrorMsg(null);
    void onSubmitOnboarding(trimmed, selectedPillars);
  };

  const canSubmit = !isGenerating && selectedPillars.length > 0;

  return (
    <div
      data-testid="business-onboarding-screen"
      className="min-h-screen bg-[#F7F6F2] text-[#1C1917] flex flex-col"
    >
      {/* Top Minimal Brand + Language Bar */}
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#1B4332] text-white flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5" aria-hidden="true" />
          </div>
          <span className="text-lg font-bold text-[#1C1917]">
            {t.brandTitle}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {canCancel && onCancel && (
            <button
              type="button"
              disabled={isGenerating}
              onClick={onCancel}
              className="px-3 py-1.5 text-xs font-semibold text-[#57534E] bg-white border border-[#E5E2DC] rounded-lg hover:text-[#1C1917] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              {t.onboardingBackCta}
            </button>
          )}
          <button
            type="button"
            disabled={isGenerating}
            onClick={onToggleLang}
            aria-label={t.langToggleAria}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1C1917] bg-white border border-[#E5E2DC] rounded-lg hover:bg-[#E5E2DC]/40 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
            <span>{t.langToggle}</span>
          </button>
        </div>
      </header>

      {/* Centered Clean Onboarding Card */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="w-full max-w-2xl bg-white border border-[#E5E2DC] rounded-2xl p-6 sm:p-10 space-y-7"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#1B4332]/10 text-[#1B4332] flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1917] leading-snug">
              {t.onboardingQuestion}
            </h1>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <label
                htmlFor="custom-business-input"
                className="block text-xs font-semibold text-[#1C1917]"
              >
                {t.onboardingInputLabel}
              </label>
              <input
                id="custom-business-input"
                data-testid="custom-business-input"
                type="text"
                autoFocus
                disabled={isGenerating}
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder={t.onboardingInputPlaceholder}
                className="w-full px-4 py-3 text-base bg-[#F7F6F2] border border-[#E5E2DC] rounded-xl text-[#1C1917] placeholder:text-[#57534E]/70 focus:outline-none focus:border-[#1B4332] transition-colors disabled:opacity-60"
              />
              {errorMsg && (
                <p
                  data-testid="onboarding-error"
                  className="text-xs font-medium text-[#B91C1C]"
                >
                  {errorMsg}
                </p>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-[#1C1917]">
                {t.onboardingSuggestionsLabel}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DECISION_PILLARS.map((pillar, idx) => {
                  const Icon = PILLAR_ICONS[pillar.id];
                  const isSelected = selectedPillars.includes(pillar.id);
                  const title = isAr ? pillar.titleAr : pillar.titleEn;

                  return (
                    <motion.button
                      key={pillar.id}
                      type="button"
                      disabled={isGenerating}
                      aria-pressed={isSelected}
                      data-testid={`pillar-card-${pillar.id}`}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.22,
                        delay: idx * 0.04,
                        ease: 'easeOut',
                      }}
                      onClick={() => togglePillar(pillar.id)}
                      className={`flex items-center gap-3 p-3.5 text-start rounded-xl border transition-all duration-150 active:scale-[0.98] cursor-pointer ${
                        isSelected
                          ? 'border-[#1B4332] bg-[#1B4332]/[0.05]'
                          : 'border-[#E5E2DC] bg-[#F7F6F2] hover:border-[#1B4332]/50 hover:bg-white'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-[#1B4332] text-white'
                            : 'bg-white border border-[#E5E2DC] text-[#1B4332]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-[#1C1917] flex-1 truncate">
                        {title}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-[#1B4332] text-white'
                            : 'border border-[#E5E2DC] bg-white'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            <div className="pt-1 flex items-center justify-end">
              <button
                type="submit"
                disabled={!canSubmit}
                data-testid="start-setup-btn"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 text-sm font-semibold text-white bg-[#C85A32] rounded-xl hover:bg-[#B34E29] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-150 cursor-pointer whitespace-nowrap"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>{t.onboardingGeneratingCta}</span>
                  </>
                ) : (
                  <>
                    <span>{t.onboardingContinueCta}</span>
                    {isAr ? (
                      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    )}
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      </main>
    </div>
  );
};
