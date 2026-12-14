import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FileDown,
  FileText,
  Gauge,
  GitCompare,
  Globe,
  Infinity as InfinityIcon,
  Loader2,
  TrendingUp,
  Truck,
} from 'lucide-react';
import {
  ORModel,
  OROptimizationResult,
  SolutionStatus,
} from '../types/or';
import {
  buildEffectiveSolverModel,
  calculateDeliverySummary,
  resolveBusinessDisplayName,
} from '../utils/businessProfiles';
import { formatPillarsBadge } from '../utils/domainGenerator';
import { COPY, formatNum, Lang } from '../utils/i18n';
import {
  buildExecutiveReportData,
  buildExecutiveTextReport,
  downloadPdfReport,
  downloadTextReport,
} from '../utils/exportReport';
import { PrintableDecisionReport } from './PrintableDecisionReport';
import { AnimatedNumber } from './AnimatedNumber';

interface DecisionWorkspaceProps {
  lang: Lang;
  model: ORModel;
  result: OROptimizationResult;
  solveTimeMs?: number;
  onOpenResearch?: () => void;
}

function getStatusMeta(status: SolutionStatus, lang: Lang) {
  const t = COPY[lang];
  switch (status) {
    case 'unique_optimal':
      return {
        label: t.statusUnique,
        colorClass: 'text-[#1B4332] bg-[#1B4332]/10 border-[#1B4332]/25',
        icon: CheckCircle2,
      };
    case 'multiple_optimal':
      return {
        label: t.statusMultiple,
        colorClass: 'text-[#0369A1] bg-[#0369A1]/10 border-[#0369A1]/25',
        icon: GitCompare,
      };
    case 'unbounded':
      return {
        label: t.statusUnbounded,
        colorClass: 'text-[#B45309] bg-[#B45309]/10 border-[#B45309]/25',
        icon: InfinityIcon,
      };
    case 'infeasible':
      return {
        label: t.statusInfeasible,
        colorClass: 'text-[#B91C1C] bg-[#B91C1C]/10 border-[#B91C1C]/25',
        icon: AlertTriangle,
      };
  }
}

export const DecisionWorkspace: React.FC<DecisionWorkspaceProps> = ({
  lang,
  model,
  result,
  solveTimeMs = 1,
  onOpenResearch,
}) => {
  const combinedPillarsLabel = formatPillarsBadge(
    model.pillars,
    model.pillar,
    lang
  );
  const t = COPY[lang];
  const isAr = lang === 'ar';
  const statusMeta = getStatusMeta(result.status, lang);
  const StatusIcon = statusMeta.icon;

  const effectiveModel = useMemo(() => buildEffectiveSolverModel(model), [model]);
  const objUnit = isAr
    ? effectiveModel.objectiveUnitAr
    : effectiveModel.objectiveUnitEn;
  const businessDisplay = resolveBusinessDisplayName(
    model.businessName,
    model.businessType,
    lang
  );
  const deliveryStats = useMemo(
    () => calculateDeliverySummary(model, result),
    [model, result]
  );

  // Export State
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [txtDownloaded, setTxtDownloaded] = useState(false);
  const [barsReady, setBarsReady] = useState(false);
  const downloadTimerRef = useRef<number | null>(null);
  const pdfReportRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setBarsReady(false);
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setBarsReady(true));
    });
    return () => {
      window.cancelAnimationFrame(id);
    };
  }, [model, result]);

  useEffect(() => {
    return () => {
      if (downloadTimerRef.current !== null) {
        window.clearTimeout(downloadTimerRef.current);
      }
    };
  }, []);

  const resourceHeadline = useMemo(() => {
    if (result.status === 'infeasible' || result.status === 'unbounded') {
      return t.statusInfeasible;
    }

    const capUsages = effectiveModel.constraints
      .map((c, idx) => {
        if (c.operator !== '<=' || c.rhs <= 0) return null;
        const used = c.coefficients.reduce(
          (sum, coeff, j) =>
            sum + coeff * (result.variableValues[j]?.decimal ?? 0),
          0
        );
        const pct = Math.max(0, Math.min(100, Math.round((used / c.rhs) * 100)));
        const name =
          (isAr ? c.nameAr : c.nameEn).trim() ||
          (isAr ? `شرط ${formatNum(idx + 1, 'ar', 0)}` : `Rule ${idx + 1}`);
        return { name, pct };
      })
      .filter((item): item is { name: string; pct: number } => item !== null)
      .sort((a, b) => b.pct - a.pct);

    const hasQuotas = effectiveModel.constraints.some(
      (c) => c.operator === '>='
    );

    if (capUsages.length > 0) {
      const top = capUsages[0];
      return isAr
        ? `استخدام ${formatNum(top.pct, 'ar', 0)}٪ من ${top.name}`
        : `${top.pct}% of ${top.name} used`;
    }

    return hasQuotas ? t.kpiQuotaMet : t.kpiResourcesFallback;
  }, [effectiveModel.constraints, result.status, result.variableValues, isAr, t]);

  const kpiTitle =
    model.objectiveType === 'maximize' ? t.kpiMaxTitle : t.kpiMinTitle;

  const reportData = useMemo(
    () =>
      buildExecutiveReportData({
        model,
        result,
        lang,
        solveTimeMs,
      }),
    [model, result, lang, solveTimeMs]
  );

  const handleExportPdf = async () => {
    if (!pdfReportRef.current || pdfGenerating) return;
    setPdfGenerating(true);
    try {
      await downloadPdfReport(
        pdfReportRef.current,
        'Mizan-Decision-Report.pdf'
      );
    } catch {
      // Fail gracefully without locking button or throwing unhandled rejection
    } finally {
      setPdfGenerating(false);
    }
  };

  const handleExportTxt = () => {
    const content = buildExecutiveTextReport(reportData, lang);
    downloadTextReport(content, 'Mizan-Decision-Report.txt');
    setTxtDownloaded(true);
    if (downloadTimerRef.current !== null) {
      window.clearTimeout(downloadTimerRef.current);
    }
    downloadTimerRef.current = window.setTimeout(() => {
      setTxtDownloaded(false);
    }, 2500);
  };

  const isFeasible =
    result.status === 'unique_optimal' || result.status === 'multiple_optimal';

  return (
    <>
      <div className="space-y-6 sm:space-y-8 print:hidden">
        {/* Top Executive Summary Banner */}
        <section
          data-testid="decision-top-summary-banner"
          aria-label={reportData.topSummaryHeadline}
          className={`rounded-xl p-5 sm:p-6 ${
            isFeasible
              ? 'bg-[#1B4332] text-white'
              : 'bg-[#C85A32]/[0.08] border border-[#C85A32]/30 text-[#1C1917]'
          }`}
        >
          <p
            data-testid="decision-top-headline"
            className="text-lg sm:text-xl font-bold leading-snug tabular-nums"
          >
            {reportData.topSummaryHeadline}
          </p>
          {reportData.topSummaryMixLine && (
            <p
              data-testid="decision-top-mix"
              className={`mt-2 text-sm sm:text-base leading-relaxed tabular-nums ${
                isFeasible ? 'text-white/90' : 'text-[#57534E]'
              }`}
            >
              {reportData.topSummaryMixLine}
            </p>
          )}
        </section>

        {/* Executive Header & Export Bar */}
        <section aria-label={kpiTitle}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <h1 className="text-xl font-bold text-[#1C1917]">
                {isAr ? model.nameAr : model.nameEn}
              </h1>
              <span
                data-testid="decision-business-badge"
                className="max-w-full truncate px-2.5 py-0.5 text-xs font-semibold text-[#1B4332] bg-[#1B4332]/10 border border-[#1B4332]/20 rounded-md"
              >
                {t.activeBusinessBadgePrefix} {businessDisplay} • {combinedPillarsLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0 sm:flex-wrap">
              {onOpenResearch && (
                <button
                  type="button"
                  data-testid="decision-deep-research-btn"
                  onClick={onOpenResearch}
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3.5 py-2 text-xs font-semibold text-[#1B4332] bg-white border border-[#E5E2DC] rounded-lg hover:border-[#1B4332] active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t.deepResearchBtn}</span>
                </button>
              )}
              <button
                type="button"
                data-testid="export-pdf-btn"
                disabled={pdfGenerating}
                onClick={handleExportPdf}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3.5 py-2 text-xs font-semibold text-white bg-[#1B4332] rounded-lg hover:bg-[#143326] active:scale-[0.98] disabled:opacity-60 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {pdfGenerating ? (
                  <Loader2
                    className="w-4 h-4 shrink-0 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {pdfGenerating ? t.exportPdfGenerating : t.exportPdfBtn}
                </span>
              </button>
              <button
                type="button"
                data-testid="export-txt-btn"
                onClick={handleExportTxt}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3.5 py-2 text-xs font-semibold text-[#1B4332] bg-white border border-[#E5E2DC] rounded-lg hover:bg-[#F7F6F2] active:scale-[0.98] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {txtDownloaded ? (
                  <Check
                    className="w-4 h-4 shrink-0 text-[#1B4332]"
                    aria-hidden="true"
                  />
                ) : (
                  <FileDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{txtDownloaded ? t.exportTxtDone : t.exportTxtBtn}</span>
              </button>
            </div>
          </div>

          {/* Executive KPI Cards */}
          <div
            className={`grid grid-cols-1 gap-4 ${
              deliveryStats.enabled
                ? 'sm:grid-cols-2 lg:grid-cols-4'
                : 'sm:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            <div className="bg-white border border-[#E5E2DC] rounded-xl p-6">
              <div className="text-xs font-medium text-[#57534E]">
                {kpiTitle}
              </div>
              <div
                data-testid="kpi-optimal-z"
                className="mt-2.5 flex items-baseline gap-2"
              >
                <span className="text-3xl font-bold text-[#1B4332] tabular-nums">
                  {result.objectiveValue ? (
                    <AnimatedNumber
                      value={result.objectiveValue.decimal}
                      lang={lang}
                    />
                  ) : (
                    '—'
                  )}
                </span>
                {result.objectiveValue && (
                  <span className="text-sm font-normal text-[#57534E]">
                    {objUnit}
                  </span>
                )}
              </div>
            </div>

            {deliveryStats.enabled && (
              <div
                data-testid="kpi-delivery-cost"
                className="bg-white border border-[#E5E2DC] rounded-xl p-6"
              >
                <div className="text-xs font-medium text-[#57534E] flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-[#C85A32]" aria-hidden="true" />
                  <span>{t.deliveryKpiTitle}</span>
                </div>
                <div className="mt-2.5 flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-[#C85A32] tabular-nums">
                    {isFeasible ? (
                      <AnimatedNumber
                        value={deliveryStats.totalDeliveryCost}
                        lang={lang}
                      />
                    ) : (
                      '—'
                    )}
                  </span>
                  {isFeasible && (
                    <span className="text-sm font-normal text-[#57534E]">
                      {objUnit}
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="bg-white border border-[#E5E2DC] rounded-xl p-6">
              <div className="text-xs font-medium text-[#57534E]">
                {t.kpiStatus}
              </div>
              <div className="mt-2.5">
                <span
                  data-testid="kpi-solution-status"
                  className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold border rounded-lg ${statusMeta.colorClass}`}
                >
                  <StatusIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{statusMeta.label}</span>
                </span>
              </div>
            </div>

            <div className="bg-white border border-[#E5E2DC] rounded-xl p-6">
              <div className="text-xs font-medium text-[#57534E]">
                {t.kpiResources}
              </div>
              <div className="mt-2.5 text-base font-bold text-[#1C1917] leading-snug">
                {resourceHeadline}
              </div>
            </div>
          </div>
        </section>

        {/* Decision Efficiency & Bottleneck Insights */}
        <section
          aria-label={t.insightRoiTitle}
          className="grid grid-cols-1 lg:grid-cols-2 gap-4"
        >
          <div
            data-testid="insight-roi-card"
            className="bg-white border border-[#E5E2DC] rounded-xl p-6 flex items-start gap-4"
          >
            <div className="w-10 h-10 rounded-xl bg-[#1B4332]/10 text-[#1B4332] flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1B4332]">
                  {t.insightRoiTitle}
                </span>
                <span
                  data-testid="insight-solve-time"
                  className="inline-flex items-center text-[11px] font-medium text-[#1B4332] bg-[#1B4332]/[0.06] border border-[#1B4332]/20 px-2.5 py-0.5 rounded-md tabular-nums"
                >
                  {reportData.insights.timingLabel}
                </span>
              </div>
              <div
                data-testid="insight-roi-headline"
                className="text-base font-bold text-[#1C1917] leading-snug"
              >
                {reportData.insights.hasValidComparison &&
                reportData.insights.gainAmount !== null ? (
                  reportData.insights.isCostSaving ? (
                    isAr ? (
                      <>
                        توفير{' '}
                        <AnimatedNumber
                          value={reportData.insights.gainAmount}
                          lang="ar"
                          maxDecimals={0}
                        />{' '}
                        {objUnit} عن التوزيع العشوائي
                      </>
                    ) : (
                      <>
                        Save{' '}
                        <AnimatedNumber
                          value={reportData.insights.gainAmount}
                          lang="en"
                          maxDecimals={0}
                        />{' '}
                        {objUnit} vs. Equal Split
                      </>
                    )
                  ) : isAr ? (
                    <>
                      +
                      <AnimatedNumber
                        value={reportData.insights.gainAmount}
                        lang="ar"
                        maxDecimals={0}
                      />{' '}
                      {objUnit} زيادة عن التوزيع العشوائي
                    </>
                  ) : (
                    <>
                      +
                      <AnimatedNumber
                        value={reportData.insights.gainAmount}
                        lang="en"
                        maxDecimals={0}
                      />{' '}
                      {objUnit} Extra vs. Equal Split
                    </>
                  )
                ) : (
                  reportData.insights.roiHeadline
                )}
              </div>
            </div>
          </div>

          <div
            data-testid="insight-bottleneck-card"
            className={`bg-white rounded-xl p-6 flex items-start gap-4 border ${
              reportData.insights.hasBottleneck
                ? 'border-[#C85A32]/40'
                : 'border-[#E5E2DC]'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                reportData.insights.hasBottleneck
                  ? 'bg-[#C85A32]/10 text-[#C85A32]'
                  : 'bg-[#1B4332]/10 text-[#1B4332]'
              }`}
            >
              <Gauge className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <span
                className={`block text-xs font-bold ${
                  reportData.insights.hasBottleneck
                    ? 'text-[#C85A32]'
                    : 'text-[#1B4332]'
                }`}
              >
                {t.insightBottleneckTitle}
              </span>
              <div
                data-testid="insight-bottleneck-headline"
                className="text-base font-bold text-[#1C1917] leading-snug"
              >
                {reportData.insights.bottleneckHeadline}
              </div>
            </div>
          </div>
        </section>

        {/* Recommended Quantities */}
        <section className="bg-white border border-[#E5E2DC] rounded-xl p-6 sm:p-8">
          <h2 className="text-base font-bold text-[#1C1917] mb-5">
            {t.allocationsTitle}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-[#E5E2DC]">
            {effectiveModel.variables.map((v, idx) => {
              const val = result.variableValues[idx];
              const contribution = val ? val.decimal * v.coefficient : 0;
              const isInvalid =
                result.status === 'infeasible' || result.status === 'unbounded';
              const contribPrefix =
                model.objectiveType === 'maximize'
                  ? t.profitContribPrefix
                  : t.costContribPrefix;

              return (
                <div
                  key={v.id}
                  data-testid={`var-allocation-${v.symbol}`}
                  className="pt-3 sm:pt-0 sm:px-4 first:pt-0 first:ps-0 last:pe-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#1C1917] truncate">
                      {(isAr ? v.nameAr : v.nameEn).trim() ||
                        (isAr
                          ? `صنف ${formatNum(idx + 1, 'ar', 0)}`
                          : `Item ${idx + 1}`)}
                    </div>
                    <div className="text-xs text-[#57534E] mt-1 tabular-nums">
                      {isInvalid ? (
                        '—'
                      ) : (
                        <>
                          {contribPrefix}{' '}
                          <AnimatedNumber value={contribution} lang={lang} />{' '}
                          {objUnit}
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <div className="text-2xl font-bold text-[#1B4332] tabular-nums">
                      {isInvalid ? (
                        '—'
                      ) : (
                        <AnimatedNumber
                          value={val ? val.decimal : 0}
                          lang={lang}
                        />
                      )}
                    </div>
                    <div className="text-xs text-[#57534E]">
                      {isAr ? v.unitAr : v.unitEn}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Resource Usage Summary */}
        <section
          data-testid="resource-usage-summary"
          className="bg-white border border-[#E5E2DC] rounded-xl p-4 sm:p-8 space-y-5"
        >
          <h2 className="text-base font-bold text-[#1C1917]">
            {t.resourceSummaryTitle}
          </h2>

          <div className="md:overflow-x-auto">
            <table className="w-full text-sm border-collapse block md:table">
              <thead className="hidden md:table-header-group">
                <tr className="border-b border-[#E5E2DC] text-xs text-[#57534E]">
                  <th className="py-2.5 px-3 text-start font-medium">
                    {t.resourceColName}
                  </th>
                  <th className="py-2.5 px-3 text-end font-medium">
                    {t.resourceColLimit}
                  </th>
                  <th className="py-2.5 px-3 text-end font-medium">
                    {t.resourceColUsed}
                  </th>
                  <th className="py-2.5 px-3 text-end font-medium">
                    {t.resourceColRemaining}
                  </th>
                  <th className="py-2.5 px-3 text-end font-medium">
                    {t.resourceColStatus}
                  </th>
                </tr>
              </thead>
              <tbody className="block md:table-row-group space-y-3 md:space-y-0 md:divide-y md:divide-[#E5E2DC]">
                {reportData.resources.map((res, idx) => (
                  <tr
                    key={`res-summary-${idx}`}
                    className="block p-3.5 bg-[#F7F6F2]/75 border border-[#E5E2DC] rounded-xl space-y-2 md:space-y-0 md:table-row md:bg-transparent md:border-0 md:rounded-none md:p-0"
                  >
                    <td className="block md:table-cell md:py-3.5 md:px-3 font-semibold text-[#1C1917]">
                      {res.name}
                    </td>
                    <td className="flex items-center justify-between md:table-cell md:py-3.5 md:px-3 md:text-end tabular-nums text-[#1C1917]">
                      <span className="md:hidden text-xs text-[#57534E]">
                        {t.resourceColLimit}
                      </span>
                      <span>{res.targetFormatted}</span>
                    </td>
                    <td className="flex items-center justify-between md:table-cell md:py-3.5 md:px-3 md:text-end font-bold tabular-nums text-[#1B4332]">
                      <span className="md:hidden text-xs font-normal text-[#57534E]">
                        {t.resourceColUsed}
                      </span>
                      <span>{res.actualFormatted}</span>
                    </td>
                    <td className="flex items-center justify-between md:table-cell md:py-3.5 md:px-3 md:text-end tabular-nums text-[#57534E]">
                      <span className="md:hidden text-xs text-[#57534E]">
                        {t.resourceColRemaining}
                      </span>
                      <span>{res.remainingFormatted}</span>
                    </td>
                    <td className="block pt-1 md:pt-3.5 md:table-cell md:py-3.5 md:px-3 md:text-end text-xs text-[#57534E]">
                      <div className="flex md:inline-flex flex-col items-stretch md:items-end gap-1.5">
                        <span
                          className={
                            res.utilizationPct !== null &&
                            res.utilizationPct >= 100
                              ? 'font-semibold text-[#C85A32]'
                              : ''
                          }
                        >
                          {res.utilizationNote}
                        </span>
                        {res.utilizationPct !== null && (
                          <div className="w-full md:w-28 h-2 bg-white md:bg-[#F7F6F2] rounded-full overflow-hidden border border-[#E5E2DC]">
                            <div
                              data-testid={`resource-progress-${idx}`}
                              className={`h-full rounded-full transition-all duration-700 ease-out ${
                                res.utilizationPct >= 100
                                  ? 'bg-[#C85A32]'
                                  : 'bg-[#1B4332]'
                              }`}
                              style={{
                                width: `${barsReady ? res.utilizationPct : 0}%`,
                              }}
                            />
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <PrintableDecisionReport
        ref={pdfReportRef}
        lang={lang}
        data={reportData}
      />
    </>
  );
};
