import {
  Constraint,
  ConstraintOperator,
  DecisionVariable,
  ORModel,
  OROptimizationResult,
} from '../types/or';
import { Lang } from './i18n';

function normalizeArabicDigits(input: string): string {
  const arabicIndic = '٠١٢٣٤٥٦٧٨٩';
  const easternIndic = '۰۱۲۳۴۵۶۷۸۹';
  return input
    .replace(/[٠-٩]/g, (d) => String(arabicIndic.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(easternIndic.indexOf(d)))
    .replace(/،/g, ',')
    .replace(/٫/g, '.');
}

function parseValueWithUnitMultiplier(textAfterNum: string): number {
  const lower = textAfterNum.trim().toLowerCase();
  if (/^(ألف|الاف|آلاف|الف|k\b)/i.test(lower)) return 1000;
  if (/^(مليون|million|m\b)/i.test(lower)) return 1000000;
  return 1;
}

interface ExtractedNumber {
  val: number;
  index: number;
  endIndex: number;
  context: string;
}

function extractNumbers(clean: string): ExtractedNumber[] {
  const numMatches: ExtractedNumber[] = [];
  const regex = /(\d+(?:,\d{3})*(?:\.\d+)?)\s*(ألف|الاف|آلاف|الف|مليون|k|m)?/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(clean)) !== null) {
    const base = parseFloat(m[1].replace(/,/g, ''));
    const mult = m[2] ? parseValueWithUnitMultiplier(m[2]) : 1;
    const start = Math.max(0, m.index - 28);
    const end = Math.min(clean.length, regex.lastIndex + 28);
    numMatches.push({
      val: base * mult,
      index: m.index,
      endIndex: regex.lastIndex,
      context: clean.slice(start, end),
    });
  }
  return numMatches;
}

export function offlineBuildModelFromText(
  prompt: string,
  context?: { businessName?: string; businessType?: ORModel['businessType']; pillar?: ORModel['pillar'] }
): ORModel {
  const clean = normalizeArabicDigits(prompt);
  const isMin = /(تقليل|تخفيض|أقل تكلفة|اقل تكلفة|minimize|min cost|lowest cost)/i.test(clean);
  const isShipping = /(شحن|توصيل|نقل|أسطول|اسطول|أقاليم|اقاليم|shipping|delivery|fleet|routes)/i.test(clean);
  const isFactory = /(مصنع|تصنيع|إنتاج|انتاج|ماكينة|ماكينات|ساعات تشغيل|خامات|factory|production|machine|hours|raw material)/i.test(clean);
  const isInteger = /(صحيح|أعداد صحيحة|اعداد صحيحة|كرتونة|علبة|عبوة|قطعة|طاولة|كرسي|وجبة|طلب|integer|whole|units|boxes|pieces)/i.test(clean);

  const numMatches = extractNumbers(clean);
  const hasArabic = /[\u0600-\u06FF]/.test(prompt);

  // Detect unit label from natural text
  let detectedUnitAr = isFactory ? 'قطعة' : 'وحدة';
  let detectedUnitEn = isFactory ? 'pieces' : 'units';
  if (/(علب|علبة|صيدلي|دواء|أدوية|مسكنات|فيتامين)/i.test(clean)) {
    detectedUnitAr = 'علبة';
    detectedUnitEn = 'boxes';
  } else if (/(كرتون|كرتونة|كراتين)/i.test(clean)) {
    detectedUnitAr = 'كرتونة';
    detectedUnitEn = 'cartons';
  } else if (/(وجب|وجبة|طبق)/i.test(clean)) {
    detectedUnitAr = 'وجبة';
    detectedUnitEn = 'meals';
  } else if (/(قطعة|قطع)/i.test(clean)) {
    detectedUnitAr = 'قطعة';
    detectedUnitEn = 'pieces';
  }

  // Specialized Shipping / Minimization heuristic (only when minimizing shipping routes)
  if (isMin && isShipping) {
    const itemCosts: number[] = [];
    const minQuotas: number[] = [];
    let fleetCap: number | null = null;
    let totalDemand: number | null = null;

    for (const item of numMatches) {
      const before = clean.slice(Math.max(0, item.index - 24), item.index);
      const after = clean.slice(item.endIndex, Math.min(clean.length, item.endIndex + 20));
      const ctx = before + ' ' + after;

      if (/(أسطول|اسطول|سعة قصوى|حد أقصى|أقصى سعة|fleet|capacity|max )/i.test(ctx)) {
        fleetCap = item.val;
      } else if (/(إجمالي الطلبات|إجمالاً|إجمالي|اجمالي|total daily|total orders|overall)/i.test(ctx)) {
        totalDemand = item.val;
      } else if (/(على الأقل|حد أدنى|أقل شيء|لا يقل|طلبات|quota|at least|minimum)/i.test(ctx)) {
        minQuotas.push(item.val);
      } else if (/(تكلف|شحن|توصيل|جنيه|cost|egp|per order)/i.test(ctx)) {
        itemCosts.push(item.val);
      }
    }

    if (itemCosts.length >= 2) {
      const count = Math.min(4, itemCosts.length);
      const namesAr = ['منطقة القاهرة', 'منطقة الدلتا', 'منطقة الصعيد', 'منطقة القناة'];
      const namesEn = ['Cairo Zone', 'Delta Zone', 'Upper Egypt Zone', 'Canal Zone'];
      const variables: DecisionVariable[] = Array.from({ length: count }, (_, idx) => ({
        id: `ai-v${idx + 1}`,
        symbol: `x${idx + 1}`,
        nameAr: namesAr[idx],
        nameEn: namesEn[idx],
        coefficient: itemCosts[idx],
        type: 'continuous',
        unitAr: 'طلب',
        unitEn: 'orders',
      }));

      const constraints: Constraint[] = [];
      for (let i = 0; i < Math.min(count, minQuotas.length); i++) {
        constraints.push({
          id: `ai-q${i + 1}`,
          nameAr: `الحد الأدنى لـ ${namesAr[i]}`,
          nameEn: `Minimum quota for ${namesEn[i]}`,
          coefficients: variables.map((_, j) => (j === i ? 1 : 0)),
          operator: '>=',
          rhs: minQuotas[i],
        });
      }
      if (totalDemand !== null) {
        constraints.push({
          id: 'ai-total',
          nameAr: 'إجمالي الطلبات اليومية المطلوبة',
          nameEn: 'Total Daily Required Orders',
          coefficients: variables.map(() => 1),
          operator: '>=',
          rhs: totalDemand,
        });
      }
      if (fleetCap !== null) {
        constraints.push({
          id: 'ai-fleet',
          nameAr: 'السعة القصوى لأسطول التوصيل',
          nameEn: 'Maximum Delivery Fleet Capacity',
          coefficients: variables.map(() => 1),
          operator: '<=',
          rhs: fleetCap,
        });
      }
      if (constraints.length === 0) {
        constraints.push({
          id: 'ai-min-total',
          nameAr: 'الحد الأدنى لإجمالي الطلبات',
          nameEn: 'Minimum Total Orders',
          coefficients: variables.map(() => 1),
          operator: '>=',
          rhs: 100,
        });
      }

      return {
        id: `custom-ai-${Date.now()}`,
        pillar: context?.pillar ?? 'logistics',
        businessName: context?.businessName,
        businessType: context?.businessType ?? 'restaurant',
        nameAr: 'خطة تقليل تكاليف الشحن',
        nameEn: 'Shipping Cost Minimization Plan',
        descriptionAr: hasArabic
          ? prompt.slice(0, 160)
          : 'خطة توزيع شحنات بأقل تكلفة تشغيلية مع استيفاء الحصص المطلوبة.',
        descriptionEn: !hasArabic
          ? prompt.slice(0, 160)
          : 'Delivery allocation plan minimizing total shipping cost while meeting quotas.',
        objectiveType: 'minimize',
        objectiveNameAr: 'إجمالي تكلفة الشحن',
        objectiveNameEn: 'Total Shipping Cost',
        objectiveUnitAr: 'جنيه',
        objectiveUnitEn: 'EGP',
        variables,
        constraints,
      };
    }
  }

  // Extract explicit item names from phrases like "علب مسكنات ربحها 20" or "المنتج الأول ربحه 40" or "Product A costs 150 with 40 profit"
  const extractedNamedItemsAr: string[] = [];
  const extractedNamedItemsEn: string[] = [];
  const arNameRegex =
    /(?:(?:بين|من|على|في)\s+|(?:^|[,،.\s]+)(?:و\s*)?)(?:علب|كراتين|قطع|وجبات|منتجات|أصناف)?\s*([\u0600-\u06FF]+(?:\s+[\u0600-\u06FF0-9]+){0,2}?)\s+(?:ربحها|ربحه|مكسبها|مكسبه|تكلفتها|تكلفته|سعرها|سعره)/g;
  let nm: RegExpExecArray | null;
  while ((nm = arNameRegex.exec(clean)) !== null) {
    const candidate = nm[1]
      .replace(/^(?:(?:بين|على|عن|في|إلى|من|و|علب|كراتين|قطع|وجبات|منتجات|أصناف)\s+)+/g, '')
      .trim();
    if (
      candidate.length >= 2 &&
      !/(معايا|عندي|ميزانية|سعة|أرفف|مخزن|المتاح|بحد|عايز|أوزعهم|كرتونة|علبة|قطعة|جنيه)/.test(candidate) &&
      !extractedNamedItemsAr.includes(candidate)
    ) {
      extractedNamedItemsAr.push(candidate);
    }
  }

  const enNameRegex =
    /([A-Za-z][A-Za-z0-9\s-]{1,24}?)\s+(?:costs?|earns?|has|profit)/gi;
  let em: RegExpExecArray | null;
  while ((em = enNameRegex.exec(clean)) !== null) {
    const candidate = em[1].replace(/^(and|or|with|between|the|for)\s+/i, '').trim();
    if (
      candidate.length >= 2 &&
      !/(budget|capacity|total|available|i have|workshop)/i.test(candidate) &&
      !extractedNamedItemsEn.includes(candidate)
    ) {
      extractedNamedItemsEn.push(candidate);
    }
  }

  // General Budget / Warehouse / Factory Profit-Maximization heuristic
  let budget = 20000;
  let capacity = 100;
  let hasBudget = false;
  let hasCapacity = false;
  const prodCosts: number[] = [];
  const prodProfits: number[] = [];
  const prodHours: number[] = [];
  let maxHours: number | null = null;
  let deliveryCostVal: number | null = null;
  let deliveryCapVal: number | null = null;
  const extraMinBounds: { targetIdx: number | null; val: number }[] = [];

  for (const item of numMatches) {
    const before = clean.slice(Math.max(0, item.index - 28), item.index);
    const after = clean.slice(item.endIndex, Math.min(clean.length, item.endIndex + 22));
    const ctx = before + ' ' + after;

    const costMatch = /(تكلف\S*|سعر\S*|شراء|خامات|cost|material)/gi;
    const profitMatch = /(ربح\S*|مكسب\S*|عائد\S*|profit|earns|margin)/gi;
    const hoursMatch = /(ساع\S*|وقت|تشغيل|hour)/gi;

    let lastCostIdx = -1;
    let mCost: RegExpExecArray | null;
    while ((mCost = costMatch.exec(before)) !== null) lastCostIdx = mCost.index;

    let lastProfitIdx = -1;
    let mProfit: RegExpExecArray | null;
    while ((mProfit = profitMatch.exec(before)) !== null) lastProfitIdx = mProfit.index;

    let lastHoursIdx = -1;
    let mHrs: RegExpExecArray | null;
    while ((mHrs = hoursMatch.exec(before)) !== null) lastHoursIdx = mHrs.index;

    const nearBefore = clean.slice(Math.max(0, item.index - 16), item.index);
    const nearAfter = clean.slice(item.endIndex, Math.min(clean.length, item.endIndex + 14));
    const nearCtx = nearBefore + ' ' + nearAfter;

    if (/(توصيل|دليفري|ديليفري|delivery|courier)/i.test(nearCtx)) {
      if (/(طاقة|سعة|أقصى|حد أقصى|capacity|max)/i.test(nearCtx)) {
        deliveryCapVal = item.val;
      } else {
        deliveryCostVal = item.val;
      }
    } else if (/(متاحة|الحد الأقصى|سقف|لا يتجاوز|إجمالاً|available|total hours|budget|معايا|ميزانية)/i.test(ctx) && /(ساع|تشغيل|hour)/i.test(nearCtx)) {
      maxHours = item.val;
    } else if (/(حد أدنى|الحد الأدنى|على الأقل|لا يقل عن|لا تقل عن|minimum|at least)/i.test(before)) {
      let targetIdx: number | null = null;
      const arIdx = extractedNamedItemsAr.findIndex((n) => before.includes(n));
      const enIdx = extractedNamedItemsEn.findIndex((n) =>
        before.toLowerCase().includes(n.toLowerCase())
      );
      if (arIdx >= 0) targetIdx = arIdx;
      else if (enIdx >= 0) targetIdx = enIdx;
      else if (/(الأول|اول|أ\b|first|item a|product a)/i.test(before)) targetIdx = 0;
      else if (/(الثاني|ثاني|ب\b|second|item b|product b)/i.test(before)) targetIdx = 1;
      extraMinBounds.push({ targetIdx, val: item.val });
    } else if (lastHoursIdx > Math.max(lastCostIdx, lastProfitIdx) && lastHoursIdx >= 0 && isFactory) {
      prodHours.push(item.val);
    } else if (lastCostIdx > lastProfitIdx && lastCostIdx >= 0) {
      prodCosts.push(item.val);
    } else if (lastProfitIdx > lastCostIdx && lastProfitIdx >= 0) {
      prodProfits.push(item.val);
    } else if (/(مخزن|سعة|رفوف|أرفف|يشيل|طاقة|وحدة إجمالاً|warehouse|shelf|capacity|space|كرتون|علبة)/i.test(nearCtx)) {
      capacity = item.val;
      hasCapacity = true;
    } else if (/(ميزانية|معايا|رأس مال|رأسمال|budget)/i.test(nearCtx) || (/(جنيه|egp)/i.test(nearCtx) && !hasBudget && item.val >= 500)) {
      budget = item.val;
      hasBudget = true;
    }
  }

  const count = Math.max(
    2,
    Math.min(
      4,
      Math.max(
        prodCosts.length,
        prodProfits.length,
        prodHours.length,
        extractedNamedItemsAr.length,
        extractedNamedItemsEn.length,
        2
      )
    )
  );
  const fallbackNamesAr = ['البند الأول', 'البند الثاني', 'البند الثالث', 'البند الرابع'];
  const fallbackNamesEn = ['Item A', 'Item B', 'Item C', 'Item D'];

  const variables: DecisionVariable[] = Array.from({ length: count }, (_, idx) => ({
    id: `ai-v${idx + 1}`,
    symbol: `x${idx + 1}`,
    nameAr: extractedNamedItemsAr[idx] ?? fallbackNamesAr[idx],
    nameEn: extractedNamedItemsEn[idx] ?? fallbackNamesEn[idx],
    coefficient: prodProfits[idx] ?? (idx === 0 ? 40 : idx === 1 ? 70 : 55),
    type: isInteger ? 'integer' : 'continuous',
    costPerUnit: prodCosts[idx] ?? (idx === 0 ? 150 : idx === 1 ? 250 : 200),
    unitAr: detectedUnitAr,
    unitEn: detectedUnitEn,
  }));

  const constraints: Constraint[] = [];
  if (hasBudget || prodCosts.length > 0 || !isFactory) {
    constraints.push({
      id: 'ai-c1',
      nameAr: 'الميزانية المتاحة',
      nameEn: 'Available Budget',
      coefficients: variables.map((v) => v.costPerUnit ?? 100),
      operator: '<=',
      rhs: budget,
    });
  }

  if (maxHours !== null && prodHours.length > 0) {
    constraints.push({
      id: 'ai-c-hours',
      nameAr: 'ساعات التشغيل المتاحة',
      nameEn: 'Available Machine Hours',
      coefficients: variables.map((_, i) => prodHours[i] ?? 2),
      operator: '<=',
      rhs: maxHours,
    });
  }

  if (hasCapacity || constraints.length === 0 || !maxHours) {
    constraints.push({
      id: 'ai-c2',
      nameAr: isFactory ? 'الطاقة الإنتاجية القصوى' : 'السعة الاستيعابية المتاحة',
      nameEn: isFactory ? 'Maximum Production Capacity' : 'Available Storage Capacity',
      coefficients: variables.map(() => 1),
      operator: '<=',
      rhs: capacity,
    });
  }

  extraMinBounds.forEach((mb, mIdx) => {
    const targetVar = mb.targetIdx !== null ? variables[mb.targetIdx] : null;
    constraints.push({
      id: `ai-min-${mIdx + 1}`,
      nameAr: targetVar ? `الحد الأدنى لـ ${targetVar.nameAr}` : 'الحد الأدنى المطلوب',
      nameEn: targetVar ? `Minimum for ${targetVar.nameEn}` : 'Minimum Required Total',
      coefficients: variables.map((_, j) =>
        mb.targetIdx !== null ? (j === mb.targetIdx ? 1 : 0) : 1
      ),
      operator: '>=',
      rhs: mb.val,
    });
  });

  return {
    id: `custom-ai-${Date.now()}`,
    pillar: context?.pillar,
    businessName: context?.businessName,
    businessType: context?.businessType,
    delivery:
      deliveryCostVal !== null || deliveryCapVal !== null
        ? {
            enabled: true,
            costPerUnit: deliveryCostVal ?? 25,
            maxDailyCapacity: deliveryCapVal ?? 100,
            maxDeliveryBudget: null,
          }
        : undefined,
    nameAr: isFactory ? 'خطة إنتاج مخصصة' : 'خطة توزيع الموارد والميزانية',
    nameEn: isFactory ? 'Custom Production Plan' : 'Resource & Budget Allocation Plan',
    descriptionAr: hasArabic
      ? prompt.slice(0, 160)
      : 'نموذج تحسين موارد وميزانية مستخلص من الوصف المرفق.',
    descriptionEn: !hasArabic
      ? prompt.slice(0, 160)
      : 'Custom resource and budget optimization model extracted from scenario text.',
    objectiveType: isMin ? 'minimize' : 'maximize',
    objectiveNameAr: isMin ? 'إجمالي التكلفة' : 'صافي الربح المتوقع',
    objectiveNameEn: isMin ? 'Total Cost' : 'Expected Net Profit',
    objectiveUnitAr: 'جنيه',
    objectiveUnitEn: 'EGP',
    variables,
    constraints,
  };
}

function normalizeToken(s: string): string {
  return normalizeArabicDigits(s)
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim();
}

const STOP_WORDS = new Set([
  'المنتج',
  'منتج',
  'الصنف',
  'صنف',
  'البند',
  'بند',
  'عنصر',
  'العنصر',
  'وحدة',
  'وحدات',
  'كجم',
  'لتر',
  'طلب',
  'طلبات',
  'شحنات',
  'جملة',
  'product',
  'item',
  'unit',
  'units',
  'orders',
  'order',
]);

function detectVariableIndices(
  cleanNorm: string,
  variables: DecisionVariable[]
): number[] {
  const matched = new Set<number>();

  // 1. Direct full-name & token matching
  variables.forEach((v, idx) => {
    const fullAr = normalizeToken(v.nameAr);
    const fullEn = normalizeToken(v.nameEn);
    if (
      (fullAr.length >= 2 && cleanNorm.includes(fullAr)) ||
      (fullEn.length >= 2 && cleanNorm.includes(fullEn))
    ) {
      matched.add(idx);
      return;
    }

    const arTokens = fullAr
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
    const enTokens = fullEn
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

    const allTokens = [...arTokens, ...enTokens];
    for (const tok of allTokens) {
      const bare = tok.startsWith('ال') && tok.length > 3 ? tok.slice(2) : tok;
      if (cleanNorm.includes(tok) || (bare.length >= 2 && cleanNorm.includes(bare))) {
        matched.add(idx);
        break;
      }
    }
  });

  // 2. Ordinal, numbered & letter references
  const ordinalPatterns: [RegExp, number][] = [
    [/(?:الأول|الاول|أول|اول|first|\bx1\b|\ba\b|(?:منتج|صنف|بند|عنصر|product|item)\s*(?:أ|1)\b)/i, 0],
    [/(?:الثاني|التاني|ثاني|تاني|second|\bx2\b|\bb\b|(?:منتج|صنف|بند|عنصر|product|item)\s*(?:ب|2)\b)/i, 1],
    [/(?:الثالث|التالت|ثالث|تالت|third|\bx3\b|\bc\b|(?:منتج|صنف|بند|عنصر|product|item)\s*(?:ج|3)\b)/i, 2],
    [/(?:الرابع|رابع|fourth|\bx4\b|\bd\b|(?:منتج|صنف|بند|عنصر|product|item)\s*(?:د|4)\b)/i, 3],
  ];
  for (const [pat, idx] of ordinalPatterns) {
    if (idx < variables.length && pat.test(cleanNorm)) {
      matched.add(idx);
    }
  }

  return Array.from(matched).sort((a, b) => a - b);
}

export function offlineParseConstraintFromText(
  sentence: string,
  variables: DecisionVariable[],
  _lang: Lang
): Constraint {
  const clean = normalizeArabicDigits(sentence.trim());
  const cleanNorm = normalizeToken(clean);

  // Determine operator
  let operator: ConstraintOperator = '<=';
  const hasMinPhrase =
    /(لا يقل|على الأقل|على الاقل|بحد أدنى|بحد ادنى|الحد الأدنى|الحد الادنى|أكثر من أو يساوي|اكثر من او يساوي|ما لا يقل|at least|minimum|no less than|not less than|>=)/i.test(
      clean
    );
  const hasMaxPhrase =
    /(لا يتجاوز|لا يزيد|لا يستوعب أكثر من|لا يستوعب اكثر من|بحد أقصى|بحد اقصى|الحد الأقصى|الحد الاقصى|سقف|على الأكثر|على الاكثر|ما لا يتجاوز|at most|maximum|cannot exceed|no more than|up to|<=)/i.test(
      clean
    );
  const hasExactPhrase =
    /(بالضبط|يساوي بالضبط|يساوي|exactly|equal to|must equal|must be exactly|=)/i.test(
      clean
    );

  if (hasMinPhrase && !hasMaxPhrase) {
    operator = '>=';
  } else if (hasExactPhrase && !hasMinPhrase && !hasMaxPhrase) {
    operator = '=';
  } else if (hasMaxPhrase) {
    operator = '<=';
  } else if (/(أكثر من|اكثر من|more than|above)/i.test(clean)) {
    operator = '>=';
  }

  const allNums = extractNumbers(clean);
  // Filter out numbers that are item identifiers (e.g. "Product 1", "منتج 2", "x1")
  const valueNums = allNums.filter((n) => {
    const preceding = clean.slice(Math.max(0, n.index - 14), n.index);
    return !/(?:product|item|منتج|صنف|بند|عنصر|x)\s*$/i.test(preceding);
  });
  const nums = valueNums.length > 0 ? valueNums : allNums;
  const rhs = nums.length > 0 ? nums[nums.length - 1].val : 100;

  const isAggregate =
    /(إجمالاً|اجمالاً|إجمالي|اجمالي|معاً|معا|كلها|الكل|مجموع|المخزن|السعة|الميزانية|الطاقة|total|combined|all|together|warehouse|budget|capacity)/i.test(
      clean
    );
  const matchedIndices = detectVariableIndices(cleanNorm, variables);

  let coefficients: number[];

  if (nums.length >= 2 && matchedIndices.length >= 2) {
    coefficients = variables.map((_, idx) => (matchedIndices.includes(idx) ? 1 : 0));
    const weightNums = nums.slice(0, -1);
    if (weightNums.length >= matchedIndices.length) {
      matchedIndices.forEach((varIdx, k) => {
        if (weightNums[k]) {
          coefficients[varIdx] = weightNums[k].val;
        }
      });
    }
  } else if (matchedIndices.length >= 1 && !isAggregate) {
    coefficients = variables.map((_, idx) => (matchedIndices.includes(idx) ? 1 : 0));
  } else if (
    /(ميزانية|budget|تكلفة إجمالية|total cost)/i.test(clean) &&
    variables.some((v) => typeof v.costPerUnit === 'number' && v.costPerUnit > 0)
  ) {
    coefficients = variables.map((v) => v.costPerUnit ?? 1);
  } else {
    coefficients = variables.map(() => 1);
  }

  const isInputArabic = /[\u0600-\u06FF]/.test(sentence);
  const cleanSnippet = sentence.trim().slice(0, 64);

  const buildFallbackLabel = (targetLang: 'ar' | 'en') => {
    const varNames =
      matchedIndices.length > 0 && !isAggregate
        ? matchedIndices
            .map((i) => (targetLang === 'ar' ? variables[i].nameAr : variables[i].nameEn))
            .join(targetLang === 'ar' ? ' و' : ' & ')
        : targetLang === 'ar'
        ? 'الإجمالي'
        : 'Total';

    if (targetLang === 'ar') {
      const opWord =
        operator === '<=' ? 'حد أقصى' : operator === '>=' ? 'حد أدنى' : 'يساوي';
      return `${opWord}: ${varNames}`;
    }
    const opWordEn =
      operator === '<=' ? 'Max limit' : operator === '>=' ? 'Min quota' : 'Exact';
    return `${opWordEn}: ${varNames}`;
  };

  return {
    id: `rule-${Date.now()}`,
    nameAr: isInputArabic ? cleanSnippet : buildFallbackLabel('ar'),
    nameEn: !isInputArabic ? cleanSnippet : buildFallbackLabel('en'),
    coefficients,
    operator,
    rhs,
  };
}

export function offlineInterpretSolution(
  model: ORModel,
  result: OROptimizationResult,
  lang: Lang
): string {
  if (result.status === 'infeasible') {
    return lang === 'ar'
      ? `النموذج "${model.nameAr}" غير ممكن لأن تقاطع القيود الحالية لا يترك أي منطقة حلول مشتركة. راجع قيود الحد الأدنى مقابل سعة الموارد أو خفّف أحد القيود الحاكمة.`
      : `The model "${model.nameEn}" is Infeasible because the constraints cannot be simultaneously satisfied. Relax one of the minimum quotas or expand resource capacities.`;
  }

  if (result.status === 'unbounded') {
    return lang === 'ar'
      ? `النموذج غير محدود: يمكن تحسين الهدف إلى ما لا نهاية لعدم وجود قيود سقفية كافية على الكميات.`
      : `The model is Unbounded: the objective can improve indefinitely due to missing upper resource constraints.`;
  }

  const zStr = result.objectiveValue
    ? Number(result.objectiveValue.decimal.toFixed(2)).toLocaleString(
        lang === 'ar' ? 'ar-EG' : 'en-US'
      )
    : '0';
  const allocs = model.variables
    .map((v, i) => {
      const valNum = result.variableValues[i]
        ? Number(result.variableValues[i].decimal.toFixed(2)).toLocaleString(
            lang === 'ar' ? 'ar-EG' : 'en-US'
          )
        : '0';
      return lang === 'ar'
        ? `${v.nameAr} = ${valNum} ${v.unitAr ?? ''}`
        : `${v.nameEn} = ${valNum} ${v.unitEn ?? ''}`;
    })
    .join(' · ');

  const bindingDuals = result.dualModel.dualVariables
    .filter((d) => d.isBinding && d.shadowPrice && Math.abs(d.shadowPrice.decimal) > 1e-7)
    .map((d) => {
      const spVal = Number(d.shadowPrice!.decimal.toFixed(2)).toLocaleString(
        lang === 'ar' ? 'ar-EG' : 'en-US'
      );
      return lang === 'ar'
        ? `• ${d.primalConstraintNameAr}: القيمة الحدية للمورد = ${spVal} (كل وحدة إضافية تغيّر ${model.objectiveNameAr} بمقدار ${spVal} ${model.objectiveUnitAr}).`
        : `• ${d.primalConstraintNameEn}: Marginal Resource Value = ${spVal} (each extra unit changes ${model.objectiveNameEn} by ${spVal} ${model.objectiveUnitEn}).`;
    });

  const nonBinding = result.dualModel.dualVariables.filter((d) => !d.isBinding);

  if (lang === 'ar') {
    return [
      `الملخص التنفيذي (${model.objectiveType === 'maximize' ? 'تعظيم العائد' : 'تقليل التكلفة'}):`,
      `القيمة المثلى لـ ${model.objectiveNameAr} هي ${zStr} ${model.objectiveUnitAr}.`,
      `التخصيص الأمثل: ${allocs}.`,
      bindingDuals.length > 0
        ? `\nالقيود الحاكمة والأثر الحدي للموارد:\n${bindingDuals.join('\n')}`
        : '',
      nonBinding.length > 0
        ? `\nالقيود غير الحاكمة (بها فائض): ${nonBinding.map((d) => d.primalConstraintNameAr).join('، ')} — لا توجد حاجة لتوسيعها حالياً.`
        : '',
      result.isIntegerModel && result.lpRelaxationObjectiveValue
        ? `\nملاحظة الأعداد الصحيحة: التقدير المستمر كان ${Number(result.lpRelaxationObjectiveValue.decimal.toFixed(2)).toLocaleString('ar-EG')}، وبعد ضبط الأعداد الصحيحة استقر القرار عند ${zStr}.`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `Executive Summary (${model.objectiveType === 'maximize' ? 'Maximize Profit' : 'Minimize Cost'}):`,
    `Optimal ${model.objectiveNameEn} is ${zStr} ${model.objectiveUnitEn}.`,
    `Optimal Allocation: ${allocs}.`,
    bindingDuals.length > 0
      ? `\nBinding Constraints & Shadow Prices:\n${bindingDuals.join('\n')}`
      : '',
    nonBinding.length > 0
      ? `\nNon-Binding Constraints (with slack/surplus): ${nonBinding.map((d) => d.primalConstraintNameEn).join(', ')} — Shadow price is 0.`
      : '',
    result.isIntegerModel && result.lpRelaxationObjectiveValue
      ? `\nIntegrality Gap: Continuous LP Relaxation was ${result.lpRelaxationObjectiveValue.smartStr}; Branch & Bound converged to exact integer optimum ${zStr}.`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

import { solveORModel } from './orSolver';
import {
  buildEffectiveSolverModel,
  calculateDeliverySummary,
  DEFAULT_DELIVERY_CONFIG,
} from './businessProfiles';

export interface OfflineChatTurnResult {
  reply: string;
  shouldUpdateModel: boolean;
  updatedModel: ORModel | null;
}

function formatChatNum(val: number, lang: Lang): string {
  return Number(val.toFixed(2)).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US', {
    maximumFractionDigits: 2,
  });
}

function buildConversationalSummary(
  model: ORModel,
  lang: Lang,
  introAr: string,
  introEn: string
): string {
  const effectiveModel = buildEffectiveSolverModel(model);
  const solved = solveORModel(effectiveModel);
  const deliverySummary = calculateDeliverySummary(model, solved);
  const unit = (lang === 'ar' ? model.objectiveUnitAr : model.objectiveUnitEn).trim() || (lang === 'ar' ? 'جنيه' : 'EGP');

  if (solved.status === 'infeasible') {
    return lang === 'ar'
      ? `${introAr}\n\nالشروط الحالية متعارضة ومفيش خطة تجمعهم كلهم. جرّب تخفف حد أدنى أو تزود الميزانية وهحسبلك الخطة تاني فوراً.`
      : `${introEn}\n\nWith these limits, the constraints conflict and cannot all be satisfied simultaneously. Try relaxing a minimum rule or expanding capacity and I will recalculate.`;
  }

  if (solved.status === 'unbounded') {
    return lang === 'ar'
      ? `${introAr}\n\nالنتيجة مفتوحة بدون سقف على الكميات. ضيف حد أقصى للميزانية أو السعة وهحسبلك الخطة فوراً.`
      : `${introEn}\n\nThe solution is unbounded because there is no upper capacity limit. Add a maximum budget or capacity rule and I will recalculate.`;
  }

  const objLabel =
    model.objectiveType === 'maximize'
      ? lang === 'ar'
        ? 'صافي المكسب المتوقع'
        : 'Expected Net Profit'
      : lang === 'ar'
      ? 'أقل تكلفة إجمالية'
      : 'Lowest Total Cost';

  const zVal = solved.objectiveValue
    ? formatChatNum(solved.objectiveValue.decimal, lang)
    : '0';

  const deliveryLine = deliverySummary.enabled
    ? lang === 'ar'
      ? `\nإجمالي مصاريف التوصيل: ${formatChatNum(
          deliverySummary.totalDeliveryCost,
          'ar'
        )} ${unit}`
      : `\nTotal Delivery Cost: ${formatChatNum(
          deliverySummary.totalDeliveryCost,
          'en'
        )} ${unit}`
    : '';

  const itemsLines = model.variables.map((v, i) => {
    const qty = solved.variableValues[i]
      ? formatChatNum(solved.variableValues[i].decimal, lang)
      : '0';
    const itemName =
      (lang === 'ar' ? v.nameAr : v.nameEn).trim() ||
      (lang === 'ar' ? `صنف ${formatChatNum(i + 1, 'ar')}` : `Item ${i + 1}`);
    const itemUnit = (lang === 'ar' ? v.unitAr ?? '' : v.unitEn ?? '').trim();
    return `• ${itemName}: ${qty} ${itemUnit}`.trim();
  });

  if (lang === 'ar') {
    return `${introAr}\n\n${objLabel}: ${zVal} ${unit}${deliveryLine}\nالكميات المقترحة:\n${itemsLines.join(
      '\n'
    )}`;
  }

  return `${introEn}\n\n${objLabel}: ${zVal} ${unit}${deliveryLine}\nRecommended Quantities:\n${itemsLines.join(
    '\n'
  )}`;
}

function pickTargetNumberFromTweak(clean: string): number | null {
  // Handle "X بدل Y" or "X instead of Y" -> target is X
  const beforeInstead = clean.split(/(?:بدل|بدلاً من|بدلا من|instead of|rather than)/i)[0];
  const numsBefore = extractNumbers(beforeInstead);
  if (numsBefore.length > 0) {
    return numsBefore[numsBefore.length - 1].val;
  }
  const allNums = extractNumbers(clean);
  return allNums.length > 0 ? allNums[allNums.length - 1].val : null;
}

export function offlineChatTurn(
  userMessage: string,
  currentModel: ORModel,
  lang: Lang
): OfflineChatTurnResult {
  const clean = normalizeArabicDigits(userMessage.trim());
  const cleanNorm = normalizeToken(clean);
  const nums = extractNumbers(clean);

  // Detect if user describes a complete new scenario (>= 3 profit/cost keywords or >= 4 numbers with scenario intro)
  const profitCostHits = (
    clean.match(/(ربح\S*|تكلف\S*|سعر\S*|profit|cost|price)/gi) || []
  ).length;
  const looksLikeFullScenario =
    profitCostHits >= 3 ||
    (/(معايا|لدي|عندي|مصنع|أريد تقليل|i have|a workshop|minimize daily)/i.test(
      clean
    ) &&
      nums.length >= 4);

  if (looksLikeFullScenario) {
    const built = offlineBuildModelFromText(userMessage);
    if (currentModel.businessType) {
      built.businessType = currentModel.businessType;
    }
    if (currentModel.businessName) {
      built.businessName = currentModel.businessName;
    }
    const reply = buildConversationalSummary(
      built,
      lang,
      `ظبّطت لك خطة فيها ${formatChatNum(
        built.variables.length,
        'ar'
      )} أصناف و${formatChatNum(built.constraints.length, 'ar')} شروط.`,
      `I structured a plan with ${built.variables.length} items and ${built.constraints.length} rules.`
    );
    return { reply, shouldUpdateModel: true, updatedModel: built };
  }

  // Handle disabling delivery explicitly
  const mentionsDelivery = /(توصيل|دليفري|ديليفري|delivery|courier)/i.test(clean);
  const wantsDisableDelivery =
    mentionsDelivery &&
    /(الغي|ألغ|الغاء|إلغاء|وقف|أوقف|ايقاف|إيقاف|بدون|عطل|عطّل|disable|turn off|remove|stop|without)/i.test(
      clean
    );
  if (wantsDisableDelivery) {
    const cloned: ORModel = {
      ...currentModel,
      delivery: {
        ...(currentModel.delivery ?? DEFAULT_DELIVERY_CONFIG),
        enabled: false,
      },
      variables: currentModel.variables.map((v) => ({ ...v })),
      constraints: currentModel.constraints.map((c) => ({
        ...c,
        coefficients: [...c.coefficients],
      })),
    };
    const reply = buildConversationalSummary(
      cloned,
      lang,
      'وقّفت التوصيل وحسبتلك الخطة من تاني.',
      'Turned off delivery cost and recalculated the plan.'
    );
    return { reply, shouldUpdateModel: true, updatedModel: cloned };
  }

  // Handle enabling / tweaking delivery settings when delivery is mentioned with numbers or enable verb
  const wantsEnableDelivery =
    mentionsDelivery &&
    /(شغل|شغّل|فعل|فعّل|أضف|اضف|تفعيل|تشغيل|عندنا|يوجد|enable|turn on|activate|add|offer)/i.test(
      clean
    );

  if (mentionsDelivery && (nums.length > 0 || wantsEnableDelivery)) {
    const baseDelivery = currentModel.delivery ?? { ...DEFAULT_DELIVERY_CONFIG };
    const nextDelivery = { ...baseDelivery, enabled: true, costBlank: false, capBlank: false };
    const beforeInstead = clean.split(
      /(?:بدل|بدلاً من|بدلا من|instead of|rather than)/i
    )[0];
    const targetNums = extractNumbers(beforeInstead);
    const activeNums = targetNums.length > 0 ? targetNums : nums;

    let updatedCost = false;
    let updatedCap = false;
    let updatedBudget = false;

    for (const item of activeNums) {
      const before = clean.slice(Math.max(0, item.index - 30), item.index);
      const afterUnit = clean.slice(
        item.endIndex,
        Math.min(clean.length, item.endIndex + 10)
      );

      const findLastMatch = (re: RegExp) => {
        let idx = -1;
        let m: RegExpExecArray | null;
        while ((m = re.exec(before)) !== null) idx = m.index;
        return idx;
      };

      const budgetIdx = findLastMatch(/(ميزانية|budget)/gi);
      const capIdx = findLastMatch(
        /(طاقة|سعة|حد أقصى|أقصى|يومي|capacity|cap|daily|max)/gi
      );
      const costIdx = findLastMatch(
        /(تكلف\S*|سعر\S*|مصاريف|للوحدة|للطلب|cost|fee|price|per unit|per order)/gi
      );

      const maxIdx = Math.max(budgetIdx, capIdx, costIdx);
      if (maxIdx >= 0) {
        if (budgetIdx === maxIdx) {
          nextDelivery.maxDeliveryBudget = item.val;
          updatedBudget = true;
        } else if (capIdx === maxIdx) {
          nextDelivery.maxDailyCapacity = item.val;
          updatedCap = true;
        } else {
          nextDelivery.costPerUnit = item.val;
          updatedCost = true;
        }
      } else if (/(طلب|orders?)/i.test(afterUnit)) {
        nextDelivery.maxDailyCapacity = item.val;
        updatedCap = true;
      } else if (/(جنيه|egp)/i.test(afterUnit)) {
        nextDelivery.costPerUnit = item.val;
        updatedCost = true;
      }
    }

    if (!updatedCost && !updatedCap && !updatedBudget && activeNums.length > 0) {
      nextDelivery.costPerUnit = activeNums[0].val;
      updatedCost = true;
    }

    const cloned: ORModel = {
      ...currentModel,
      delivery: nextDelivery,
      variables: currentModel.variables.map((v) => ({ ...v })),
      constraints: currentModel.constraints.map((c) => ({
        ...c,
        coefficients: [...c.coefficients],
      })),
    };

    const reply = buildConversationalSummary(
      cloned,
      lang,
      `ظبّطت التوصيل (${formatChatNum(
        nextDelivery.costPerUnit,
        'ar'
      )} للطلب، وأقصى عدد ${formatChatNum(
        nextDelivery.maxDailyCapacity,
        'ar'
      )} طلب).`,
      `Updated delivery (${formatChatNum(
        nextDelivery.costPerUnit,
        'en'
      )} per order, max ${formatChatNum(
        nextDelivery.maxDailyCapacity,
        'en'
      )} orders) and recalculated.`
    );
    return { reply, shouldUpdateModel: true, updatedModel: cloned };
  }

  // Check if user asks about the current model without changing numbers
  if (nums.length === 0) {
    const isGreeting = /^(مرحبا|أهلا|اهلا|السلام|هاي|hello|hi|hey)\b/i.test(
      clean
    );
    if (isGreeting) {
      return {
        reply:
          lang === 'ar'
            ? 'أهلاً بيك! احكيلي مشكلتك بالأرقام وهظبطلك أحسن خطة فوراً، أو قولّي أي رقم عايز تعدّله.'
            : 'Hello! Describe your scenario with numbers and I will build the optimal plan, or tell me any number to tweak.',
        shouldUpdateModel: false,
        updatedModel: null,
      };
    }

    const summary = buildConversationalSummary(
      currentModel,
      lang,
      `ملخص الخطة الحالية:`,
      `Current optimal decision:`
    );
    return { reply: summary, shouldUpdateModel: false, updatedModel: null };
  }

  // Tweak / Follow-up modification on currentModel
  const targetNum = pickTargetNumberFromTweak(clean);
  if (targetNum !== null) {
    const cloned: ORModel = {
      ...currentModel,
      variables: currentModel.variables.map((v) => ({ ...v })),
      constraints: currentModel.constraints.map((c) => ({
        ...c,
        coefficients: [...c.coefficients],
      })),
    };

    const mentionsAddRule =
      /(أضف|اضف|شرط جديد|قيد جديد|لا يقل|لا يتجاوز|بحد أقصى|بحد أدنى|add a rule|add constraint|at least|at most|must equal)/i.test(
        clean
      ) &&
      !/(بدل|بقت|بقى|أصبح|اصبح|تغير|غير|عدل|خلي|زود|قلل|instead of|became|change|set|update|increase|decrease)/i.test(
        clean
      );

    if (mentionsAddRule) {
      const newConstraint = offlineParseConstraintFromText(
        userMessage,
        cloned.variables,
        lang
      );
      cloned.constraints.push(newConstraint);
      const reply = buildConversationalSummary(
        cloned,
        lang,
        `ضفتلك الشرط الجديد «${newConstraint.nameAr}» وحسبت الخطة.`,
        `Added "${newConstraint.nameEn}" and recalculated.`
      );
      return { reply, shouldUpdateModel: true, updatedModel: cloned };
    }

    // 1. Check if user wants to tweak a specific constraint by name or keyword (budget / warehouse / capacity / fleet / quota)
    let matchedConstraintIdx = -1;
    cloned.constraints.forEach((c, idx) => {
      if (matchedConstraintIdx !== -1) return;
      const cAr = normalizeToken(c.nameAr);
      const cEn = normalizeToken(c.nameEn);
      const tokens = [...cAr.split(/\s+/), ...cEn.split(/\s+/)].filter(
        (tok) => tok.length >= 3 && !STOP_WORDS.has(tok)
      );
      for (const tok of tokens) {
        const bare = tok.startsWith('ال') && tok.length > 3 ? tok.slice(2) : tok;
        if (cleanNorm.includes(tok) || (bare.length >= 3 && cleanNorm.includes(bare))) {
          matchedConstraintIdx = idx;
          break;
        }
      }
    });

    if (matchedConstraintIdx === -1) {
      if (/(ميزانية|رأس مال|budget)/i.test(clean)) {
        matchedConstraintIdx = cloned.constraints.findIndex((c) =>
          /(ميزانية|رأس المال|شراء|budget|capital)/i.test(c.nameAr + ' ' + c.nameEn)
        );
        if (matchedConstraintIdx === -1) matchedConstraintIdx = 0;
      } else if (/(مخزن|سعة|مساحة|طاقة|مطبخ|ماكينات|أسطول|warehouse|capacity|space|kitchen|machine|fleet)/i.test(clean)) {
        matchedConstraintIdx = cloned.constraints.findIndex((c) =>
          /(مخزن|سعة|مساحة|طاقة|مطبخ|ماكينات|أسطول|warehouse|capacity|space|kitchen|machine|fleet)/i.test(
            c.nameAr + ' ' + c.nameEn
          )
        );
      }
    }

    const mentionsProfitOrCost = /(ربح|مكسب|عائد|تكلف|سعر|profit|margin|cost|price)/i.test(
      clean
    );
    const matchedVars = detectVariableIndices(cleanNorm, cloned.variables);

    if (mentionsProfitOrCost && matchedVars.length > 0) {
      const vIdx = matchedVars[0];
      const v = cloned.variables[vIdx];
      const oldVal = v.coefficient;
      v.coefficient = targetNum;
      v.coeffBlank = false;
      const reply = buildConversationalSummary(
        cloned,
        lang,
        `عدّلت ${
          cloned.objectiveType === 'maximize' ? 'مكسب' : 'تكلفة'
        } «${v.nameAr || `صنف ${formatChatNum(vIdx + 1, 'ar')}`}» من ${formatChatNum(oldVal, 'ar')} لـ ${formatChatNum(
          targetNum,
          'ar'
        )}.`,
        `Updated "${v.nameEn || `Item ${vIdx + 1}`}" from ${formatChatNum(
          oldVal,
          'en'
        )} to ${formatChatNum(targetNum, 'en')} and recalculated.`
      );
      return { reply, shouldUpdateModel: true, updatedModel: cloned };
    }

    if (matchedConstraintIdx !== -1) {
      const targetC = cloned.constraints[matchedConstraintIdx];
      const oldRhs = targetC.rhs;
      targetC.rhs = targetNum;
      targetC.rhsBlank = false;
      const reply = buildConversationalSummary(
        cloned,
        lang,
        `عدّلت «${targetC.nameAr || `شرط ${formatChatNum(matchedConstraintIdx + 1, 'ar')}`}» من ${formatChatNum(
          oldRhs,
          'ar'
        )} لـ ${formatChatNum(targetNum, 'ar')}.`,
        `Updated "${targetC.nameEn || `Rule ${matchedConstraintIdx + 1}`}" from ${formatChatNum(
          oldRhs,
          'en'
        )} to ${formatChatNum(targetNum, 'en')} and recalculated.`
      );
      return { reply, shouldUpdateModel: true, updatedModel: cloned };
    }

    // Fallback: treat as adding a rule if specific item was matched
    if (matchedVars.length > 0) {
      const newConstraint = offlineParseConstraintFromText(
        userMessage,
        cloned.variables,
        lang
      );
      cloned.constraints.push(newConstraint);
      const reply = buildConversationalSummary(
        cloned,
        lang,
        `ضفتلك الشرط «${newConstraint.nameAr}» وحسبت الخطة.`,
        `Added "${newConstraint.nameEn}" and updated the plan.`
      );
      return { reply, shouldUpdateModel: true, updatedModel: cloned };
    }
  }

  // General fallback: build a fresh model from text
  const built = offlineBuildModelFromText(userMessage);
  if (currentModel.businessType) {
    built.businessType = currentModel.businessType;
  }
  if (currentModel.businessName) {
    built.businessName = currentModel.businessName;
  }
  const reply = buildConversationalSummary(
    built,
    lang,
    `ظبّطت لك الخطة على حسب كلامك:`,
    `Built an updated decision plan from your message:`
  );
  return { reply, shouldUpdateModel: true, updatedModel: built };
}

