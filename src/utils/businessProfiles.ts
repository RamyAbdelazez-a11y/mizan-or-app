import {
  BusinessType,
  DecisionPillarId,
  DeliveryConfig,
  ORModel,
  OROptimizationResult,
} from '../types/or';
import { Lang } from './i18n';
import {
  DECISION_PILLARS,
  offlineGenerateDomainModel,
} from './domainGenerator';
import {
  CLOUD_BUSINESS_NAME_AR,
  CLOUD_BUSINESS_NAME_EN,
} from './cloudCaseStudy';

export interface DomainLabels {
  badgeAr: string;
  badgeEn: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  itemsHeadingAr: string;
  itemsHeadingEn: string;
  itemNamePlaceholderAr: string;
  itemNamePlaceholderEn: string;
  itemCoeffLabelAr: string;
  itemCoeffLabelEn: string;
  constraintsHeadingAr: string;
  constraintsHeadingEn: string;
  constraintsHintAr: string;
  constraintsHintEn: string;
  defaultItemUnitAr: string;
  defaultItemUnitEn: string;
  defaultVarType: 'integer' | 'continuous';
}

export const BUSINESS_DOMAIN_LABELS: Record<BusinessType, DomainLabels> = {
  grocery: {
    badgeAr: 'محل بقالة / سوبر ماركت',
    badgeEn: 'Grocery & Retail Store',
    titleAr: 'محل بقالة / سوبر ماركت',
    titleEn: 'Grocery & Retail Store',
    subtitleAr:
      'إدارة الأصناف بالكراتين والوحدات، رأس المال المتاح، مساحة الرفوف والمخزن، والحد الأدنى لطلبات الزبائن.',
    subtitleEn:
      'Optimize retail cartons & whole units across available capital, shelf/storage space, and minimum customer demand.',
    itemsHeadingAr: 'الأصناف والمنتجات',
    itemsHeadingEn: 'Products & Items',
    itemNamePlaceholderAr: 'اسم الصنف أو البند',
    itemNamePlaceholderEn: 'Item or SKU name',
    itemCoeffLabelAr: 'صافي الربح / التكلفة للوحدة',
    itemCoeffLabelEn: 'Profit / Cost per Unit',
    constraintsHeadingAr: 'رأس المال المتاح، مساحة التخزين، والالتزامات',
    constraintsHeadingEn: 'Available Capital, Storage Space & Demand',
    constraintsHintAr:
      'مثال: «رأس المال المتاح لا يتجاوز ٣٠٠٠٠ جنيه» أو «الحد الأدنى لطلبات الزبائن ٤٠ وحدة»',
    constraintsHintEn:
      'Example: "Available capital cannot exceed 30,000" or "Minimum customer demand is 40 units"',
    defaultItemUnitAr: 'وحدة',
    defaultItemUnitEn: 'units',
    defaultVarType: 'integer',
  },
  factory: {
    badgeAr: 'مصنع / ورشة إنتاج',
    badgeEn: 'Factory & Manufacturing',
    titleAr: 'مصنع / ورشة إنتاج',
    titleEn: 'Factory & Manufacturing',
    subtitleAr:
      'تخطيط خطوط الإنتاج والمنتجات وفق ساعات تشغيل الماكينات، المواد الخام المتاحة، وتكلفة التشغيل.',
    subtitleEn:
      'Plan production lines and output under machine operating hours, available raw materials, and operating costs.',
    itemsHeadingAr: 'خطوط الإنتاج والمنتجات',
    itemsHeadingEn: 'Production Lines & Products',
    itemNamePlaceholderAr: 'اسم المنتج أو خط الإنتاج',
    itemNamePlaceholderEn: 'Product or line name',
    itemCoeffLabelAr: 'الربح / تكلفة التشغيل للوحدة',
    itemCoeffLabelEn: 'Profit / Operating Cost per Unit',
    constraintsHeadingAr: 'ساعات تشغيل الماكينات، المواد الخام، وتكلفة التشغيل',
    constraintsHeadingEn: 'Machine Hours, Raw Materials & Operating Limits',
    constraintsHintAr:
      'مثال: «ساعات تشغيل الماكينات لا تتجاوز ١٢٠ ساعة» أو «المواد الخام المتاحة تكفي لإنتاج ٨٠ قطعة على الأكثر»',
    constraintsHintEn:
      'Example: "Machine hours cannot exceed 120 hours" or "Available raw materials support at most 80 units"',
    defaultItemUnitAr: 'قطعة',
    defaultItemUnitEn: 'units',
    defaultVarType: 'integer',
  },
  restaurant: {
    badgeAr: 'مطعم / متجر أونلاين',
    badgeEn: 'Restaurant & E-Commerce',
    titleAr: 'مطعم / متجر أونلاين',
    titleEn: 'Restaurant & E-Commerce',
    subtitleAr:
      'تخطيط الوجبات والمنتجات وفق طاقة المطبخ والتجهيز اليومية مع حساب تكلفة وطاقة التوصيل (الدليفري) تلقائياً.',
    subtitleEn:
      'Optimize daily meals & online orders within kitchen/prep capacity with integrated delivery cost and courier limits.',
    itemsHeadingAr: 'الوجبات / المنتجات',
    itemsHeadingEn: 'Meals / Online Products',
    itemNamePlaceholderAr: 'اسم الوجبة أو المنتج',
    itemNamePlaceholderEn: 'Meal or product name',
    itemCoeffLabelAr: 'الربح / التكلفة قبل التوصيل',
    itemCoeffLabelEn: 'Profit / Cost before Delivery',
    constraintsHeadingAr: 'طاقة المطبخ / التجهيز اليومية والالتزامات',
    constraintsHeadingEn: 'Daily Kitchen / Prep Capacity & Rules',
    constraintsHintAr:
      'مثال: «طاقة المطبخ اليومية لا تتجاوز ١٥٠ وجبة» أو «الحد الأدنى من الوجبة الأولى ٢٠ طلب»',
    constraintsHintEn:
      'Example: "Daily kitchen capacity cannot exceed 150 meals" or "At least 20 orders of the first meal"',
    defaultItemUnitAr: 'طلب',
    defaultItemUnitEn: 'orders',
    defaultVarType: 'integer',
  },
};

export const DEFAULT_DELIVERY_CONFIG: DeliveryConfig = {
  enabled: false,
  costPerUnit: 35,
  maxDailyCapacity: 80,
  maxDeliveryBudget: null,
};

export function createStarterModelForBusiness(businessType: BusinessType): ORModel {
  if (businessType === 'grocery') {
    return {
      id: 'starter-grocery',
      businessType: 'grocery',
      delivery: { ...DEFAULT_DELIVERY_CONFIG, enabled: false },
      nameAr: 'خطة توريد وتوزيع السوبر ماركت',
      nameEn: 'Grocery & Retail Stocking Plan',
      descriptionAr:
        'توزيع رأس المال المتاح ومساحة الرفوف والمخزن على الأصناف الأكثر ربحية مع تلبية الحد الأدنى لطلبات الزبائن.',
      descriptionEn:
        'Allocate available capital and shelf/storage space across retail cartons while meeting minimum customer demand.',
      objectiveType: 'maximize',
      objectiveNameAr: 'صافي الربح المتوقع',
      objectiveNameEn: 'Expected Net Profit',
      objectiveUnitAr: 'جنيه',
      objectiveUnitEn: 'EGP',
      variables: [
        {
          id: 'g-v1',
          symbol: 'x1',
          nameAr: 'كرتونة أرز ومكرونة',
          nameEn: 'Rice & Pasta Carton',
          coefficient: 65,
          type: 'integer',
          costPerUnit: 350,
          unitAr: 'كرتونة',
          unitEn: 'cartons',
        },
        {
          id: 'g-v2',
          symbol: 'x2',
          nameAr: 'كرتونة زيوت وسمن',
          nameEn: 'Cooking Oil Carton',
          coefficient: 110,
          type: 'integer',
          costPerUnit: 620,
          unitAr: 'كرتونة',
          unitEn: 'cartons',
        },
        {
          id: 'g-v3',
          symbol: 'x3',
          nameAr: 'كرتونة مشروبات وعصائر',
          nameEn: 'Beverages Carton',
          coefficient: 48,
          type: 'integer',
          costPerUnit: 240,
          unitAr: 'كرتونة',
          unitEn: 'cartons',
        },
      ],
      constraints: [
        {
          id: 'g-c1',
          nameAr: 'رأس المال المتاح',
          nameEn: 'Available Capital',
          coefficients: [350, 620, 240],
          operator: '<=',
          rhs: 35000,
        },
        {
          id: 'g-c2',
          nameAr: 'مساحة الرفوف والمخزن',
          nameEn: 'Shelf & Storage Space',
          coefficients: [1, 1, 1],
          operator: '<=',
          rhs: 90,
        },
        {
          id: 'g-c3',
          nameAr: 'الحد الأدنى لطلبات الزبائن (أرز ومكرونة)',
          nameEn: 'Minimum Customer Demand (Rice & Pasta)',
          coefficients: [1, 0, 0],
          operator: '>=',
          rhs: 20,
        },
        {
          id: 'g-c4',
          nameAr: 'الحد الأدنى لطلبات الزبائن (زيوت وسمن)',
          nameEn: 'Minimum Customer Demand (Cooking Oil)',
          coefficients: [0, 1, 0],
          operator: '>=',
          rhs: 15,
        },
      ],
    };
  }

  if (businessType === 'factory') {
    return {
      id: 'starter-factory',
      businessType: 'factory',
      delivery: { ...DEFAULT_DELIVERY_CONFIG, enabled: false },
      nameAr: 'خطة تشغيل خطوط الإنتاج والمصنع',
      nameEn: 'Factory Production Schedule',
      descriptionAr:
        'تحديد الكميات المثلى للإنتاج وفق ساعات تشغيل الماكينات والمواد الخام المتاحة وتكلفة التشغيل.',
      descriptionEn:
        'Determine optimal unit output across production lines within machine hours, raw materials, and operating budget.',
      objectiveType: 'maximize',
      objectiveNameAr: 'صافي ربح التشغيل',
      objectiveNameEn: 'Net Operating Profit',
      objectiveUnitAr: 'جنيه',
      objectiveUnitEn: 'EGP',
      variables: [
        {
          id: 'f-v1',
          symbol: 'x1',
          nameAr: 'خط الإنتاج القياسي',
          nameEn: 'Standard Product Line',
          coefficient: 180,
          type: 'integer',
          costPerUnit: 420,
          unitAr: 'قطعة',
          unitEn: 'units',
        },
        {
          id: 'f-v2',
          symbol: 'x2',
          nameAr: 'خط الإنتاج المميز',
          nameEn: 'Premium Product Line',
          coefficient: 290,
          type: 'integer',
          costPerUnit: 680,
          unitAr: 'قطعة',
          unitEn: 'units',
        },
      ],
      constraints: [
        {
          id: 'f-c1',
          nameAr: 'ساعات تشغيل الماكينات',
          nameEn: 'Machine Operating Hours',
          coefficients: [2, 3],
          operator: '<=',
          rhs: 120,
        },
        {
          id: 'f-c2',
          nameAr: 'المواد الخام المتاحة',
          nameEn: 'Available Raw Materials',
          coefficients: [4, 7],
          operator: '<=',
          rhs: 260,
        },
        {
          id: 'f-c3',
          nameAr: 'ميزانية تكلفة التشغيل',
          nameEn: 'Operating Cost Budget',
          coefficients: [420, 680],
          operator: '<=',
          rhs: 25000,
        },
      ],
    };
  }

  // Restaurant & E-Commerce (Delivery ON by default)
  return {
    id: 'starter-restaurant',
    businessType: 'restaurant',
    delivery: {
      enabled: true,
      costPerUnit: 35,
      maxDailyCapacity: 80,
      maxDeliveryBudget: 3000,
    },
    nameAr: 'خطة الوجبات والطلبات اليومية مع التوصيل',
    nameEn: 'Daily Restaurant & Online Order Plan',
    descriptionAr:
      'توزيع طاقة المطبخ والتجهيز اليومية على الوجبات والمنتجات مع احتساب تكلفة وطاقة التوصيل (الدليفري) تلقائياً.',
    descriptionEn:
      'Balance daily kitchen & prep capacity across meals and online products while factoring in delivery cost and courier capacity.',
    objectiveType: 'maximize',
    objectiveNameAr: 'صافي الربح بعد التوصيل',
    objectiveNameEn: 'Net Profit After Delivery',
    objectiveUnitAr: 'جنيه',
    objectiveUnitEn: 'EGP',
    variables: [
      {
        id: 'r-v1',
        symbol: 'x1',
        nameAr: 'وجبة عائلية مشوية',
        nameEn: 'Family Grill Meal',
        coefficient: 145,
        type: 'integer',
        costPerUnit: 190,
        unitAr: 'طلب',
        unitEn: 'orders',
      },
      {
        id: 'r-v2',
        symbol: 'x2',
        nameAr: 'وجبة فردية سريعة',
        nameEn: 'Quick Individual Meal',
        coefficient: 85,
        type: 'integer',
        costPerUnit: 95,
        unitAr: 'طلب',
        unitEn: 'orders',
      },
    ],
    constraints: [
      {
        id: 'r-c1',
        nameAr: 'طاقة المطبخ / التجهيز اليومية',
        nameEn: 'Daily Kitchen / Prep Capacity',
        coefficients: [2, 1],
        operator: '<=',
        rhs: 110,
      },
      {
        id: 'r-c2',
        nameAr: 'ميزانية التجهيز والخامات',
        nameEn: 'Daily Ingredients Budget',
        coefficients: [190, 95],
        operator: '<=',
        rhs: 12000,
      },
      {
        id: 'r-c3',
        nameAr: 'الحد الأدنى لطلبات الوجبة الفردية',
        nameEn: 'Minimum Quick Meal Orders',
        coefficients: [0, 1],
        operator: '>=',
        rhs: 20,
      },
    ],
  };
}

export function buildEffectiveSolverModel(model: ORModel): ORModel {
  const activeConstraints = model.constraints.filter((c) => {
    const isUntouchedBlank =
      Boolean(c.rhsBlank) &&
      c.nameAr.trim() === '' &&
      c.nameEn.trim() === '' &&
      Math.abs(c.rhs) < 1e-9 &&
      c.coefficients.every((a) => Math.abs(a) < 1e-9);
    return !isUntouchedBlank;
  });

  const normalizedConstraints =
    activeConstraints.length > 0 ? activeConstraints : model.constraints.slice(0, 1);

  const normalizedBase: ORModel = {
    ...model,
    objectiveNameAr:
      model.objectiveNameAr.trim() ||
      (model.objectiveType === 'minimize' ? 'أقل تكلفة إجمالية' : 'صافي المكسب المتوقع'),
    objectiveNameEn:
      model.objectiveNameEn.trim() ||
      (model.objectiveType === 'minimize' ? 'Lowest Total Cost' : 'Expected Net Profit'),
    objectiveUnitAr: model.objectiveUnitAr.trim() || 'جنيه',
    objectiveUnitEn: model.objectiveUnitEn.trim() || 'EGP',
    constraints: normalizedConstraints,
  };

  const delivery = normalizedBase.delivery;
  if (!delivery || !delivery.enabled) {
    return normalizedBase;
  }

  const costPerUnit = Math.max(0, Number(delivery.costPerUnit) || 0);
  const maxDailyCap = Math.max(0, Number(delivery.maxDailyCapacity) || 0);
  const maxBudget =
    delivery.maxDeliveryBudget !== null &&
    delivery.maxDeliveryBudget !== undefined &&
    Number(delivery.maxDeliveryBudget) > 0
      ? Number(delivery.maxDeliveryBudget)
      : null;

  const adjustedVariables = normalizedBase.variables.map((v) => ({
    ...v,
    coefficient:
      normalizedBase.objectiveType === 'maximize'
        ? v.coefficient - costPerUnit
        : v.coefficient + costPerUnit,
  }));

  const extraConstraints = [];
  if (maxDailyCap > 0) {
    extraConstraints.push({
      id: 'delivery-max-cap',
      nameAr: 'أقصى عدد طلبات توصيل في اليوم',
      nameEn: 'Max Daily Delivery Orders',
      coefficients: normalizedBase.variables.map(() => 1),
      operator: '<=' as const,
      rhs: maxDailyCap,
    });
  }

  if (maxBudget !== null && costPerUnit > 0) {
    extraConstraints.push({
      id: 'delivery-max-budget',
      nameAr: 'أقصى ميزانية توصيل',
      nameEn: 'Max Delivery Budget',
      coefficients: normalizedBase.variables.map(() => costPerUnit),
      operator: '<=' as const,
      rhs: maxBudget,
    });
  }

  return {
    ...normalizedBase,
    variables: adjustedVariables,
    constraints: [...normalizedBase.constraints, ...extraConstraints],
  };
}

export function calculateDeliverySummary(
  model: ORModel,
  result: OROptimizationResult
): {
  enabled: boolean;
  totalUnits: number;
  costPerUnit: number;
  totalDeliveryCost: number;
  maxDailyCapacity: number;
} {
  const delivery = model.delivery;
  if (!delivery || !delivery.enabled) {
    return {
      enabled: false,
      totalUnits: 0,
      costPerUnit: 0,
      totalDeliveryCost: 0,
      maxDailyCapacity: 0,
    };
  }

  const isFeasible =
    result.status === 'unique_optimal' || result.status === 'multiple_optimal';
  const totalUnits = isFeasible
    ? result.variableValues.reduce((acc, v) => acc + (v?.decimal ?? 0), 0)
    : 0;
  const costPerUnit = Math.max(0, Number(delivery.costPerUnit) || 0);

  return {
    enabled: true,
    totalUnits,
    costPerUnit,
    totalDeliveryCost: totalUnits * costPerUnit,
    maxDailyCapacity: Math.max(0, Number(delivery.maxDailyCapacity) || 0),
  };
}

export function getDomainLabel(
  businessType: BusinessType | undefined,
  lang: Lang
): DomainLabels {
  const key: BusinessType = businessType ?? 'grocery';
  return BUSINESS_DOMAIN_LABELS[key];
}

export interface BusinessSuggestion {
  id: string;
  nameAr: string;
  nameEn: string;
  domainType: BusinessType;
}

export const BUSINESS_SUGGESTIONS: BusinessSuggestion[] = [
  { id: 'pharmacy', nameAr: 'صيدلية', nameEn: 'Pharmacy', domainType: 'grocery' },
  { id: 'print', nameAr: 'مطبعة', nameEn: 'Print Shop', domainType: 'factory' },
  {
    id: 'shipping',
    nameAr: 'شركة شحن',
    nameEn: 'Shipping Company',
    domainType: 'restaurant',
  },
  {
    id: 'woodwork',
    nameAr: 'ورشة أخشاب',
    nameEn: 'Wood Workshop',
    domainType: 'factory',
  },
  {
    id: 'clothing',
    nameAr: 'متجر ملابس',
    nameEn: 'Clothing Store',
    domainType: 'grocery',
  },
  {
    id: 'restaurant',
    nameAr: 'مطعم / متجر أونلاين',
    nameEn: 'Restaurant & E-Commerce',
    domainType: 'restaurant',
  },
];

export function inferBusinessTypeFromName(rawName: string): BusinessType {
  const lower = rawName.trim().toLowerCase();
  if (
    /(مطعم|كافيه|مطبخ|وجب|شحن|توصيل|دليفري|أونلاين|اونلاين|متجر إلكتروني|متجر الكتروني|restaurant|cafe|kitchen|food|shipping|courier|delivery|logistics|ecommerce|e-commerce|online)/i.test(
      lower
    )
  ) {
    return 'restaurant';
  }
  if (
    /(مصنع|ورشة|مطبعة|أخشاب|نجارة|تصنيع|إنتاج|خياطة|مخبز|factory|workshop|print|wood|carpentry|manufacturing|production|bakery|plant)/i.test(
      lower
    )
  ) {
    return 'factory';
  }
  return 'grocery';
}

export function resolveBusinessDisplayName(
  businessName: string | undefined,
  businessType: BusinessType | undefined,
  lang: Lang
): string {
  const trimmed = (businessName ?? '').trim();
  if (!trimmed) {
    const domain = getDomainLabel(businessType, lang);
    return lang === 'ar' ? domain.badgeAr : domain.badgeEn;
  }

  const normalized = trimmed.toLowerCase();
  const matchedTemplate = INDUSTRY_TEMPLATES.find(
    (tpl) =>
      tpl.nameAr.toLowerCase() === normalized ||
      tpl.nameEn.toLowerCase() === normalized
  );
  if (matchedTemplate) {
    return lang === 'ar' ? matchedTemplate.nameAr : matchedTemplate.nameEn;
  }

  const matchedPillar = DECISION_PILLARS.find(
    (p) =>
      p.titleAr.toLowerCase() === normalized ||
      p.titleEn.toLowerCase() === normalized
  );
  if (matchedPillar) {
    return lang === 'ar' ? matchedPillar.titleAr : matchedPillar.titleEn;
  }

  const matched = BUSINESS_SUGGESTIONS.find(
    (s) =>
      s.nameAr.toLowerCase() === normalized ||
      s.nameEn.toLowerCase() === normalized
  );
  if (matched) {
    return lang === 'ar' ? matched.nameAr : matched.nameEn;
  }

  if (
    normalized === CLOUD_BUSINESS_NAME_AR.toLowerCase() ||
    normalized === CLOUD_BUSINESS_NAME_EN.toLowerCase()
  ) {
    return lang === 'ar' ? CLOUD_BUSINESS_NAME_AR : CLOUD_BUSINESS_NAME_EN;
  }

  return trimmed;
}

export function createStarterModelForBusinessName(
  rawName: string,
  pillar: DecisionPillarId = 'inventory'
): ORModel {
  return offlineGenerateDomainModel(rawName, pillar).model;
}

export type IndustryTemplateId =
  | 'manufacturing'
  | 'supply_chain'
  | 'logistics'
  | 'retail';

export interface IndustryTemplateMeta {
  id: IndustryTemplateId;
  nameAr: string;
  nameEn: string;
  subtitleAr: string;
  subtitleEn: string;
  domainType: BusinessType;
}

export const INDUSTRY_TEMPLATES: IndustryTemplateMeta[] = [
  {
    id: 'manufacturing',
    nameAr: 'التصنيع والإنتاج',
    nameEn: 'Manufacturing & Production',
    subtitleAr: 'خطوط الإنتاج وساعات التشغيل والخامات',
    subtitleEn: 'Production lines, machine hours & raw materials',
    domainType: 'factory',
  },
  {
    id: 'supply_chain',
    nameAr: 'سلاسل الإمداد والمخازن',
    nameEn: 'Supply Chain & Warehousing',
    subtitleAr: 'توزيع منصات التخزين وميزانية التوريد',
    subtitleEn: 'Warehouse pallets, storage slots & supply budget',
    domainType: 'grocery',
  },
  {
    id: 'logistics',
    nameAr: 'اللوجستيات والتوصيل',
    nameEn: 'Logistics & Delivery',
    subtitleAr: 'مسارات الأسطول وطاقة التوصيل اليومية',
    subtitleEn: 'Fleet routes, courier capacity & delivery cost',
    domainType: 'restaurant',
  },
  {
    id: 'retail',
    nameAr: 'التجزئة ونقاط البيع',
    nameEn: 'Retail & Point of Sale',
    subtitleAr: 'الأصناف اليومية ومساحة الرفوف والميزانية',
    subtitleEn: 'Store SKUs, shelf capacity & weekly budget',
    domainType: 'grocery',
  },
];

export function createStarterModelForTemplate(
  templateId: IndustryTemplateId
): { model: ORModel; businessNameAr: string; businessNameEn: string } {
  if (templateId === 'manufacturing') {
    return {
      businessNameAr: 'التصنيع والإنتاج',
      businessNameEn: 'Manufacturing & Production',
      model: {
        id: 'tpl-manufacturing',
        businessType: 'factory',
        businessName: 'التصنيع والإنتاج',
        delivery: { ...DEFAULT_DELIVERY_CONFIG, enabled: false },
        nameAr: 'خطة قرار: التصنيع والإنتاج',
        nameEn: 'Decision Plan: Manufacturing & Production',
        descriptionAr:
          'تخطيط كميات الإنتاج عبر الخطوط الصناعية لتعظيم صافي الربح ضمن ساعات التشغيل والمواد الخام.',
        descriptionEn:
          'Optimize unit production across lines to maximize profit within machine hours and raw materials.',
        objectiveType: 'maximize',
        objectiveNameAr: 'صافي ربح التشغيل',
        objectiveNameEn: 'Net Operating Profit',
        objectiveUnitAr: 'جنيه',
        objectiveUnitEn: 'EGP',
        variables: [
          {
            id: 'mfg-v1',
            symbol: 'x1',
            nameAr: 'وحدات الخط القياسي',
            nameEn: 'Standard Line Units',
            coefficient: 120,
            type: 'integer',
            unitAr: 'قطعة',
            unitEn: 'units',
          },
          {
            id: 'mfg-v2',
            symbol: 'x2',
            nameAr: 'وحدات الخط المتطور',
            nameEn: 'Advanced Line Units',
            coefficient: 240,
            type: 'integer',
            unitAr: 'قطعة',
            unitEn: 'units',
          },
          {
            id: 'mfg-v3',
            symbol: 'x3',
            nameAr: 'وحدات التغليف الخاص',
            nameEn: 'Custom Packaging Units',
            coefficient: 95,
            type: 'integer',
            unitAr: 'قطعة',
            unitEn: 'units',
          },
        ],
        constraints: [
          {
            id: 'mfg-c1',
            nameAr: 'ساعات تشغيل خطوط الإنتاج',
            nameEn: 'Production Line Hours',
            coefficients: [2, 3, 2],
            operator: '<=',
            rhs: 120,
          },
          {
            id: 'mfg-c2',
            nameAr: 'المواد الخام المتاحة',
            nameEn: 'Available Raw Materials',
            coefficients: [4, 5, 3],
            operator: '<=',
            rhs: 240,
          },
          {
            id: 'mfg-c3',
            nameAr: 'الحد الأدنى لطلبات التوريد القياسية',
            nameEn: 'Minimum Standard Orders',
            coefficients: [1, 0, 0],
            operator: '>=',
            rhs: 12,
          },
        ],
      },
    };
  }

  if (templateId === 'supply_chain') {
    return {
      businessNameAr: 'سلاسل الإمداد والمخازن',
      businessNameEn: 'Supply Chain & Warehousing',
      model: {
        id: 'tpl-supply-chain',
        businessType: 'grocery',
        businessName: 'سلاسل الإمداد والمخازن',
        delivery: { ...DEFAULT_DELIVERY_CONFIG, enabled: false },
        nameAr: 'خطة قرار: سلاسل الإمداد والمخازن',
        nameEn: 'Decision Plan: Supply Chain & Warehousing',
        descriptionAr:
          'تخصيص منصات التخزين وميزانية التوريد عبر المراكز اللوجستية لتحقيق أعلى عائد تشغيلي.',
        descriptionEn:
          'Allocate warehouse storage slots and supply budget across distribution pallets for peak return.',
        objectiveType: 'maximize',
        objectiveNameAr: 'صافي العائد التشغيلي',
        objectiveNameEn: 'Net Supply Margin',
        objectiveUnitAr: 'جنيه',
        objectiveUnitEn: 'EGP',
        variables: [
          {
            id: 'sc-v1',
            symbol: 'x1',
            nameAr: 'منصات التوزيع المركزي',
            nameEn: 'Central Hub Pallets',
            coefficient: 310,
            type: 'integer',
            unitAr: 'منصة',
            unitEn: 'pallets',
          },
          {
            id: 'sc-v2',
            symbol: 'x2',
            nameAr: 'منصات التبريد السريع',
            nameEn: 'Cold-Chain Pallets',
            coefficient: 540,
            type: 'integer',
            unitAr: 'منصة',
            unitEn: 'pallets',
          },
          {
            id: 'sc-v3',
            symbol: 'x3',
            nameAr: 'منصات الشحن الإقليمي',
            nameEn: 'Regional Freight Pallets',
            coefficient: 210,
            type: 'integer',
            unitAr: 'منصة',
            unitEn: 'pallets',
          },
        ],
        constraints: [
          {
            id: 'sc-c1',
            nameAr: 'سعة التخزين المتاحة',
            nameEn: 'Available Warehouse Capacity',
            coefficients: [1, 2, 1],
            operator: '<=',
            rhs: 100,
          },
          {
            id: 'sc-c2',
            nameAr: 'ميزانية التوريد والمخزون',
            nameEn: 'Supply & Inventory Budget',
            coefficients: [400, 600, 350],
            operator: '<=',
            rhs: 48000,
          },
          {
            id: 'sc-c3',
            nameAr: 'الحد الأدنى لمنصات الشحن الإقليمي',
            nameEn: 'Minimum Regional Pallets',
            coefficients: [0, 0, 1],
            operator: '>=',
            rhs: 10,
          },
        ],
      },
    };
  }

  if (templateId === 'logistics') {
    return {
      businessNameAr: 'اللوجستيات والتوصيل',
      businessNameEn: 'Logistics & Delivery',
      model: {
        id: 'tpl-logistics',
        businessType: 'restaurant',
        businessName: 'اللوجستيات والتوصيل',
        delivery: {
          enabled: true,
          costPerUnit: 25,
          maxDailyCapacity: 80,
          maxDeliveryBudget: 2500,
        },
        nameAr: 'خطة قرار: اللوجستيات والتوصيل',
        nameEn: 'Decision Plan: Logistics & Delivery',
        descriptionAr:
          'توزيع الشحنات اليومية على مسارات الأسطول مع احتساب تكلفة وطاقة التوصيل القصوى تلقائياً.',
        descriptionEn:
          'Optimize daily shipment dispatch across fleet routes while enforcing delivery cost and courier capacity.',
        objectiveType: 'maximize',
        objectiveNameAr: 'صافي العائد بعد التوصيل',
        objectiveNameEn: 'Net Profit After Delivery',
        objectiveUnitAr: 'جنيه',
        objectiveUnitEn: 'EGP',
        variables: [
          {
            id: 'log-v1',
            symbol: 'x1',
            nameAr: 'شحنات التوصيل السريع',
            nameEn: 'Express Route Orders',
            coefficient: 150,
            type: 'integer',
            unitAr: 'شحنة',
            unitEn: 'shipments',
          },
          {
            id: 'log-v2',
            symbol: 'x2',
            nameAr: 'شحنات التوزيع المجمّع',
            nameEn: 'Consolidated Route Orders',
            coefficient: 215,
            type: 'integer',
            unitAr: 'شحنة',
            unitEn: 'shipments',
          },
          {
            id: 'log-v3',
            symbol: 'x3',
            nameAr: 'شحنات الأسطول التجاري',
            nameEn: 'Commercial Fleet Orders',
            coefficient: 120,
            type: 'integer',
            unitAr: 'شحنة',
            unitEn: 'shipments',
          },
        ],
        constraints: [
          {
            id: 'log-c1',
            nameAr: 'ساعات تشغيل الأسطول',
            nameEn: 'Daily Fleet Hours',
            coefficients: [1, 2, 1],
            operator: '<=',
            rhs: 140,
          },
          {
            id: 'log-c2',
            nameAr: 'الحد الأدنى لشحنات التوصيل السريع',
            nameEn: 'Minimum Express Shipments',
            coefficients: [1, 0, 0],
            operator: '>=',
            rhs: 20,
          },
          {
            id: 'log-c3',
            nameAr: 'الحد الأدنى للشحن التجاري',
            nameEn: 'Minimum Commercial Shipments',
            coefficients: [0, 0, 1],
            operator: '>=',
            rhs: 10,
          },
        ],
      },
    };
  }

  // Retail & Point of Sale
  return {
    businessNameAr: 'التجزئة ونقاط البيع',
    businessNameEn: 'Retail & Point of Sale',
    model: {
      id: 'tpl-retail',
      businessType: 'grocery',
      businessName: 'التجزئة ونقاط البيع',
      delivery: { ...DEFAULT_DELIVERY_CONFIG, enabled: false },
      nameAr: 'خطة قرار: التجزئة ونقاط البيع',
      nameEn: 'Decision Plan: Retail & Point of Sale',
      descriptionAr:
        'تخصيص ميزانية المشتريات الأسبوعية ومساحة العرض والرفوف على فئات الأصناف الأعلى ربحية.',
      descriptionEn:
        'Optimize weekly purchasing budget and shelf display space across retail product categories.',
      objectiveType: 'maximize',
      objectiveNameAr: 'صافي الربح الأسبوعي',
      objectiveNameEn: 'Weekly Net Profit',
      objectiveUnitAr: 'جنيه',
      objectiveUnitEn: 'EGP',
      variables: [
        {
          id: 'ret-v1',
          symbol: 'x1',
          nameAr: 'منتجات استهلاكية سريعة',
          nameEn: 'Fast-Moving Consumer Goods',
          coefficient: 65,
          type: 'integer',
          unitAr: 'كرتونة',
          unitEn: 'cartons',
        },
        {
          id: 'ret-v2',
          symbol: 'x2',
          nameAr: 'أجهزة وإكسسوارات يومية',
          nameEn: 'Daily Electronics & Accessories',
          coefficient: 190,
          type: 'integer',
          unitAr: 'كرتونة',
          unitEn: 'cartons',
        },
        {
          id: 'ret-v3',
          symbol: 'x3',
          nameAr: 'مستلزمات منزلية مختارة',
          nameEn: 'Selected Home Essentials',
          coefficient: 115,
          type: 'integer',
          unitAr: 'كرتونة',
          unitEn: 'cartons',
        },
      ],
      constraints: [
        {
          id: 'ret-c1',
          nameAr: 'ميزانية المشتريات الأسبوعية',
          nameEn: 'Weekly Purchasing Budget',
          coefficients: [200, 500, 350],
          operator: '<=',
          rhs: 30000,
        },
        {
          id: 'ret-c2',
          nameAr: 'مساحة العرض والرفوف',
          nameEn: 'Display & Shelf Capacity',
          coefficients: [1, 1, 1],
          operator: '<=',
          rhs: 90,
        },
        {
          id: 'ret-c3',
          nameAr: 'الحد الأدنى للمنتجات الأساسية',
          nameEn: 'Minimum Core Stock',
          coefficients: [1, 0, 0],
          operator: '>=',
          rhs: 15,
        },
      ],
    },
  };
}


