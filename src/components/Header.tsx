import React from 'react';
import { Briefcase, History, Languages, MessageSquare, Scale } from 'lucide-react';
import { motion } from 'motion/react';
import { COPY, Lang } from '../utils/i18n';

export type WorkspaceTab = 'builder' | 'decision' | 'cloud';

interface HeaderProps {
  lang: Lang;
  onToggleLang: () => void;
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenCopilot: () => void;
  onSwitchBusiness: () => void;
  historyOpen: boolean;
  onToggleHistory: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  lang,
  onToggleLang,
  activeTab,
  onSelectTab,
  onOpenCopilot,
  onSwitchBusiness,
  historyOpen,
  onToggleHistory,
}) => {
  const t = COPY[lang];

  const tabs: { id: WorkspaceTab; label: string }[] = [
    { id: 'builder', label: t.navBuilder },
    { id: 'decision', label: t.navDecision },
    { id: 'cloud', label: t.navCloud },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E5E2DC] print:hidden">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Zone 1: Clean Brand Wordmark Only */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#1B4332] text-white flex items-center justify-center shrink-0">
            <Scale className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
          </div>
          <span className="text-base sm:text-lg font-bold tracking-tight text-[#1C1917] whitespace-nowrap">
            {t.brandTitle}
          </span>
        </div>

        {/* Zone 2: 3 Focused Workspace Tabs (Desktop) */}
        <nav
          aria-label={lang === 'ar' ? 'الأقسام' : 'Workspaces'}
          className="hidden md:flex items-center gap-1 p-1 bg-[#F7F6F2] border border-[#E5E2DC] rounded-lg"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`desktop-tab-${tab.id}`}
                onClick={() => onSelectTab(tab.id)}
                className={`relative px-3.5 lg:px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98] ${
                  isActive
                    ? 'text-white'
                    : 'text-[#57534E] hover:text-[#1C1917] hover:bg-white/70'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="header-active-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 bg-[#1B4332] rounded-md"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: History, Switch Business, Language Toggle & Ask Mizan */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            data-testid="toggle-history-sidebar-btn"
            aria-label={t.historySidebarBtn}
            aria-pressed={historyOpen}
            onClick={onToggleHistory}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] px-2 sm:px-3 py-1.5 sm:py-2 text-xs font-medium border rounded-lg active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              historyOpen
                ? 'text-[#1B4332] bg-[#1B4332]/10 border-[#1B4332]/30'
                : 'text-[#57534E] bg-[#F7F6F2] border-[#E5E2DC] hover:text-[#1C1917] hover:bg-[#E5E2DC]/50'
            }`}
          >
            <History className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
            <span className="hidden lg:inline">{t.historySidebarBtn}</span>
          </button>

          <button
            type="button"
            data-testid="switch-business-btn"
            aria-label={t.switchBusinessBtn}
            onClick={onSwitchBusiness}
            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-2 sm:px-3 py-1.5 sm:py-2 text-xs font-medium text-[#57534E] bg-[#F7F6F2] border border-[#E5E2DC] rounded-lg hover:text-[#1C1917] hover:bg-[#E5E2DC]/50 active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Briefcase className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
            <span className="hidden sm:inline">{t.switchBusinessBtn}</span>
          </button>

          <button
            type="button"
            onClick={onToggleLang}
            aria-label={t.langToggleAria}
            className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-2 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-[#1C1917] bg-[#F7F6F2] border border-[#E5E2DC] rounded-lg hover:bg-[#E5E2DC]/50 active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
            <span>{t.langToggle}</span>
          </button>

          <button
            type="button"
            data-testid="open-ai-chat-btn"
            onClick={onOpenCopilot}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[36px] px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
            <span>{t.aiCopilotBtn}</span>
          </button>
        </div>
      </div>

      {/* Mobile Workspace Tabs Row */}
      <nav
        aria-label={lang === 'ar' ? 'الأقسام للهاتف' : 'Mobile Workspaces'}
        className="flex md:hidden items-center gap-1.5 px-2.5 pb-2.5 pt-1 overflow-x-auto"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`mobile-tab-${tab.id}`}
              onClick={() => onSelectTab(tab.id)}
              className={`relative flex-1 min-w-fit px-2.5 py-2 text-[11px] sm:text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#1B4332] text-white'
                  : 'bg-[#F7F6F2] text-[#57534E] border border-[#E5E2DC]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
