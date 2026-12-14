import React, { useMemo } from 'react';
import {
  CheckCircle2,
  Cpu,
  Database,
  Gauge,
  HardDrive,
  Server,
  Sigma,
  Table2,
} from 'lucide-react';
import {
  createCloudCaseStudyModel,
  getCloudCaseStudyCopy,
} from '../utils/cloudCaseStudy';
import { solveORModel } from '../utils/orSolver';
import { formatNum, Lang } from '../utils/i18n';
import { AnimatedNumber } from './AnimatedNumber';

interface CloudCaseStudyWorkspaceProps {
  lang: Lang;
}

export const CloudCaseStudyWorkspace: React.FC<CloudCaseStudyWorkspaceProps> = ({
  lang,
}) => {
  const isAr = lang === 'ar';
  const copy = useMemo(() => getCloudCaseStudyCopy(lang), [lang]);
  const cloudModel = useMemo(() => createCloudCaseStudyModel(), []);
  const solved = useMemo(() => solveORModel(cloudModel), [cloudModel]);

  const objUnit = isAr ? cloudModel.objectiveUnitAr : cloudModel.objectiveUnitEn;
  const workloadIcons = [Server, Database, Cpu];

  return (
    <div data-testid="cloud-case-study-workspace" className="space-y-6">
      <h1
        data-testid="cloud-case-title"
        className="text-lg sm:text-xl font-bold text-[#1C1917] leading-snug"
      >
        {copy.pageTitle}
      </h1>

      {/* Step 1: Real-World Engineering Context */}
      <section
        data-testid="cloud-card-scenario"
        className="bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#1B4332]/10 text-[#1B4332] flex items-center justify-center shrink-0">
            <HardDrive className="w-4 h-4" aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold text-[#1C1917]">
            {copy.card1Title}
          </h2>
        </div>

        <div className="space-y-3 text-sm sm:text-[15px] text-[#1C1917] leading-relaxed">
          <p>{copy.scenarioBrief}</p>
          <p className="text-[#57534E]">{copy.scenarioDilemma}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-[#E5E2DC] bg-[#F7F6F2] border border-[#E5E2DC] rounded-xl overflow-hidden">
          {copy.summaryPills.map((item) => (
            <div
              key={item.label}
              className="p-4 flex items-center justify-between sm:block"
            >
              <div className="text-xs font-medium text-[#57534E]">
                {item.label}
              </div>
              <div
                className={`sm:mt-1 text-base sm:text-lg font-bold tabular-nums ${
                  item.highlight ? 'text-[#C85A32]' : 'text-[#1B4332]'
                }`}
              >
                {item.value}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Step 2: Translating Business Goals into Decision Variables */}
      <section
        data-testid="cloud-card-options"
        className="bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#1B4332]/10 text-[#1B4332] flex items-center justify-center shrink-0">
              <Table2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 className="text-base font-bold text-[#1C1917]">
              {copy.card2Title}
            </h2>
          </div>

          <span
            dir="ltr"
            className="text-xs sm:text-sm font-math font-bold text-[#1B4332]"
          >
            {copy.formulation.integralityFormula}
          </span>
        </div>

        <p className="text-sm text-[#57534E] leading-relaxed">
          {copy.variablesIntro}
        </p>

        <div className="md:overflow-x-auto">
          <table className="w-full text-sm border-collapse block md:table">
            <thead className="hidden md:table-header-group">
              <tr className="border-b border-[#E5E2DC] text-xs text-[#57534E]">
                <th className="py-2.5 px-3 text-start font-semibold">
                  {copy.tableHeaders.service}
                </th>
                <th className="py-2.5 px-3 text-start font-semibold">
                  {copy.tableHeaders.monthlyReturn}
                </th>
                <th className="py-2.5 px-3 text-start font-semibold">
                  {copy.tableHeaders.cost}
                </th>
                <th className="py-2.5 px-3 text-start font-semibold">
                  {copy.tableHeaders.resourceUsage}
                </th>
                <th className="py-2.5 px-3 text-start font-semibold">
                  {copy.tableHeaders.limitRule}
                </th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group space-y-3 md:space-y-0 md:divide-y md:divide-[#E5E2DC]">
              {copy.workloads.map((w, idx) => {
                const Icon = workloadIcons[idx] ?? Server;
                return (
                  <tr
                    key={w.symbolMath}
                    className="block p-3.5 bg-[#F7F6F2]/75 border border-[#E5E2DC] rounded-xl space-y-2 md:space-y-0 md:table-row md:bg-transparent md:border-0 md:rounded-none md:p-0"
                  >
                    <td className="block md:table-cell md:py-3.5 md:px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-white md:bg-[#F7F6F2] border border-[#E5E2DC] text-[#1B4332] flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <span className="font-bold text-[#1C1917]">
                          {w.name}
                        </span>
                        <span
                          dir="ltr"
                          className="text-xs font-math font-bold text-[#57534E]"
                        >
                          ({w.symbolMath})
                        </span>
                      </div>
                    </td>
                    <td className="flex items-center justify-between md:table-cell md:py-3.5 md:px-3 font-bold text-[#1B4332] tabular-nums">
                      <span className="md:hidden text-xs font-medium text-[#57534E]">
                        {copy.tableHeaders.monthlyReturn}
                      </span>
                      <span>
                        {formatNum(w.valuePerUnit, lang)} {objUnit}
                      </span>
                    </td>
                    <td className="flex items-center justify-between md:table-cell md:py-3.5 md:px-3 font-semibold text-[#1C1917] tabular-nums">
                      <span className="md:hidden text-xs font-medium text-[#57534E]">
                        {copy.tableHeaders.cost}
                      </span>
                      <span>
                        {formatNum(w.monthlyCost, lang)} {objUnit}
                      </span>
                    </td>
                    <td className="flex items-center justify-between md:table-cell md:py-3.5 md:px-3 text-[#1C1917] tabular-nums">
                      <span className="md:hidden text-xs font-medium text-[#57534E]">
                        {copy.tableHeaders.resourceUsage}
                      </span>
                      <span>{w.resourceSummary}</span>
                    </td>
                    <td className="flex items-center justify-between md:table-cell md:py-3.5 md:px-3 font-semibold text-[#C85A32]">
                      <span className="md:hidden text-xs font-medium text-[#57534E]">
                        {copy.tableHeaders.limitRule}
                      </span>
                      <span>{w.slaLabel}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Step 3: Building the Mathematical Model Step by Step */}
      <section
        data-testid="cloud-math-formulation"
        className="bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#1B4332]/10 text-[#1B4332] flex items-center justify-center shrink-0">
            <Sigma className="w-4 h-4" aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold text-[#1C1917]">
            {copy.card3Title}
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Variables & Objective */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-[#F7F6F2] border border-[#E5E2DC] rounded-xl p-4 space-y-3">
              <div className="text-xs font-bold text-[#1B4332]">
                {copy.formulation.variablesHeading}
              </div>
              <ul className="space-y-2 text-sm text-[#1C1917]">
                {copy.formulation.variableDefs.map((v) => (
                  <li key={v.symbol} className="flex items-center gap-2.5">
                    <span
                      dir="ltr"
                      className="font-math font-bold text-[#1B4332] shrink-0"
                    >
                      {v.symbol}
                    </span>
                    <span className="text-[#57534E]" aria-hidden="true">
                      ·
                    </span>
                    <span>{v.desc}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2 border-t border-[#E5E2DC] flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
                <span>{copy.formulation.integralityWhy}</span>
                <span
                  dir="ltr"
                  className="font-math font-bold text-[#1B4332]"
                >
                  {copy.formulation.integralityFormula}
                </span>
              </div>
            </div>

            <div
              data-testid="cloud-objective-box"
              className="bg-[#1B4332] text-white rounded-xl p-4 sm:p-5 space-y-2.5"
            >
              <div className="text-xs font-semibold text-white/80">
                {copy.formulation.objectiveHeading}
              </div>
              <div
                dir="ltr"
                className="text-base sm:text-lg font-math font-bold tracking-wide overflow-x-auto"
              >
                {copy.formulation.objectiveFormula}
              </div>
              <p className="text-xs text-white/85 leading-relaxed">
                {copy.formulation.objectiveWhy}
              </p>
            </div>
          </div>

          {/* Right Column: Constraints One by One with Real-World Rationale */}
          <div className="lg:col-span-7 bg-[#F7F6F2] border border-[#E5E2DC] rounded-xl p-4 space-y-3">
            <div className="text-xs font-bold text-[#1B4332]">
              {copy.formulation.constraintsHeading}
            </div>
            <div className="divide-y divide-[#E5E2DC]">
              {copy.formulation.constraintRows.map((c) => (
                <div
                  key={c.formula}
                  className="py-2.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-[#1C1917]">
                      {c.label}
                    </div>
                    <div className="text-xs text-[#57534E] leading-snug">
                      {c.why}
                    </div>
                  </div>
                  <span
                    dir="ltr"
                    className="text-xs sm:text-sm font-math font-bold text-[#1B4332] tabular-nums whitespace-nowrap shrink-0"
                  >
                    {c.formula}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Final Optimal Decision Card */}
      <section
        data-testid="cloud-card-result"
        className="bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E2DC]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#1B4332]/10 text-[#1B4332] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 className="text-base font-bold text-[#1C1917]">
              {copy.finalDecisionHeading}
            </h2>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-xs font-medium text-[#57534E]">
              {copy.totalReturnLabel}:
            </span>
            <span
              data-testid="cloud-optimal-z"
              className="text-2xl sm:text-3xl font-bold text-[#1B4332] tabular-nums"
            >
              {solved.objectiveValue ? (
                <AnimatedNumber
                  value={solved.objectiveValue.decimal}
                  lang={lang}
                />
              ) : (
                '—'
              )}
            </span>
            <span className="text-xs sm:text-sm font-medium text-[#57534E]">
              {objUnit}
            </span>
          </div>
        </div>

        {/* 3 Optimal Decision Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {cloudModel.variables.map((v, idx) => {
            const qty = solved.variableValues[idx]?.decimal ?? 0;
            const contrib = qty * v.coefficient;
            return (
              <div
                key={v.id}
                data-testid={`cloud-alloc-${v.symbol}`}
                className="bg-[#F7F6F2] border border-[#E5E2DC] rounded-xl p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#1C1917] truncate">
                    {isAr ? v.nameAr : v.nameEn}
                  </div>
                  <div className="text-xs text-[#57534E] mt-1 tabular-nums">
                    {formatNum(contrib, lang)} {objUnit}
                  </div>
                </div>
                <div className="text-end shrink-0">
                  <div className="text-2xl font-bold text-[#1B4332] tabular-nums">
                    <AnimatedNumber value={qty} lang={lang} />
                  </div>
                  <div className="text-xs text-[#57534E]">
                    {isAr ? v.unitAr : v.unitEn}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Single Crisp One-Line Executive Bottleneck Takeaway */}
        <div
          data-testid="cloud-bottleneck-takeaway"
          className="bg-[#C85A32]/[0.06] border border-[#C85A32]/25 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#1C1917]"
        >
          <Gauge
            className="w-4 h-4 text-[#C85A32] shrink-0"
            aria-hidden="true"
          />
          <span>{copy.bottleneckTakeaway}</span>
        </div>
      </section>

      {/* Methodology & Algorithm Used */}
      <section
        data-testid="cloud-methodology-card"
        className="bg-white border border-[#E5E2DC] rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#1B4332]/10 text-[#1B4332] flex items-center justify-center shrink-0">
            <Cpu className="w-4 h-4" aria-hidden="true" />
          </div>
          <h2 className="text-base font-bold text-[#1C1917]">
            {copy.methodology.title}
          </h2>
        </div>

        <ul className="divide-y divide-[#E5E2DC]">
          {copy.methodology.points.map((pt) => (
            <li
              key={pt.title}
              className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-bold text-[#1C1917]">
                  {pt.title}
                </div>
                <p className="text-xs sm:text-sm text-[#57534E] leading-relaxed">
                  {pt.body}
                </p>
              </div>
              <span
                dir="ltr"
                className="text-xs sm:text-sm font-math font-bold text-[#1B4332] bg-[#F7F6F2] border border-[#E5E2DC] rounded-lg px-3 py-1.5 tabular-nums whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                {pt.math}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
