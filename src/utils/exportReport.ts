import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas-pro';
import {
  ORModel,
  OROptimizationResult,
  SolutionStatus,
} from '../types/or';
import {
  buildEffectiveSolverModel,
  calculateDeliverySummary,
  resolveBusinessDisplayName,
} from './businessProfiles';
import { COPY, formatNum, Lang } from './i18n';
import {
  computeDecisionInsights,
  DecisionInsightsResult,
} from './decisionInsights';

export interface ExecutiveReportAllocation {
  name: string;
  quantityFormatted: string;
  unit: string;
  contributionFormatted: string;
}

export interface ExecutiveReportResource {
  name: string;
  relationLabel: string;
  targetFormatted: string;
  actualFormatted: string;
  remainingFormatted: string;
  utilizationNote: string;
  utilizationPct: number | null;
}

export interface ExecutiveReportDelivery {
  enabled: boolean;
  totalDeliveryCostFormatted: string;
  costPerUnitFormatted: string;
  totalUnitsFormatted: string;
  maxDailyCapacityFormatted: string;
}

export interface ExecutiveReportData {
  brand: string;
  businessName: string;
  reportHeading: string;
  topSummaryHeadline: string;
  topSummaryMixLine: string;
  dateFormatted: string;
  modelTitle: string;
  modelDescription: string;
  objectiveTitle: string;
  objectiveValueFormatted: string;
  objectiveSubtitle: string;
  statusLabel: string;
  isFeasible: boolean;
  allocations: ExecutiveReportAllocation[];
  resources: ExecutiveReportResource[];
  delivery: ExecutiveReportDelivery;
  insights: DecisionInsightsResult;
}

function getStatusText(status: SolutionStatus, lang: Lang): string {
  const t = COPY[lang];
  switch (status) {
    case 'unique_optimal':
      return t.statusUnique;
    case 'multiple_optimal':
      return t.statusMultiple;
    case 'infeasible':
      return t.statusInfeasible;
    case 'unbounded':
      return t.statusUnbounded;
  }
}

export function buildExecutiveReportData(params: {
  model: ORModel;
  result: OROptimizationResult;
  lang: Lang;
  solveTimeMs?: number;
  generatedAt?: Date;
}): ExecutiveReportData {
  const {
    model,
    result,
    lang,
    solveTimeMs = 1,
    generatedAt = new Date(),
  } = params;
  const effectiveModel = buildEffectiveSolverModel(model);
  const t = COPY[lang];
  const pctSign = lang === 'ar' ? '٪' : '%';
  const objUnit = (
    lang === 'ar' ? effectiveModel.objectiveUnitAr : effectiveModel.objectiveUnitEn
  ).trim() || (lang === 'ar' ? 'جنيه' : 'EGP');
  const isFeasible =
    result.status === 'unique_optimal' || result.status === 'multiple_optimal';

  const dateFormatted = new Intl.DateTimeFormat(
    lang === 'ar' ? 'ar-EG' : 'en-US',
    {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }
  ).format(generatedAt);

  const objectiveTitle =
    model.objectiveType === 'maximize' ? t.kpiMaxTitle : t.kpiMinTitle;
  const objectiveSubtitle = '';

  const objectiveValueFormatted = result.objectiveValue
    ? `${formatNum(result.objectiveValue.decimal, lang)} ${objUnit}`
    : getStatusText(result.status, lang);

  const contribPrefix =
    model.objectiveType === 'maximize'
      ? t.profitContribPrefix
      : t.costContribPrefix;

  const allocations: ExecutiveReportAllocation[] = effectiveModel.variables.map(
    (v, idx) => {
      const val = result.variableValues[idx];
      const unit = lang === 'ar' ? v.unitAr ?? '' : v.unitEn ?? '';
      const displayName =
        (lang === 'ar' ? v.nameAr : v.nameEn).trim() ||
        (lang === 'ar' ? `البند ${formatNum(idx + 1, 'ar', 0)}` : `Item ${idx + 1}`);
      if (!isFeasible || !val) {
        return {
          name: displayName,
          quantityFormatted: '—',
          unit,
          contributionFormatted: '—',
        };
      }
      const contribution = val.decimal * v.coefficient;
      return {
        name: displayName,
        quantityFormatted: formatNum(val.decimal, lang),
        unit,
        contributionFormatted: `${contribPrefix} ${formatNum(
          contribution,
          lang
        )} ${objUnit}`,
      };
    }
  );

  const resources: ExecutiveReportResource[] = effectiveModel.constraints.map(
    (c, cIdx) => {
      const name =
        (lang === 'ar' ? c.nameAr : c.nameEn).trim() ||
        (lang === 'ar'
          ? `شرط ${formatNum(cIdx + 1, 'ar', 0)}`
          : `Rule ${cIdx + 1}`);
      const relationLabel =
        c.operator === '<='
          ? t.opMax
          : c.operator === '>='
          ? t.opMin
          : t.opEq;

      const targetFormatted = formatNum(c.rhs, lang);

      if (!isFeasible) {
        return {
          name,
          relationLabel,
          targetFormatted,
          actualFormatted: '—',
          remainingFormatted: '—',
          utilizationNote:
            lang === 'ar'
              ? 'يتعذر الاحتساب لوجود تعارض'
              : 'Unavailable due to conflict',
          utilizationPct: null,
        };
      }

      const actualUsed = c.coefficients.reduce(
        (sum, coeff, j) =>
          sum + coeff * (result.variableValues[j]?.decimal ?? 0),
        0
      );
      const actualFormatted = formatNum(actualUsed, lang);

      let utilizationNote: string;
      let remainingFormatted: string;
      let utilizationPct: number | null = null;

      if (c.operator === '<=' && c.rhs > 0) {
        const pct = Math.max(
          0,
          Math.min(100, Math.round((actualUsed / c.rhs) * 100))
        );
        utilizationPct = pct;
        const remaining = Math.max(0, c.rhs - actualUsed);
        remainingFormatted =
          remaining < 1e-4 ? formatNum(0, lang) : formatNum(remaining, lang);
        utilizationNote =
          lang === 'ar'
            ? pct >= 100
              ? `مستغل بالكامل (${formatNum(100, 'ar', 0)}${pctSign})`
              : `استغلال ${formatNum(pct, 'ar', 0)}${pctSign} (متبقي ${formatNum(
                  remaining,
                  'ar'
                )})`
            : pct >= 100
            ? 'Fully utilized (100%)'
            : `${pct}% utilized (${formatNum(remaining, 'en')} remaining)`;
      } else if (c.operator === '>=') {
        const surplus = Math.max(0, actualUsed - c.rhs);
        remainingFormatted =
          surplus > 1e-4
            ? lang === 'ar'
              ? `+${formatNum(surplus, 'ar')} فائض`
              : `+${formatNum(surplus, 'en')} surplus`
            : formatNum(0, lang);
        utilizationNote =
          lang === 'ar'
            ? surplus > 1e-4
              ? `مستوفى مع فائض ${formatNum(surplus, 'ar')}`
              : 'مستوفى بالكامل عند الحد المطلوب'
            : surplus > 1e-4
            ? `Fulfilled (+${formatNum(surplus, 'en')} above minimum)`
            : 'Fulfilled at exact minimum';
      } else {
        remainingFormatted = formatNum(0, lang);
        utilizationPct = 100;
        utilizationNote =
          lang === 'ar' ? 'مطابق للمستهدف تماماً' : 'Matched exactly';
      }

      return {
        name,
        relationLabel,
        targetFormatted,
        actualFormatted,
        remainingFormatted,
        utilizationNote,
        utilizationPct,
      };
    }
  );

  const deliveryStats = calculateDeliverySummary(model, result);
  const delivery: ExecutiveReportDelivery = {
    enabled: deliveryStats.enabled,
    totalDeliveryCostFormatted: deliveryStats.enabled
      ? isFeasible
        ? `${formatNum(deliveryStats.totalDeliveryCost, lang)} ${objUnit}`
        : '—'
      : '—',
    costPerUnitFormatted: `${formatNum(deliveryStats.costPerUnit, lang)} ${objUnit}`,
    totalUnitsFormatted: formatNum(deliveryStats.totalUnits, lang),
    maxDailyCapacityFormatted:
      deliveryStats.maxDailyCapacity > 0
        ? formatNum(deliveryStats.maxDailyCapacity, lang)
        : lang === 'ar'
        ? 'بدون سقف'
        : 'Unlimited',
  };

  const hasCustomName = Boolean(model.businessName && model.businessName.trim());
  const businessDisplay = resolveBusinessDisplayName(
    model.businessName,
    model.businessType,
    lang
  );

  const reportHeading = hasCustomName
    ? lang === 'ar'
      ? `تقرير خطة القرار (${businessDisplay}) - ميزان`
      : `Decision Plan Report (${businessDisplay}) - Mizan`
    : lang === 'ar'
    ? 'تقرير خطة القرار - ميزان'
    : 'Decision Plan Report - Mizan';

  const insights = computeDecisionInsights({
    effectiveModel,
    result,
    solveTimeMs,
    lang,
  });

  const targetSubject =
    hasCustomName
      ? businessDisplay
      : (lang === 'ar'
          ? effectiveModel.objectiveNameAr
          : effectiveModel.objectiveNameEn
        ).trim() || businessDisplay;

  let topSummaryHeadline: string;
  let topSummaryMixLine: string;

  if (isFeasible && result.objectiveValue) {
    const valStr = formatNum(result.objectiveValue.decimal, lang);
    if (model.objectiveType === 'maximize') {
      topSummaryHeadline =
        lang === 'ar'
          ? `تم تحقيق أعلى مكسب لـ ${targetSubject} بقيمة ${valStr} ${objUnit}`
          : `Maximized ${targetSubject} at a total value of ${valStr} ${objUnit}`;
    } else {
      topSummaryHeadline =
        lang === 'ar'
          ? `تم الوصول لأقل تكلفة لـ ${targetSubject} بقيمة ${valStr} ${objUnit}`
          : `Minimized ${targetSubject} to a total cost of ${valStr} ${objUnit}`;
    }

    const mixParts = allocations.map((item) => {
      const qtyWithUnit = item.unit
        ? `${item.quantityFormatted} ${item.unit}`
        : item.quantityFormatted;
      return lang === 'ar'
        ? `${qtyWithUnit} من ${item.name}`
        : `${qtyWithUnit} ${item.name}`;
    });

    if (mixParts.length === 0) {
      topSummaryMixLine = '';
    } else if (mixParts.length === 1) {
      topSummaryMixLine =
        lang === 'ar'
          ? `الخطة المقترحة: ${mixParts[0]}`
          : `Recommended mix: ${mixParts[0]}`;
    } else {
      topSummaryMixLine =
        lang === 'ar'
          ? `الخطة المقترحة: ${mixParts.slice(0, -1).join('، ')}، و ${
              mixParts[mixParts.length - 1]
            }`
          : `Recommended mix: ${mixParts.slice(0, -1).join(', ')}, and ${
              mixParts[mixParts.length - 1]
            }`;
    }
  } else if (result.status === 'unbounded') {
    topSummaryHeadline =
      lang === 'ar'
        ? `تعذّر تحديد قيمة نهائية لـ ${targetSubject} لعدم وجود سقف للموارد`
        : `Could not bound ${targetSubject} because resource limits are missing`;
    topSummaryMixLine =
      lang === 'ar'
        ? 'أضف حداً أقصى للميزانية أو الطاقة الاستيعابية لحساب الخطة المقترحة.'
        : 'Add a budget or capacity limit to compute the recommended mix.';
  } else {
    topSummaryHeadline =
      lang === 'ar'
        ? `تعذّر الوصول لحل لـ ${targetSubject} بسبب تعارض الشروط`
        : `No feasible plan found for ${targetSubject} due to conflicting rules`;
    topSummaryMixLine =
      lang === 'ar'
        ? 'القيود دي صعبة تتحقق مع بعض، جرّب تزود الميزانية أو تقلل الحد الأدنى'
        : 'These rules conflict with each other — try increasing your budget or lowering minimum limits.';
  }

  return {
    brand: t.brandTitle,
    businessName: businessDisplay,
    reportHeading,
    topSummaryHeadline,
    topSummaryMixLine,
    dateFormatted,
    modelTitle: lang === 'ar' ? model.nameAr : model.nameEn,
    modelDescription: '',
    objectiveTitle,
    objectiveValueFormatted,
    objectiveSubtitle,
    statusLabel: getStatusText(result.status, lang),
    isFeasible,
    allocations,
    resources,
    delivery,
    insights,
  };
}

export function buildExecutiveTextReport(
  data: ExecutiveReportData,
  lang: Lang
): string {
  const t = COPY[lang];
  const divider = '──────────────────────────────────────────────────';
  const lines: string[] = [];

  lines.push(data.topSummaryHeadline);
  if (data.topSummaryMixLine) {
    lines.push(data.topSummaryMixLine);
  }
  lines.push(divider);
  lines.push(data.brand);
  lines.push(data.reportHeading);
  lines.push(
    `${lang === 'ar' ? 'النشاط التجاري:' : 'Business:'} ${data.businessName}`
  );
  lines.push(
    `${lang === 'ar' ? 'تاريخ التقرير:' : 'Report Date:'} ${
      data.dateFormatted
    }`
  );
  lines.push(divider);
  lines.push('');

  lines.push(
    `${lang === 'ar' ? 'اسم الخطة:' : 'Plan Name:'} ${data.modelTitle}`
  );
  if (data.modelDescription) {
    lines.push(data.modelDescription);
  }
  lines.push('');

  lines.push(lang === 'ar' ? '١. الملخص التنفيذي' : '1. Executive Summary');
  lines.push(`• ${data.objectiveTitle}: ${data.objectiveValueFormatted}`);
  lines.push(
    `• ${lang === 'ar' ? 'حالة الخطة:' : 'Plan Status:'} ${data.statusLabel}`
  );
  if (data.delivery.enabled) {
    lines.push(
      `• ${
        lang === 'ar'
          ? 'إجمالي تكلفة التوصيل المتوقعة:'
          : 'Total Expected Delivery Cost:'
      } ${data.delivery.totalDeliveryCostFormatted} (${
        lang === 'ar' ? 'بمتوسط' : 'at'
      } ${data.delivery.costPerUnitFormatted} ${
        lang === 'ar' ? 'للوحدة' : 'per unit'
      })`
    );
  }
  if (data.objectiveSubtitle) {
    lines.push(`• ${data.objectiveSubtitle}`);
  }
  lines.push('');

  lines.push(
    lang === 'ar' ? '٢. التخصيص الأمثل للكميات' : '2. Recommended Allocations'
  );
  data.allocations.forEach((item, idx) => {
    const num = formatNum(idx + 1, lang, 0);
    const qtyUnit = item.unit ? ` ${item.unit}` : '';
    lines.push(
      `${num}. ${item.name}: ${item.quantityFormatted}${qtyUnit} (${item.contributionFormatted})`
    );
  });
  lines.push('');

  lines.push(
    lang === 'ar'
      ? '٣. ملخص استخدام الموارد والالتزامات'
      : '3. Resource & Commitment Usage'
  );
  data.resources.forEach((res, idx) => {
    const num = formatNum(idx + 1, lang, 0);
    lines.push(
      `${num}. ${res.name} | ${res.relationLabel}: ${res.targetFormatted} | ${
        lang === 'ar' ? 'المستخدم:' : 'Used:'
      } ${res.actualFormatted} | ${
        lang === 'ar' ? 'المتبقي:' : 'Remaining:'
      } ${res.remainingFormatted} | ${res.utilizationNote}`
    );
  });

  lines.push('');
  lines.push(
    lang === 'ar'
      ? '٤. كفاءة القرار وعنق الزجاجة'
      : '4. Decision Efficiency & Bottleneck'
  );
  lines.push(
    `• ${t.insightRoiTitle}: ${data.insights.roiHeadline} (${data.insights.timingLabel})`
  );
  lines.push(
    `• ${t.insightBottleneckTitle}: ${data.insights.bottleneckHeadline}`
  );

  lines.push('');
  lines.push(divider);
  lines.push(
    lang === 'ar'
      ? 'تم تجهيز التقرير عبر ميزان.'
      : 'Generated by Mizan.'
  );

  return lines.join('\n');
}

export function downloadTextReport(
  content: string,
  filename = 'Mizan-Decision-Report.txt'
): void {
  const bom = '\uFEFF';
  const blob = new Blob([bom + content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadPdfReport(
  element: HTMLElement,
  filename = 'Mizan-Decision-Report.pdf'
): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    await document.fonts.ready;
  }

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
    windowWidth: 794,
  });

  const imgData = canvas.toDataURL('image/png');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidthMm = doc.internal.pageSize.getWidth();
  const pageHeightMm = doc.internal.pageSize.getHeight();
  const marginMm = 10;
  const contentWidthMm = pageWidthMm - marginMm * 2;
  const printableHeightMm = pageHeightMm - marginMm * 2;
  const imgHeightMm = (canvas.height * contentWidthMm) / canvas.width;

  let heightLeft = imgHeightMm;
  let positionY = marginMm;

  doc.addImage(
    imgData,
    'PNG',
    marginMm,
    positionY,
    contentWidthMm,
    imgHeightMm,
    undefined,
    'FAST'
  );
  heightLeft -= printableHeightMm;

  while (heightLeft > 1) {
    positionY -= printableHeightMm;
    doc.addPage();
    doc.addImage(
      imgData,
      'PNG',
      marginMm,
      positionY,
      contentWidthMm,
      imgHeightMm,
      undefined,
      'FAST'
    );
    heightLeft -= printableHeightMm;
  }

  doc.save(filename);
}
