import { DeliveryConfig, ORModel } from '../types/or';
import { DEFAULT_DELIVERY_CONFIG } from './businessProfiles';
import { Lang } from './i18n';

export type MissingInfoReason =
  | 'empty'
  | 'no_numbers'
  | 'missing_items'
  | 'missing_limits';

export interface CompletenessCheckResult {
  isComplete: boolean;
  missingReason?: MissingInfoReason;
  message?: string;
}

function normalizeDigitsForValidation(input: string): string {
  const arabicIndic = '٠١٢٣٤٥٦٧٨٩';
  const easternIndic = '۰۱۲۳۴۵۶۷۸۹';
  return input
    .replace(/[٠-٩]/g, (d) => String(arabicIndic.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(easternIndic.indexOf(d)))
    .replace(/،/g, ',')
    .replace(/٫/g, '.');
}

function extractMeaningfulNumbers(clean: string): number[] {
  const results: number[] = [];
  const regex =
    /(\d+(?:,\d{3})*(?:\.\d+)?)\s*(ألف|الاف|آلاف|الف|مليون|k|m)?/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(clean)) !== null) {
    const preceding = clean.slice(Math.max(0, match.index - 16), match.index);
    const following = clean.slice(
      regex.lastIndex,
      Math.min(clean.length, regex.lastIndex + 16)
    );
    const isItemOrdinalId =
      /(?:product|item|منتج|صنف|بند|عنصر|وجبة|x)\s*$/i.test(preceding) &&
      !/^(ألف|الاف|آلاف|الف|مليون|جنيه|دولار|ساعة|ساعات|كرتونة|علبة|قطعة|طلب|وحدة)/i.test(
        following.trim()
      );
    if (isItemOrdinalId) continue;

    const base = parseFloat(match[1].replace(/,/g, ''));
    if (!Number.isFinite(base)) continue;
    const unitWord = (match[2] ?? '').trim().toLowerCase();
    const mult =
      /^(ألف|الاف|آلاف|الف|k)$/i.test(unitWord)
        ? 1000
        : /^(مليون|million|m)$/i.test(unitWord)
        ? 1000000
        : 1;
    results.push(base * mult);
  }
  return results;
}

export function assessProblemDescriptionCompleteness(
  rawText: string,
  lang: Lang,
  delivery?: DeliveryConfig
): CompletenessCheckResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      isComplete: false,
      missingReason: 'empty',
      message:
        lang === 'ar'
          ? 'احكي مشكلتك بالأرقام الأول أو سجّلها بالمايك علشان نحسبلك أحسن خطة.'
          : 'Describe your problem with numbers or record with the mic first so we can calculate your best plan.',
    };
  }

  const clean = normalizeDigitsForValidation(trimmed);
  const numbers = extractMeaningfulNumbers(clean);

  const hasLimitKeyword =
    /(ميزانية|رأس مال|رأسمال|معايا|عندي|مخزن|سعة|مساحة|رفوف|أرفف|يشيل|طاقة|ساعات تشغيل|ساعات متاحة|الوقت المتاح|خامات|لا يزيد|لا يتجاوز|لا يقل|حد أقصى|حد أدنى|على الأقل|على الأكثر|بالضبط|بالظبط|أسطول|اسطول|مطلوب|إجمالي الطلبات|إجمالاً|budget|capital|capacity|warehouse|shelf|space|hours|raw material|at least|at most|no more than|no less than|maximum|minimum|max|min|quota|fleet|limit|available|total daily)/i.test(
      clean
    );
  const hasDeliveryCap =
    Boolean(delivery?.enabled) && Number(delivery?.maxDailyCapacity) > 0;
  const hasLimitSignal = hasLimitKeyword || hasDeliveryCap;

  const hasItemKeyword =
    /(ربح|مكسب|عائد|تكلف|سعر|شراء|قيمة|خسارة|مصروف|بـ\s*\d|profit|margin|earns|return|cost|price|fee|revenue)/i.test(
      clean
    );

  if (numbers.length === 0) {
    return {
      isComplete: false,
      missingReason: 'no_numbers',
      message:
        lang === 'ar'
          ? 'محتاجين أرقام أوضح علشان نحسب الخطة: اكتب الميزانية أو السعة المتاحة، ومكسب أو تكلفة كل صنف.'
          : 'We need clear numbers to optimize your plan: include your available budget or limit along with each item profit or cost.',
    };
  }

  if (hasLimitSignal && !hasItemKeyword) {
    return {
      isComplete: false,
      missingReason: 'missing_items',
      message:
        lang === 'ar'
          ? 'ناقص تحدد مكسب أو تكلفة كل صنف (مثلاً: الصنف الأول ربحه ٤٠ وتكلفته ١٥٠ جنيه) علشان نحسبلك أحسن توزيع.'
          : 'Please include the profit or cost per unit for each item (e.g., Item A earns 40 and costs 150) so we can optimize quantities.',
    };
  }

  if (hasItemKeyword && !hasLimitSignal) {
    return {
      isComplete: false,
      missingReason: 'missing_limits',
      message:
        lang === 'ar'
          ? 'ناقص تحدد الحد المتاح أو الشرط (مثلاً: الميزانية ٢٠ ألف جنيه أو سعة المخزن ١٠٠ وحدة أو الحد الأدنى للطلبات).'
          : 'Please specify an available limit or rule (such as budget, storage capacity, machine hours, or minimum required orders).',
    };
  }

  if (numbers.length < 2 || (!hasItemKeyword && !hasLimitSignal)) {
    return {
      isComplete: false,
      missingReason: 'no_numbers',
      message:
        lang === 'ar'
          ? 'وضّح في كلامك مكسب أو تكلفة كل صنف والحد المتاح للميزانية أو السعة علشان نحسب الخطة بدقة.'
          : 'Please specify each item profit or cost along with your budget or capacity limit to calculate the best plan.',
    };
  }

  return { isComplete: true };
}

export function mergeModelWithDeliveryConfig(
  extractedModel: ORModel,
  baseContext: {
    businessName?: string;
    businessType?: ORModel['businessType'];
    pillar?: ORModel['pillar'];
    pillars?: ORModel['pillars'];
    delivery?: DeliveryConfig;
  }
): ORModel {
  const cardDelivery = baseContext.delivery;
  const normalizedDelivery: DeliveryConfig = cardDelivery?.enabled
    ? {
        enabled: true,
        costPerUnit: Math.max(0, Number(cardDelivery.costPerUnit) || 0),
        maxDailyCapacity: Math.max(
          0,
          Number(cardDelivery.maxDailyCapacity) || 0
        ),
        maxDeliveryBudget: null,
        costBlank: false,
        capBlank: false,
      }
    : {
        ...DEFAULT_DELIVERY_CONFIG,
        enabled: false,
      };

  return {
    ...extractedModel,
    businessName: baseContext.businessName ?? extractedModel.businessName,
    businessType: extractedModel.businessType ?? baseContext.businessType,
    pillar: baseContext.pillar ?? extractedModel.pillar,
    pillars: baseContext.pillars ?? extractedModel.pillars,
    delivery: normalizedDelivery,
  };
}
