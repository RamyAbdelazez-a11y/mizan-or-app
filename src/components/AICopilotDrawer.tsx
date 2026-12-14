import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ORModel, OROptimizationResult } from '../types/or';
import { COPY, formatNum, Lang } from '../utils/i18n';
import { runLocalChatTurn } from '../utils/localSolver';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { solveORModel } from '../utils/orSolver';
import {
  buildEffectiveSolverModel,
  calculateDeliverySummary,
} from '../utils/businessProfiles';

interface AICopilotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Lang;
  model: ORModel;
  onApplyModel: (newModel: ORModel) => void;
  onViewDecisionPlan: () => void;
  initialDraft?: string | null;
  onConsumeDraft?: () => void;
}

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelSnapshot?: ORModel;
  solvedSnapshot?: OROptimizationResult;
}

export const AICopilotDrawer: React.FC<AICopilotDrawerProps> = ({
  isOpen,
  onClose,
  lang,
  model,
  onApplyModel,
  onViewDecisionPlan,
  initialDraft,
  onConsumeDraft,
}) => {
  const t = COPY[lang];
  const isAr = lang === 'ar';

  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const {
    isListening,
    micError,
    toggleListening,
    stopListening,
    clearMicError,
  } = useSpeechRecognition({
    lang,
    onTranscriptUpdate: (nextText) => {
      setInputText(nextText);
    },
  });

  useEffect(() => {
    if (!isOpen) {
      stopListening();
    } else if (initialDraft && initialDraft.trim()) {
      setInputText(initialDraft);
      onConsumeDraft?.();
    }
  }, [isOpen, initialDraft, onConsumeDraft, stopListening]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages.length, loading]);

  const submitUserMessage = (textToSend: string) => {
    stopListening();
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessageItem = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInputText('');
    setLoading(true);

    try {
      const res = runLocalChatTurn(trimmed, model, lang);

      let solvedSnapshot: OROptimizationResult | undefined;
      let modelSnapshot: ORModel | undefined;

      if (res.shouldUpdateModel && res.updatedModel) {
        modelSnapshot = res.updatedModel;
        solvedSnapshot = solveORModel(
          buildEffectiveSolverModel(res.updatedModel)
        );
        onApplyModel(res.updatedModel);
      }

      const assistantMsg: ChatMessageItem = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        modelSnapshot,
        solvedSnapshot,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      const errorReply: ChatMessageItem = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        content: isAr
          ? 'معلش حصلت مشكلة بسيطة، جرّب تبعت سؤالك تاني.'
          : 'Sorry, something went wrong — please try sending your question again.',
      };
      setMessages((prev) => [...prev, errorReply]);
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitUserMessage(inputText);
  };

  const handleResetChat = () => {
    setMessages([]);
    setInputText('');
  };

  const starterChips = [t.chatStarter1, t.chatStarter2, t.chatStarter3];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="ai-copilot-backdrop"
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
          aria-label={t.copilotTitle}
        >
          <motion.div
            key="ai-copilot-panel"
            initial={{ x: isAr ? '-100%' : '100%' }}
            animate={{ x: 0 }}
            exit={{ x: isAr ? '-100%' : '100%' }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="w-[92vw] sm:w-full max-w-xl bg-white h-full border-s border-[#E5E2DC] flex flex-col shadow-xl"
          >
            {/* Drawer Header */}
            <div className="px-5 py-4 border-b border-[#E5E2DC] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#1B4332] text-white flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4 h-4" aria-hidden="true" />
                </div>
                <h2 className="text-sm font-bold text-[#1C1917] truncate">
                  {t.copilotTitle}
                </h2>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleResetChat}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#57534E] bg-[#F7F6F2] border border-[#E5E2DC] rounded-lg hover:text-[#1C1917] cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.newChatBtn}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={isAr ? 'إغلاق المحادثة' : 'Close Chat'}
                  className="p-2 text-[#57534E] hover:text-[#1C1917] rounded-lg hover:bg-[#F7F6F2] cursor-pointer"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Chat Thread */}
            <div
              data-testid="ai-chat-thread"
              className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F7F6F2]/50"
            >
              {messages.length === 0 ? (
                <div className="space-y-4 pt-2">
                  <div className="bg-white border border-[#E5E2DC] rounded-xl p-4 flex items-center gap-2.5">
                    <MessageSquare
                      className="w-4 h-4 text-[#1B4332] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-sm font-semibold text-[#1C1917]">
                      {t.chatWelcomeTitle}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {starterChips.map((chip, idx) => (
                      <button
                        key={`starter-${idx}`}
                        type="button"
                        onClick={() => void submitUserMessage(chip)}
                        className="w-full text-start p-3.5 text-xs sm:text-sm text-[#1C1917] bg-white border border-[#E5E2DC] rounded-xl hover:border-[#1B4332] hover:bg-[#1B4332]/[0.03] transition-colors cursor-pointer leading-relaxed"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const snapModel = msg.modelSnapshot;
                  const snapSolved = msg.solvedSnapshot;
                  const isFeasible =
                    snapSolved &&
                    (snapSolved.status === 'unique_optimal' ||
                      snapSolved.status === 'multiple_optimal');
                  const snapDelivery =
                    snapModel && snapSolved
                      ? calculateDeliverySummary(snapModel, snapSolved)
                      : null;
                  const snapUnit = snapModel
                    ? (isAr
                        ? snapModel.objectiveUnitAr
                        : snapModel.objectiveUnitEn
                      ).trim() || (isAr ? 'جنيه' : 'EGP')
                    : isAr
                    ? 'جنيه'
                    : 'EGP';

                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, scale: 0.96, y: 6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{ duration: 0.2, ease: 'easeOut' }}
                      data-testid={
                        isUser ? 'chat-msg-user' : 'chat-msg-assistant'
                      }
                      className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[90%] rounded-xl px-4 py-3 text-sm leading-relaxed space-y-3 ${
                          isUser
                            ? 'bg-[#1B4332] text-white'
                            : 'bg-white border border-[#E5E2DC] text-[#1C1917]'
                        }`}
                      >
                        <div className="whitespace-pre-line">{msg.content}</div>

                        {!isUser && snapModel && snapSolved && (
                          <div
                            data-testid="chat-decision-card"
                            className="p-3.5 bg-[#F7F6F2] border border-[#E5E2DC] rounded-lg space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-[#57534E]">
                                {snapModel.objectiveType === 'maximize'
                                  ? t.kpiMaxTitle
                                  : t.kpiMinTitle}
                              </span>
                              <span className="text-base font-bold text-[#1B4332] tabular-nums">
                                {isFeasible && snapSolved.objectiveValue
                                  ? `${formatNum(
                                      snapSolved.objectiveValue.decimal,
                                      lang
                                    )} ${snapUnit}`
                                  : snapSolved.status === 'infeasible'
                                  ? t.statusInfeasible
                                  : t.statusUnbounded}
                              </span>
                            </div>

                            {isFeasible &&
                              snapDelivery &&
                              snapDelivery.enabled && (
                                <div className="flex items-center justify-between gap-2 text-xs text-[#57534E] pt-1 border-t border-[#E5E2DC]">
                                  <span>{t.deliveryKpiTitle}</span>
                                  <span className="font-bold text-[#C85A32] tabular-nums">
                                    {formatNum(
                                      snapDelivery.totalDeliveryCost,
                                      lang
                                    )}{' '}
                                    {snapUnit}
                                  </span>
                                </div>
                              )}

                            {isFeasible && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2 border-t border-[#E5E2DC]">
                                {snapModel.variables.map((v, vIdx) => {
                                  const val =
                                    snapSolved.variableValues[vIdx]?.decimal ??
                                    0;
                                  const vName =
                                    (isAr ? v.nameAr : v.nameEn).trim() ||
                                    (isAr
                                      ? `صنف ${formatNum(vIdx + 1, 'ar', 0)}`
                                      : `Item ${vIdx + 1}`);
                                  return (
                                    <div
                                      key={v.id}
                                      className="flex items-center justify-between gap-2 text-xs bg-white px-2.5 py-1.5 rounded border border-[#E5E2DC]"
                                    >
                                      <span className="font-medium text-[#1C1917] truncate">
                                        {vName}
                                      </span>
                                      <span className="font-bold text-[#1B4332] tabular-nums shrink-0">
                                        {formatNum(val, lang)}{' '}
                                        {isAr ? v.unitAr : v.unitEn}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            <button
                              type="button"
                              data-testid="chat-view-plan-btn"
                              onClick={onViewDecisionPlan}
                              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#C85A32] rounded-lg hover:bg-[#B34E29] transition-colors cursor-pointer"
                            >
                              <span>{t.viewInDecisionPlan}</span>
                              {isAr ? (
                                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  );
                })
              )}

              {loading && (
                <div className="flex justify-start">
                  <div className="bg-white border border-[#E5E2DC] rounded-xl px-4 py-3 text-xs text-[#57534E] inline-flex items-center gap-2">
                    <Loader2
                      className="w-4 h-4 animate-spin text-[#1B4332]"
                      aria-hidden="true"
                    />
                    <span>{t.plainSolvingCta}</span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Bottom Chat Input Bar */}
            <form
              onSubmit={handleFormSubmit}
              className="p-3.5 sm:p-4 border-t border-[#E5E2DC] bg-white shrink-0 space-y-2"
            >
              {isListening && (
                <div
                  data-testid="voice-listening-indicator-chat"
                  className="flex items-center gap-2 text-xs font-semibold text-[#C85A32] bg-[#C85A32]/[0.07] border border-[#C85A32]/25 rounded-lg px-3 py-1.5"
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
                  data-testid="voice-mic-error-chat"
                  role="alert"
                  className="text-xs font-medium text-[#B91C1C]"
                >
                  {micError}
                </p>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  data-testid="ai-chat-input"
                  aria-label={t.chatInputPlaceholder}
                  value={inputText}
                  onChange={(e) => {
                    setInputText(e.target.value);
                    if (micError) clearMicError();
                  }}
                  placeholder={t.chatInputPlaceholder}
                  disabled={loading}
                  className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 text-sm bg-[#F7F6F2] border border-[#E5E2DC] rounded-lg focus:outline-none focus:border-[#1B4332] disabled:opacity-60"
                />
                <button
                  type="button"
                  data-testid="voice-mic-btn-chat"
                  disabled={loading}
                  aria-pressed={isListening}
                  aria-label={isListening ? t.micStopBtn : t.micRecordBtn}
                  onClick={() => toggleListening(inputText)}
                  className={`inline-flex items-center justify-center min-h-[44px] min-w-[44px] p-2.5 rounded-lg border transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                    isListening
                      ? 'bg-[#C85A32] text-white border-[#C85A32]'
                      : 'bg-[#F7F6F2] text-[#1B4332] border-[#E5E2DC] hover:border-[#1B4332]'
                  }`}
                >
                  {isListening ? (
                    <MicOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Mic className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="submit"
                  data-testid="ai-chat-send-btn"
                  disabled={loading || !inputText.trim()}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>{t.chatSendBtn}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
