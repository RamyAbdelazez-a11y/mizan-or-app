import {
  BusinessType,
  DecisionPillarId,
  DeliveryConfig,
  ORModel,
  OROptimizationResult,
} from '../types/or';
import { Lang } from './i18n';
import {
  offlineBuildModelFromText,
  offlineChatTurn,
  OfflineChatTurnResult,
} from './offlineCopilot';
import {
  formatPillarsBadge,
  getPillarMeta,
  offlineGenerateDomainModel,
} from './domainGenerator';
import {
  buildEffectiveSolverModel,
  createStarterModelForBusiness,
  DEFAULT_DELIVERY_CONFIG,
  inferBusinessTypeFromName,
} from './businessProfiles';
import { mergeModelWithDeliveryConfig } from './problemValidation';
import { solveORModel } from './orSolver';

export interface LocalPlanContext {
  businessName?: string;
  businessType?: BusinessType;
  pillar?: DecisionPillarId;
  pillars?: DecisionPillarId[];
  delivery?: DeliveryConfig;
}

export interface LocalPlanBuildResult {
  status: 'ok';
  model: ORModel;
  solveResult: OROptimizationResult;
  usedDomainFallback: boolean;
  elapsedMs: number;
}

function normalizeDigits(input: string): string {
  const arabicIndic = '٠١٢٣٤٥٦٧٨٩';
  const easternIndic = '۰۱۲۳۴۵۶۷۸۹';
  return input
    .replace(/[٠-٩]/g, (d) => String(arabicIndic.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(easternIndic.indexOf(d)))
    .replace(/،/g, ',')
    .replace(/٫/g, '.');
}

function countMeaningfulNumbers(rawText: string): number {
  const clean = normalizeDigits(rawText);
  const matches = clean.match(/\d+(?:,\d{3})*(?:\.\d+)?/g);
  return matches ? matches.length : 0;
}

/**
 * Detects short or general plan requests (e.g., "اديني خطة", "اعمل لي خطة",
 * "give me a plan") that do not supply concrete scenario numbers.
 */
export function isVaguePlanRequest(rawText: string): boolean {
  const trimmed = rawText.trim();
  if (!trimmed) return true;

  const numCount = countMeaningfulNumbers(trimmed);
  if (numCount === 0) return true;

  return /(اديني خطة|ادينى خطة|اعمل لي خطة|اعمل خطة|اعملي خطة|عايز خطة|محتاج خطة|اقترح خطة|جهزلي خطة|هات خطة|give me a plan|make a plan|create a plan|suggest a plan|build a plan)/i.test(
    trimmed
  ) && numCount < 2;
}

function buildSchedulingFallbackModel(
  businessName: string,
  pillars: DecisionPillarId[]
): ORModel {
  const trimmed = businessName.trim();
  const labelAr = trimmed && /[\u0600-\u06FF]/.test(trimmed) ? trimmed : trimmed || 'العمل';
  const labelEn = trimmed && /[A-Za-z]/.test(trimmed) ? trimmed : trimmed || 'Operations';
  const badgeAr = formatPillarsBadge(pillars, 'scheduling', 'ar');
  const badgeEn = formatPillarsBadge(pillars, 'scheduling', 'en');

  return {
    id: `local-sched-${Date.now()}`,
    pillar: 'scheduling',
    pillars,
    businessType: 'factory',
    businessName: trimmed || undefined,
    delivery: { ...DEFAULT_DELIVERY_CONFIG, enabled: false },
    nameAr: `${badgeAr}: ${labelAr}`,
    nameEn: `${badgeEn}: ${labelEn}`,
    descriptionAr: `خطة توزيع الورديات والموارد لنشاط «${labelAr}» لتغطية ساعات العمل بأقل تكلفة.`,
    descriptionEn: `Shift and team allocation plan for ${labelEn} covering daily demand at lowest cost.`,
    objectiveType: 'minimize',
    objectiveNameAr: 'إجمالي تكلفة التشغيل والورديات',
    objectiveNameEn: 'Total Shift & Staffing Cost',
    objectiveUnitAr: 'جنيه',
    objectiveUnitEn: 'EGP',
    variables: [
      {
        id: 'ls-v1',
        symbol: 'x1',
        nameAr: 'وردية الصباح',
        nameEn: 'Morning Shift',
        coefficient: 400,
        type: 'integer',
        unitAr: 'موظف',
        unitEn: 'staff',
      },
      {
        id: 'ls-v2',
        symbol: 'x2',
        nameAr: 'وردية المساء',
        nameEn: 'Evening Shift',
        coefficient: 520,
        type: 'integer',
        unitAr: 'موظف',
        unitEn: 'staff',
      },
      {
        id: 'ls-v3',
        symbol: 'x3',
        nameAr: 'وردية الذروة',
        nameEn: 'Peak Shift',
        coefficient: 650,
        type: 'integer',
        unitAr: 'موظف',
        unitEn: 'staff',
      },
    ],
    constraints: [
      {
        id: 'ls-c1',
        nameAr: 'ساعات التغطية اليومية المطلوبة',
        nameEn: 'Required Daily Coverage Hours',
        coefficients: [6, 6, 8],
        operator: '>=',
        rhs: 96,
      },
      {
        id: 'ls-c2',
        nameAr: 'الحد الأدنى لوردية الصباح',
        nameEn: 'Minimum Morning Shift',
        coefficients: [1, 0, 0],
        operator: '>=',
        rhs: 4,
      },
      {
        id: 'ls-c3',
        nameAr: 'الحد الأدنى لوردية المساء',
        nameEn: 'Minimum Evening Shift',
        coefficients: [0, 1, 0],
        operator: '>=',
        rhs: 3,
      },
      {
        id: 'ls-c4',
        nameAr: 'أقصى طاقة للفريق يومياً',
        nameEn: 'Maximum Daily Team Capacity',
        coefficients: [1, 1, 1],
        operator: '<=',
        rhs: 18,
      },
    ],
  };
}

/**
 * Generates a realistic, immediately solvable domain-tailored plan using the
 * user's onboarding Business Name, selected decision pillar(s), and delivery config.
 */
export function generateDomainTailoredPlan(
  context: LocalPlanContext = {}
): ORModel {
  const pillars: DecisionPillarId[] =
    context.pillars && context.pillars.length > 0
      ? context.pillars
      : [context.pillar ?? 'inventory'];
  const primaryPillar = context.pillar ?? pillars[0] ?? 'inventory';
  const businessName = (context.businessName ?? '').trim();

  const domainRes = offlineGenerateDomainModel(businessName, primaryPillar);
  let baseModel: ORModel;

  if (!domainRes.isEmptyCustom) {
    baseModel = {
      ...domainRes.model,
      id: `local-domain-${Date.now()}`,
      pillar: primaryPillar,
      pillars,
      businessName: businessName || domainRes.model.businessName,
    };
  } else if (primaryPillar === 'scheduling' && pillars.length === 1) {
    baseModel = buildSchedulingFallbackModel(businessName, pillars);
  } else {
    const inferredType: BusinessType =
      context.businessType ??
      (pillars.includes('production')
        ? 'factory'
        : pillars.includes('logistics')
        ? 'restaurant'
        : businessName
        ? inferBusinessTypeFromName(businessName)
        : getPillarMeta(primaryPillar).defaultBusinessType);

    const starter = createStarterModelForBusiness(inferredType);
    const labelAr =
      businessName && /[\u0600-\u06FF]/.test(businessName)
        ? businessName
        : businessName || starter.nameAr;
    const labelEn =
      businessName && /[A-Za-z]/.test(businessName)
        ? businessName
        : businessName || starter.nameEn;
    const badgeAr = formatPillarsBadge(pillars, primaryPillar, 'ar');
    const badgeEn = formatPillarsBadge(pillars, primaryPillar, 'en');

    baseModel = {
      ...starter,
      id: `local-starter-${Date.now()}`,
      pillar: primaryPillar,
      pillars,
      businessName: businessName || undefined,
      nameAr: businessName ? `${badgeAr}: ${labelAr}` : starter.nameAr,
      nameEn: businessName ? `${badgeEn}: ${labelEn}` : starter.nameEn,
    };
  }

  // Respect user delivery toggle, filling sensible domain defaults when the toggle is ON with blank fields
  const userDelivery = context.delivery;
  if (userDelivery) {
    const effectiveDelivery: DeliveryConfig = userDelivery.enabled
      ? {
          enabled: true,
          costPerUnit:
            userDelivery.costPerUnit > 0
              ? userDelivery.costPerUnit
              : baseModel.delivery?.costPerUnit || 25,
          maxDailyCapacity:
            userDelivery.maxDailyCapacity > 0
              ? userDelivery.maxDailyCapacity
              : baseModel.delivery?.maxDailyCapacity || 80,
          maxDeliveryBudget: null,
          costBlank: false,
          capBlank: false,
        }
      : {
          ...DEFAULT_DELIVERY_CONFIG,
          enabled: false,
        };

    return {
      ...baseModel,
      delivery: effectiveDelivery,
    };
  }

  if (pillars.includes('logistics') && baseModel.delivery) {
    return {
      ...baseModel,
      delivery: {
        ...baseModel.delivery,
        enabled: true,
        costBlank: false,
        capBlank: false,
      },
    };
  }

  return baseModel;
}

/**
 * 100% client-side, instant (< 20ms) natural-language OR parser + solver.
 * Handles both detailed scenarios with numbers and short/vague plan requests
 * ("اديني خطة", "اعمل لي خطة", etc.) without any network roundtrip.
 */
export function buildPlanLocallyInstant(
  rawPrompt: string,
  _lang: Lang,
  context: LocalPlanContext = {}
): LocalPlanBuildResult {
  const start = Date.now();
  const trimmed = rawPrompt.trim();

  if (isVaguePlanRequest(trimmed)) {
    const generated = generateDomainTailoredPlan(context);
    const solveResult = solveORModel(buildEffectiveSolverModel(generated));
    return {
      status: 'ok',
      model: generated,
      solveResult,
      usedDomainFallback: true,
      elapsedMs: Date.now() - start,
    };
  }

  const parsed = offlineBuildModelFromText(trimmed, {
    businessName: context.businessName,
    businessType: context.businessType,
    pillar: context.pillar,
  });

  const resolvedDelivery: DeliveryConfig | undefined = context.delivery
    ? context.delivery.enabled
      ? {
          enabled: true,
          costPerUnit:
            context.delivery.costPerUnit > 0
              ? context.delivery.costPerUnit
              : parsed.delivery?.costPerUnit ?? 0,
          maxDailyCapacity:
            context.delivery.maxDailyCapacity > 0
              ? context.delivery.maxDailyCapacity
              : parsed.delivery?.maxDailyCapacity ?? 0,
          maxDeliveryBudget: null,
          costBlank: false,
          capBlank: false,
        }
      : parsed.delivery?.enabled
      ? parsed.delivery
      : { ...DEFAULT_DELIVERY_CONFIG, enabled: false }
    : parsed.delivery;

  const finalModel = mergeModelWithDeliveryConfig(parsed, {
    businessName: context.businessName ?? parsed.businessName,
    businessType: parsed.businessType ?? context.businessType,
    pillar: context.pillar ?? parsed.pillar,
    pillars: context.pillars ?? parsed.pillars,
    delivery: resolvedDelivery,
  });

  const solveResult = solveORModel(buildEffectiveSolverModel(finalModel));
  return {
    status: 'ok',
    model: finalModel,
    solveResult,
    usedDomainFallback: false,
    elapsedMs: Date.now() - start,
  };
}

function formatLocalNum(val: number, lang: Lang): string {
  return Number(val.toFixed(2)).toLocaleString(
    lang === 'ar' ? 'ar-EG' : 'en-US',
    { maximumFractionDigits: 2 }
  );
}

function isPlaceholderModel(model: ORModel): boolean {
  return (
    model.variables.length === 0 ||
    model.variables.every(
      (v) => v.nameAr.trim() === '' && v.nameEn.trim() === ''
    )
  );
}

/**
 * 100% client-side, instant (< 20ms) conversational assistant turn.
 * Generates a domain-tailored plan on vague requests ("اديني خطة") or updates
 * numbers/constraints/scenarios locally without waiting on any backend API.
 */
export function runLocalChatTurn(
  userMessage: string,
  currentModel: ORModel,
  lang: Lang
): OfflineChatTurnResult {
  const trimmed = userMessage.trim();
  const numCount = countMeaningfulNumbers(trimmed);

  const isGreeting =
    /^(مرحبا|أهلا|اهلا|السلام|هاي|hello|hi|hey)\b/i.test(trimmed) &&
    !/(خطة|plan)/i.test(trimmed);

  if (isGreeting) {
    return {
      reply:
        lang === 'ar'
          ? 'أهلاً بيك! احكيلي مشكلتك بالأرقام أو اكتب «اديني خطة» وهظبطلك أحسن قرار فوراً.'
          : 'Hello! Describe your numbers or say "give me a plan" and I will compute the optimal plan right away.',
      shouldUpdateModel: false,
      updatedModel: null,
    };
  }

  // Handle vague plan prompts ("اديني خطة", "اعمل لي خطة", or any numberless plan request on an empty model)
  if (
    isVaguePlanRequest(trimmed) &&
    (/(خطة|توزيع|ابدأ|اقترح|جهز|احسب|plan|optimize|suggest|recommend|build|create|make)/i.test(
      trimmed
    ) ||
      isPlaceholderModel(currentModel))
  ) {
    const generated = generateDomainTailoredPlan({
      businessName: currentModel.businessName,
      businessType: currentModel.businessType,
      pillar: currentModel.pillar,
      pillars: currentModel.pillars,
      delivery: currentModel.delivery,
    });
    const solved = solveORModel(buildEffectiveSolverModel(generated));
    const unit =
      (lang === 'ar' ? generated.objectiveUnitAr : generated.objectiveUnitEn).trim() ||
      (lang === 'ar' ? 'جنيه' : 'EGP');
    const zVal = solved.objectiveValue
      ? formatLocalNum(solved.objectiveValue.decimal, lang)
      : '0';
    const bLabel =
      generated.businessName?.trim() ||
      (lang === 'ar' ? 'شغلك' : 'your business');

    const lines = generated.variables.map((v, idx) => {
      const qty = formatLocalNum(solved.variableValues[idx]?.decimal ?? 0, lang);
      const name =
        (lang === 'ar' ? v.nameAr : v.nameEn).trim() ||
        (lang === 'ar' ? `صنف ${idx + 1}` : `Item ${idx + 1}`);
      const u = (lang === 'ar' ? v.unitAr ?? '' : v.unitEn ?? '').trim();
      return `• ${name}: ${qty} ${u}`.trim();
    });

    const objLabel =
      generated.objectiveType === 'maximize'
        ? lang === 'ar'
          ? 'صافي المكسب المتوقع'
          : 'Expected Net Profit'
        : lang === 'ar'
        ? 'أقل تكلفة إجمالية'
        : 'Lowest Total Cost';

    const reply =
      lang === 'ar'
        ? `جهزتلك خطة فورية مناسبة لنشاط «${bLabel}»:\n\n${objLabel}: ${zVal} ${unit}\nالكميات المقترحة:\n${lines.join(
            '\n'
          )}`
        : `Here is an instant optimal plan tailored for "${bLabel}":\n\n${objLabel}: ${zVal} ${unit}\nRecommended Quantities:\n${lines.join(
            '\n'
          )}`;

    return {
      reply,
      shouldUpdateModel: true,
      updatedModel: generated,
    };
  }

  // If current model is still an empty placeholder and user typed numbers, build a fresh scenario directly
  if (isPlaceholderModel(currentModel) && numCount >= 2) {
    const built = buildPlanLocallyInstant(trimmed, lang, {
      businessName: currentModel.businessName,
      businessType: currentModel.businessType,
      pillar: currentModel.pillar,
      pillars: currentModel.pillars,
      delivery: currentModel.delivery,
    });
    const m = built.model;
    const solved = built.solveResult;
    const unit =
      (lang === 'ar' ? m.objectiveUnitAr : m.objectiveUnitEn).trim() ||
      (lang === 'ar' ? 'جنيه' : 'EGP');
    const zVal = solved.objectiveValue
      ? formatLocalNum(solved.objectiveValue.decimal, lang)
      : '0';
    const lines = m.variables.map((v, idx) => {
      const qty = formatLocalNum(solved.variableValues[idx]?.decimal ?? 0, lang);
      const name =
        (lang === 'ar' ? v.nameAr : v.nameEn).trim() ||
        (lang === 'ar' ? `صنف ${idx + 1}` : `Item ${idx + 1}`);
      const u = (lang === 'ar' ? v.unitAr ?? '' : v.unitEn ?? '').trim();
      return `• ${name}: ${qty} ${u}`.trim();
    });

    const objLabel =
      m.objectiveType === 'maximize'
        ? lang === 'ar'
          ? 'صافي المكسب المتوقع'
          : 'Expected Net Profit'
        : lang === 'ar'
        ? 'أقل تكلفة إجمالية'
        : 'Lowest Total Cost';

    const reply =
      lang === 'ar'
        ? `ظبّطت لك الخطة وحسبتها فوراً:\n\n${objLabel}: ${zVal} ${unit}\nالكميات المقترحة:\n${lines.join(
            '\n'
          )}`
        : `I built and solved your plan instantly:\n\n${objLabel}: ${zVal} ${unit}\nRecommended Quantities:\n${lines.join(
            '\n'
          )}`;

    return {
      reply,
      shouldUpdateModel: true,
      updatedModel: m,
    };
  }

  return offlineChatTurn(trimmed, currentModel, lang);
}
