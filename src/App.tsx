import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  DecisionHistoryEntry,
  DecisionPillarId,
  ORModel,
} from './types/or';
import { solveORModel } from './utils/orSolver';
import { buildEffectiveSolverModel } from './utils/businessProfiles';
import {
  createEmptyCombinedPillarModel,
  formatPillarsBadge,
  getNeutralInitialModel,
} from './utils/domainGenerator';
import {
  deleteDecisionHistoryEntry,
  loadDecisionHistory,
  saveDecisionHistory,
  upsertDecisionHistoryEntry,
} from './utils/decisionHistory';
import { resolveBusinessDisplayName } from './utils/businessProfiles';
import { Lang } from './utils/i18n';
import { Header, WorkspaceTab } from './components/Header';
import { ModelBuilderWorkspace } from './components/ModelBuilderWorkspace';
import { DecisionWorkspace } from './components/DecisionWorkspace';
import { CloudCaseStudyWorkspace } from './components/CloudCaseStudyWorkspace';
import { AICopilotDrawer } from './components/AICopilotDrawer';
import { DeepResearchDrawer } from './components/DeepResearchDrawer';
import { BusinessOnboarding } from './components/BusinessOnboarding';
import { DecisionHistorySidebar } from './components/DecisionHistorySidebar';

function hasAutostartFlag(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const [lang, setLang] = useState<Lang>('ar');
  const [selectedBusinessName, setSelectedBusinessName] = useState<
    string | null
  >(() => (hasAutostartFlag() ? 'صيدلية' : null));
  const [selectedPillars, setSelectedPillars] = useState<DecisionPillarId[]>([
    'inventory',
  ]);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(
    () => !hasAutostartFlag()
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('builder');
  const [model, setModel] = useState<ORModel>(() =>
    hasAutostartFlag()
      ? createEmptyCombinedPillarModel('صيدلية', ['inventory'])
      : getNeutralInitialModel()
  );
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [copilotDraft, setCopilotDraft] = useState<string | null>(null);
  const [researchOpen, setResearchOpen] = useState(false);

  const [historyEntries, setHistoryEntries] = useState<DecisionHistoryEntry[]>(
    () => loadDecisionHistory()
  );
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 1024
  );

  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    document.title = lang === 'ar' ? 'ميزان' : 'Mizan';
  }, [lang]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleChange = (e: MediaQueryListEvent) => {
      setHistoryOpen(e.matches);
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const effectiveModel = useMemo(
    () => buildEffectiveSolverModel(model),
    [model]
  );
  const { result, solveTimeMs } = useMemo(() => {
    const t0 = performance.now();
    const solved = solveORModel(effectiveModel);
    const t1 = performance.now();
    return {
      result: solved,
      solveTimeMs: Math.max(1, Math.round(t1 - t0)),
    };
  }, [effectiveModel]);

  const recordDecisionInHistory = (targetModel: ORModel) => {
    const solved = solveORModel(buildEffectiveSolverModel(targetModel));
    const { entries: nextEntries, savedEntry } = upsertDecisionHistoryEntry(
      historyEntries,
      {
        activeId: activeHistoryId,
        model: targetModel,
        result: solved,
      }
    );
    setHistoryEntries(nextEntries);
    saveDecisionHistory(nextEntries);
    setActiveHistoryId(savedEntry.id);
  };

  const handleSubmitOnboarding = (
    name: string,
    pillars: DecisionPillarId[]
  ) => {
    const trimmed = name.trim();
    const chosen = pillars.length > 0 ? pillars : (['inventory'] as DecisionPillarId[]);
    const emptyModel = createEmptyCombinedPillarModel(trimmed, chosen);
    setSelectedBusinessName(trimmed);
    setSelectedPillars(chosen);
    setActiveHistoryId(null);
    setModel(emptyModel);
    setShowOnboarding(false);
    setActiveTab('builder');
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setHistoryOpen(false);
    }
  };

  const handleSolveFromBuilder = (solvedModel: ORModel) => {
    setModel(solvedModel);
    recordDecisionInHistory(solvedModel);
    setActiveTab('decision');
  };

  const handleApplyCopilotModel = (newModel: ORModel) => {
    const nextModel: ORModel = {
      ...newModel,
      pillar: newModel.pillar ?? selectedPillars[0] ?? 'inventory',
      pillars: newModel.pillars ?? selectedPillars,
      businessName: newModel.businessName ?? selectedBusinessName ?? undefined,
    };
    setModel(nextModel);
    recordDecisionInHistory(nextModel);
  };

  const handleViewDecisionFromChat = () => {
    setCopilotOpen(false);
    setActiveTab('decision');
  };

  const handleSelectHistoryEntry = (entry: DecisionHistoryEntry) => {
    const entryPillars =
      entry.model.pillars && entry.model.pillars.length > 0
        ? entry.model.pillars
        : [entry.model.pillar ?? ('inventory' as DecisionPillarId)];
    setModel(entry.model);
    setSelectedBusinessName(entry.businessName);
    setSelectedPillars(entryPillars);
    setActiveHistoryId(entry.id);
    setShowOnboarding(false);
    setActiveTab('decision');
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setHistoryOpen(false);
    }
  };

  const handleDeleteHistoryEntry = (id: string) => {
    const nextEntries = deleteDecisionHistoryEntry(historyEntries, id);
    setHistoryEntries(nextEntries);
    saveDecisionHistory(nextEntries);
    if (activeHistoryId === id) {
      setActiveHistoryId(null);
    }
  };

  const handleNewDecision = () => {
    setActiveHistoryId(null);
    setSelectedBusinessName(null);
    setSelectedPillars(['inventory']);
    setModel(getNeutralInitialModel());
    setActiveTab('builder');
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setHistoryOpen(false);
    }
    setShowOnboarding(true);
  };

  const researchBusinessDisplay = resolveBusinessDisplayName(
    model.businessName,
    model.businessType,
    lang
  );
  const researchPillarsLabel = formatPillarsBadge(
    model.pillars,
    model.pillar,
    lang
  );

  return (
    <MotionConfig reducedMotion="never">
      {showOnboarding ? (
        <motion.div
          key="view-onboarding"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
          <BusinessOnboarding
            lang={lang}
            onToggleLang={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
            initialBusinessName={selectedBusinessName ?? ''}
            initialPillars={selectedPillars}
            onSubmitOnboarding={handleSubmitOnboarding}
            canCancel={selectedBusinessName !== null}
            onCancel={() => setShowOnboarding(false)}
          />
        </motion.div>
      ) : (
        <motion.div
          key="view-workspace"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="min-h-screen bg-[#F7F6F2] text-[#1C1917] flex flex-col"
        >
          <Header
            lang={lang}
            onToggleLang={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            onOpenCopilot={() => setCopilotOpen(true)}
            onSwitchBusiness={() => setShowOnboarding(true)}
            historyOpen={historyOpen}
            onToggleHistory={() => setHistoryOpen((prev) => !prev)}
          />

          <div className="flex-1 flex min-w-0">
            <DecisionHistorySidebar
              lang={lang}
              isOpen={historyOpen}
              onClose={() => setHistoryOpen(false)}
              entries={historyEntries}
              activeEntryId={activeHistoryId}
              onNewDecision={handleNewDecision}
              onSelectEntry={handleSelectHistoryEntry}
              onDeleteEntry={handleDeleteHistoryEntry}
            />

            <main className="flex-1 w-full min-w-0 max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 pb-16 print:max-w-none print:p-0">
              {activeTab === 'builder' ? (
                <motion.div
                  key="tab-builder"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                >
                  <ModelBuilderWorkspace
                    lang={lang}
                    model={model}
                    onChangeModel={setModel}
                    onSolveModel={handleSolveFromBuilder}
                    onOpenResearch={() => setResearchOpen(true)}
                    onOpenCopilotWithDraft={(draft) => {
                      setCopilotDraft(draft);
                      setCopilotOpen(true);
                    }}
                  />
                </motion.div>
              ) : activeTab === 'decision' ? (
                <motion.div
                  key="tab-decision"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                >
                  <DecisionWorkspace
                    lang={lang}
                    model={model}
                    result={result}
                    solveTimeMs={solveTimeMs}
                    onOpenResearch={() => setResearchOpen(true)}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="tab-cloud"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                >
                  <CloudCaseStudyWorkspace lang={lang} />
                </motion.div>
              )}
            </main>
          </div>

          <AICopilotDrawer
            isOpen={copilotOpen}
            onClose={() => setCopilotOpen(false)}
            lang={lang}
            model={model}
            onApplyModel={handleApplyCopilotModel}
            onViewDecisionPlan={handleViewDecisionFromChat}
            initialDraft={copilotDraft}
            onConsumeDraft={() => setCopilotDraft(null)}
          />

          <DeepResearchDrawer
            isOpen={researchOpen}
            onClose={() => setResearchOpen(false)}
            lang={lang}
            businessName={researchBusinessDisplay}
            pillarsLabel={researchPillarsLabel}
          />
        </motion.div>
      )}
    </MotionConfig>
  );
}
