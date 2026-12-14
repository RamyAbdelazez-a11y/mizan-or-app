import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Globe,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  SlidersHorizontal,
  Truck,
} from 'lucide-react';
import { DeliveryConfig, ORModel } from '../types/or';
import {
  DEFAULT_DELIVERY_CONFIG,
  resolveBusinessDisplayName,
} from '../utils/businessProfiles';
import { formatPillarsBadge } from '../utils/domainGenerator';
import { buildPlanLocallyInstant } from '../utils/localSolver';
import { getCloudCaseStudyNaturalPrompt } from '../utils/cloudCaseStudy';
import { mergeModelWithDeliveryConfig } from '../utils/problemValidation';
import { COPY, Lang, PLAIN_EXAMPLES } from '../utils/i18n';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';

interface ModelBuilderWorkspaceProps {
  lang: Lang;
  model: ORModel;
  onChangeModel: (updated: ORModel) => void;
  onSolveModel: (solvedModel: ORModel) => void;
  onOpenResearch?: () => void;
  onOpenCopilotWithDraft?: (draftText: string) => void;
}

export const ModelBuilderWorkspace: React.FC<ModelBuilderWorkspaceProps> = ({
  lang,
  model,
  onChangeModel,
  onSolveModel,
  onOpenResearch,
  onOpenCopilotWithDraft,
}) => {
  const t = COPY[lang];
  const isAr = lang === 'ar';
  const businessDisplay = resolveBusinessDisplayName(
    model.businessName,
    model.businessType,
    lang
  );
  const delivery: DeliveryConfig = model.delivery ?? DEFAULT_DELIVERY_CONFIG;

  const getInitialTextForModel = (target: ORModel, currentLang: Lang): string => {
    if (target.id === 'case-cloud-ai-infra') {
      return getCloudCaseStudyNaturalPrompt(currentLang);
    }
    const isEmptyTemplate =
      target.variables.length > 0 &&
      target.variables.every(
        (v) => v.nameAr.trim() === '' && v.nameEn.trim() === ''
      );
    if (isEmptyTemplate) {
      return '';
    }
    return (
      (currentLang === 'ar' ? target.descriptionAr : target.descriptionEn) || ''
    );
  };

  const [plainText, setPlainText] = useState<string>(() =>
    getInitialTextForModel(model, lang)
  );
  const [isCalculating, setIsCalculating] = useState(false);
  const [missingMessage, setMissingMessage] = useState<string | null>(null);

  useEffect(() => {
    setPlainText(getInitialTextForModel(model, lang));
    setMissingMessage(null);
    // Sync only when switching models (onboarding, history selection, cloud load) or language
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.id, lang]);

  const {
    isListening,
    micError,
    toggleListening,
    stopListening,
    clearMicError,
  } = useSpeechRecognition({
    lang,
    onTranscriptUpdate: (nextText) => {
      setPlainText(nextText);
      if (missingMessage) setMissingMessage(null);
    },
  });

  const combinedPillarsLabel = formatPillarsBadge(
    model.pillars,
    model.pillar,
    lang
  );

  const handleUpdateDelivery = (patch: Partial<DeliveryConfig>) => {
    onChangeModel({
      ...model,
      delivery: {
        ...delivery,
        ...patch,
      },
    });
  };

  const handleCalculateBestPlan = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isCalculating) return;
    stopListening();
    setMissingMessage(null);

    const trimmed = plainText.trim();
    const isUntouchedCloudCase =
      model.id === 'case-cloud-ai-infra' &&
      trimmed === getCloudCaseStudyNaturalPrompt(lang).trim();

    if (isUntouchedCloudCase) {
      const mergedCloud = mergeModelWithDeliveryConfig(model, {
        businessName: model.businessName,
        businessType: model.businessType,
        pillar: model.pillar,
        pillars: model.pillars,
        delivery,
      });
      onSolveModel(mergedCloud);
      return;
    }

    setIsCalculating(true);
    try {
      const res = buildPlanLocallyInstant(trimmed, lang, {
        businessName: model.businessName,
        businessType: model.businessType,
        pillar: model.pillar,
        pillars: model.pillars,
        delivery,
      });
      onSolveModel(res.model);
    } catch {
      setMissingMessage(
        isAr
          ? 'حصل خطأ غير متوقع أثناء حساب الخطة. راجع الأرقام وجرّب تاني.'
          : 'An unexpected error occurred while calculating. Please review your numbers and try again.'
      );
    } finally {
      setIsCalculating(false);
    }
  };

  const objUnitDisplay =
    (isAr ? model.objectiveUnitAr : model.objectiveUnitEn).trim() ||
    (isAr ? 'جنيه' : 'EGP');

  return (
    <form onSubmit={handleCalculateBestPlan} className="space-y-6">
      {/* Clean Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <h1
            data-testid="workspace-business-heading"
            className="text-xl font-bold text-[#1C1917]"
          >
            {t.activeBusinessBadgePrefix} {businessDisplay}
          </h1>
          <span
            data-testid="active-pillar-label"
            className="text-xs font-semibold text-[#57534E]"
          >
            · {combinedPillarsLabel}
          </span>
        </div>

        {onOpenResearch && (
          <button
            type="button"
            data-testid="open-deep-research-btn"
            onClick={onOpenResearch}
            className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs sm:text-sm font-semibold text-[#1B4332] bg-white border border-[#E5E2DC] rounded-lg hover:border-[#1B4332] active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <Globe className="w-4 h-4" aria-hidden="true" />
            <span>{t.deepResearchBtn}</span>
          </button>
        )}
      </div>

      {/* Card 1: Describe Problem by Voice or Text */}
      <section
        data-testid="plain-language-box"
        className="bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#1B4332]/10 text-[#1B4332] flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold text-[#1C1917]">
            {t.plainBoxTitle}
          </h2>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-stretch gap-2.5">
          <textarea
            data-testid="plain-problem-textarea"
            rows={4}
            disabled={isCalculating}
            value={plainText}
            onChange={(e) => {
              setPlainText(e.target.value);
              if (missingMessage) setMissingMessage(null);
              if (micError) clearMicError();
            }}
            placeholder={t.plainBoxPlaceholder}
            aria-label={t.plainBoxTitle}
            className="flex-1 w-full min-h-[120px] px-4 py-3 text-sm bg-[#F7F6F2] border border-[#E5E2DC] rounded-xl text-[#1C1917] placeholder:text-[#57534E]/70 focus:outline-none focus:border-[#1B4332] transition-colors disabled:opacity-60 leading-relaxed"
          />

          <button
            type="button"
            data-testid="voice-mic-btn-plain"
            disabled={isCalculating}
            aria-pressed={isListening}
            aria-label={isListening ? t.micStopBtn : t.micRecordBtn}
            onClick={() => toggleListening(plainText)}
            className={`inline-flex sm:flex-col items-center justify-center gap-1.5 min-h-[44px] sm:w-28 px-4 py-2.5 text-xs font-semibold rounded-xl border transition-all duration-150 active:scale-[0.98] shrink-0 cursor-pointer disabled:opacity-60 ${
              isListening
                ? 'bg-[#C85A32] text-white border-[#C85A32]'
                : 'bg-[#F7F6F2] text-[#1B4332] border-[#E5E2DC] hover:border-[#1B4332] hover:bg-white'
            }`}
          >
            {isListening ? (
              <MicOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span className="whitespace-nowrap">
              {isListening ? t.micStopBtn : t.micRecordBtn}
            </span>
          </button>
        </div>

        {isListening && (
          <div
            data-testid="voice-listening-indicator-plain"
            className="flex items-center gap-2 text-xs font-semibold text-[#C85A32] bg-[#C85A32]/[0.07] border border-[#C85A32]/25 rounded-lg px-3 py-2"
          >
            <span
              className="w-2 h-2 rounded-full bg-[#C85A32] animate-pulse shrink-0"
              aria-hidden="true"
            />
            <span>{t.micListeningLabel}</span>
          </div>
        )}

        {micError && (
          <p
            data-testid="voice-mic-error-plain"
            role="alert"
            className="text-xs font-medium text-[#B91C1C]"
          >
            {micError}
          </p>
        )}

        {missingMessage && (
          <div
            data-testid="plain-missing-info"
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#C85A32]/[0.06] border border-[#C85A32]/30 text-[#1C1917] rounded-xl px-4 py-3"
          >
            <div className="flex items-start gap-2.5 text-xs sm:text-sm font-medium">
              <AlertCircle
                className="w-4 h-4 text-[#C85A32] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{missingMessage}</span>
            </div>
            {onOpenCopilotWithDraft && (
              <button
                type="button"
                data-testid="missing-info-open-chat-btn"
                onClick={() => onOpenCopilotWithDraft(plainText)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1B4332] bg-white border border-[#E5E2DC] rounded-lg hover:border-[#1B4332] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
              >
                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.missingInfoChatBtn}</span>
              </button>
            )}
          </div>
        )}

        {/* Quick Example Pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] font-medium text-[#57534E] me-1">
            {t.plainBoxTryLabel}
          </span>
          {PLAIN_EXAMPLES[lang].map((ex) => (
            <button
              key={ex.id}
              type="button"
              disabled={isCalculating}
              onClick={() => {
                setPlainText(ex.prompt);
                setMissingMessage(null);
              }}
              className="px-2.5 py-1 text-[11px] font-medium text-[#57534E] bg-[#F7F6F2] border border-[#E5E2DC] rounded-md hover:border-[#1B4332] hover:text-[#1C1917] active:scale-[0.98] transition-all duration-150 cursor-pointer whitespace-nowrap"
            >
              {ex.label}
            </button>
          ))}
        </div>
      </section>

      {/* Card 2: Delivery Service Card */}
      <section
        data-testid="delivery-module-card"
        className="bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C85A32]/10 text-[#C85A32] flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="text-base font-bold text-[#1C1917]">
              {t.deliveryToggleTitle}
            </h2>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={delivery.enabled}
            data-testid="delivery-toggle-btn"
            disabled={isCalculating}
            onClick={() => handleUpdateDelivery({ enabled: !delivery.enabled })}
            className={`inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              delivery.enabled
                ? 'bg-[#1B4332] text-white border-[#1B4332]'
                : 'bg-[#F7F6F2] text-[#57534E] border-[#E5E2DC] hover:text-[#1C1917]'
            }`}
          >
            {delivery.enabled && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{delivery.enabled ? t.deliveryOnLabel : t.deliveryOffLabel}</span>
          </button>
        </div>

        {delivery.enabled && (
          <div
            data-testid="delivery-fields-panel"
            className="pt-4 border-t border-[#E5E2DC] grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <div>
              <label
                htmlFor="delivery-cost-input"
                className="block text-xs font-medium text-[#57534E] mb-1.5"
              >
                {t.deliveryCostLabel} ({objUnitDisplay})
              </label>
              <input
                id="delivery-cost-input"
                data-testid="delivery-cost-input"
                type="number"
                min={0}
                step="any"
                disabled={isCalculating}
                placeholder={isAr ? '٠' : '0'}
                value={delivery.costBlank ? '' : delivery.costPerUnit}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === '') {
                    handleUpdateDelivery({ costPerUnit: 0, costBlank: true });
                  } else {
                    handleUpdateDelivery({
                      costPerUnit: Math.max(0, parseFloat(raw) || 0),
                      costBlank: false,
                    });
                  }
                }}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-math bg-[#F7F6F2] border border-[#E5E2DC] rounded-lg placeholder:text-[#57534E]/60 focus:outline-none focus:border-[#1B4332]"
              />
            </div>

            <div>
              <label
                htmlFor="delivery-cap-input"
                className="block text-xs font-medium text-[#57534E] mb-1.5"
              >
                {t.deliveryCapLabel}
              </label>
              <input
                id="delivery-cap-input"
                data-testid="delivery-cap-input"
                type="number"
                min={0}
                step="any"
                disabled={isCalculating}
                placeholder={isAr ? '٠' : '0'}
                value={delivery.capBlank ? '' : delivery.maxDailyCapacity}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === '') {
                    handleUpdateDelivery({
                      maxDailyCapacity: 0,
                      capBlank: true,
                    });
                  } else {
                    handleUpdateDelivery({
                      maxDailyCapacity: Math.max(0, parseFloat(raw) || 0),
                      capBlank: false,
                    });
                  }
                }}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-math bg-[#F7F6F2] border border-[#E5E2DC] rounded-lg placeholder:text-[#57534E]/60 focus:outline-none focus:border-[#1B4332]"
              />
            </div>
          </div>
        )}
      </section>

      {/* Single Primary Action Button */}
      <div className="flex items-center justify-end pt-1">
        <button
          type="submit"
          data-testid="solve-decision-btn"
          disabled={isCalculating}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-8 py-3 text-sm sm:text-base font-semibold text-white bg-[#C85A32] rounded-xl hover:bg-[#B34E29] active:scale-[0.98] disabled:opacity-75 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isCalculating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>{t.solveProcessingCta}</span>
            </>
          ) : (
            <>
              <span>{t.solveCta}</span>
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
  );
};
