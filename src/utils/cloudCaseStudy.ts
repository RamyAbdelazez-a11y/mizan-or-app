import { ORModel } from '../types/or';
import { Lang } from './i18n';

export const CLOUD_BUSINESS_NAME_AR = 'شركة برمجيات وذكاء اصطناعي';
export const CLOUD_BUSINESS_NAME_EN = 'Cloud & AI Systems';

export function createCloudCaseStudyModel(): ORModel {
  return {
    id: 'case-cloud-ai-infra',
    pillar: 'production',
    pillars: ['inventory', 'production'],
    businessType: 'factory',
    businessName: CLOUD_BUSINESS_NAME_AR,
    delivery: {
      enabled: false,
      costPerUnit: 0,
      maxDailyCapacity: 0,
      maxDeliveryBudget: null,
    },
    nameAr: 'خطة توزيع موارد السحابة والذكاء الاصطناعي',
    nameEn: 'Cloud & AI Infrastructure Allocation Plan',
    descriptionAr:
      'توزيع الميزانية الشهرية وساعات التشغيل وذاكرة كروت الشاشة على الخدمات السحابية بأعداد صحيحة لتحقيق أعلى عائد شهري.',
    descriptionEn:
      'Allocate monthly cloud budget, compute hours, and GPU VRAM capacity across integer cloud workloads for maximum monthly return.',
    objectiveType: 'maximize',
    objectiveNameAr: 'إجمالي العائد الشهري',
    objectiveNameEn: 'Total Monthly Return',
    objectiveUnitAr: 'دولار',
    objectiveUnitEn: 'USD',
    variables: [
      {
        id: 'cloud-v1',
        symbol: 'x1',
        nameAr: 'سيرفرات الويب',
        nameEn: 'Web API Servers',
        coefficient: 90,
        coeffBlank: false,
        type: 'integer',
        costPerUnit: 120,
        unitAr: 'سيرفر',
        unitEn: 'servers',
      },
      {
        id: 'cloud-v2',
        symbol: 'x2',
        nameAr: 'قواعد البيانات',
        nameEn: 'Managed Databases',
        coefficient: 140,
        coeffBlank: false,
        type: 'integer',
        costPerUnit: 200,
        unitAr: 'قاعدة',
        unitEn: 'clusters',
      },
      {
        id: 'cloud-v3',
        symbol: 'x3',
        nameAr: 'تدريب الذكاء الاصطناعي',
        nameEn: 'AI Training Nodes',
        coefficient: 310,
        coeffBlank: false,
        type: 'integer',
        costPerUnit: 450,
        unitAr: 'عقدة',
        unitEn: 'nodes',
      },
    ],
    constraints: [
      {
        id: 'cloud-c1',
        nameAr: 'قيد الميزانية',
        nameEn: 'Monthly Budget',
        coefficients: [120, 200, 450],
        coeffsBlank: [false, false, false],
        operator: '<=',
        rhs: 2400,
        rhsBlank: false,
      },
      {
        id: 'cloud-c2',
        nameAr: 'قيد ساعات التشغيل',
        nameEn: 'Compute Hours',
        coefficients: [20, 35, 80],
        coeffsBlank: [false, false, false],
        operator: '<=',
        rhs: 400,
        rhsBlank: false,
      },
      {
        id: 'cloud-c3',
        nameAr: 'قيد ذاكرة كروت الشاشة',
        nameEn: 'GPU VRAM Capacity',
        coefficients: [8, 16, 40],
        coeffsBlank: [false, false, false],
        operator: '<=',
        rhs: 160,
        rhsBlank: false,
      },
      {
        id: 'cloud-c4',
        nameAr: 'الحد الأدنى لسيرفرات الويب',
        nameEn: 'Minimum Web Servers',
        coefficients: [1, 0, 0],
        coeffsBlank: [false, false, false],
        operator: '>=',
        rhs: 4,
        rhsBlank: false,
      },
      {
        id: 'cloud-c5',
        nameAr: 'الحد الأدنى لقواعد البيانات',
        nameEn: 'Minimum Databases',
        coefficients: [0, 1, 0],
        coeffsBlank: [false, false, false],
        operator: '>=',
        rhs: 2,
        rhsBlank: false,
      },
      {
        id: 'cloud-c6',
        nameAr: 'الحد الأقصى لتدريب الذكاء الاصطناعي',
        nameEn: 'Maximum AI Training Nodes',
        coefficients: [0, 0, 1],
        coeffsBlank: [false, false, false],
        operator: '<=',
        rhs: 3,
        rhsBlank: false,
      },
    ],
  };
}

export interface CloudWorkloadSpec {
  symbolMath: string;
  name: string;
  unit: string;
  valuePerUnit: number;
  monthlyCost: number;
  resourceSummary: string;
  slaLabel: string;
}

export interface CloudConstraintRow {
  label: string;
  why: string;
  formula: string;
}

export interface CloudMethodologyPoint {
  title: string;
  body: string;
  math: string;
}

export interface CloudMethodologySection {
  title: string;
  points: CloudMethodologyPoint[];
}

export interface CloudFormulationBlock {
  variablesHeading: string;
  objectiveHeading: string;
  objectiveWhy: string;
  constraintsHeading: string;
  objectiveFormula: string;
  integralityFormula: string;
  integralityWhy: string;
  variableDefs: { symbol: string; desc: string }[];
  constraintRows: CloudConstraintRow[];
}

export interface CloudCaseStudyCopy {
  pageTitle: string;
  card1Title: string;
  scenarioBrief: string;
  scenarioDilemma: string;
  summaryPills: { label: string; value: string; highlight?: boolean }[];
  card2Title: string;
  variablesIntro: string;
  tableHeaders: {
    service: string;
    monthlyReturn: string;
    cost: string;
    resourceUsage: string;
    limitRule: string;
  };
  card3Title: string;
  finalDecisionHeading: string;
  totalReturnLabel: string;
  bottleneckTakeaway: string;
  methodology: CloudMethodologySection;
  workloads: CloudWorkloadSpec[];
  formulation: CloudFormulationBlock;
}

export function getCloudCaseStudyCopy(lang: Lang): CloudCaseStudyCopy {
  if (lang === 'ar') {
    return {
      pageTitle: 'تطبيق عملي: توزيع موارد السحابة والذكاء الاصطناعي',
      card1Title: 'الخطوة ١: القصة والمشكلة على أرض الواقع',
      scenarioBrief:
        'شركة برمجيات مصرية صاعدة بتجهّز لإطلاق منصتها الجديدة المعتمدة على الذكاء الاصطناعي الشهر الجاي. مدير البنية التحتية والتشغيل قدامه سقف موارد شهري صارم ما ينفعش يتخطاه: ميزانية سحابية ٢٬٤٠٠ دولار، ٤٠٠ ساعة تشغيل للخوادم، و١٦٠ جيجابايت فقط من ذاكرة كروت الشاشة.',
      scenarioDilemma:
        'المعضلة الحقيقية هنا: سيرفرات الويب تكلفتها معقولة وبتحافظ على سرعة التطبيق، وقواعد البيانات أساسية لحفظ بيانات المستخدمين بأمان، بينما عقد تدريب الذكاء الاصطناعي بتحقق أعلى عائد شهري للوحدة — لكنها بتلتهم ذاكرة كروت الشاشة وساعات التشغيل بسرعة. التخمين اليدوي هيضيع الميزانية أو هيوقّع السيرفرات وقت الذروة.',
      summaryPills: [
        { label: 'الميزانية الشهرية', value: '٢٬٤٠٠ دولار' },
        { label: 'ساعات التشغيل', value: '٤٠٠ ساعة' },
        { label: 'ذاكرة كروت الشاشة', value: '١٦٠ جيجابايت', highlight: true },
      ],
      card2Title: 'الخطوة ٢: ترجمة كلام الإدارة لمتغيرات وأرقام',
      variablesIntro:
        'أول خطوة هندسية إننا نحوّل كل خدمة سحابية لمتغير قرار بأعداد صحيحة موجبة، لأنك في الواقع ما تقدرش تأجّر نص سيرفر ويب أو نص كارت شاشة. الجدول ده بيلخّص العائد والتكلفة واستهلاك الموارد وقواعد التشغيل لكل خدمة:',
      tableHeaders: {
        service: 'الخدمة السحابية',
        monthlyReturn: 'العائد الشهري للوحدة',
        cost: 'التكلفة',
        resourceUsage: 'استهلاك الموارد',
        limitRule: 'الحد الأدنى / الأقصى المطلوب',
      },
      card3Title: 'الخطوة ٣: بناء النموذج الرياضي خطوة بخطوة',
      finalDecisionHeading: 'القرار النهائي الأمثل',
      totalReturnLabel: 'صافي العائد الشهري',
      bottleneckTakeaway:
        'نقطة الاختناق: ذاكرة كروت الشاشة (١٦٠ جيجابايت) استُهلكت بالكامل وأوقفت التوسع',
      methodology: {
        title: 'المنهجية والخوارزمية المستخدمة في الحل',
        points: [
          {
            title: 'لماذا لم نستخدم الرسم البياني؟',
            body: 'لأن النموذج يحتوي على ٣ متغيرات قرار وليس متغيرين فقط.',
            math: 'x₁, x₂, x₃',
          },
          {
            title: '١. طريقة إم الكبيرة مع السمبلكس',
            body: 'استُخدمت للتعامل مع قيود الحد الأدنى الخاصة باستقرار السيرفرات وقواعد البيانات وإيجاد الحل الأساسي الممكن.',
            math: 'x₁ ≥ 4,  x₂ ≥ 2',
          },
          {
            title: '٢. خوارزمية التفرع والتحديد',
            body: 'طُبّقت لضمان أن تكون جميع النتائج النهائية أعداداً صحيحة لأن الموارد السحابية والسيرفرات تُحجز بالوحدة الكاملة ولا تقبل الكسور.',
            math: 'x₁, x₂, x₃ ∈ ℤ⁺',
          },
        ],
      },
      workloads: [
        {
          symbolMath: 'x₁',
          name: 'سيرفرات الويب',
          unit: 'سيرفر',
          valuePerUnit: 90,
          monthlyCost: 120,
          resourceSummary: '٢٠ ساعة · ٨ جيجابايت',
          slaLabel: 'حد أدنى ٤',
        },
        {
          symbolMath: 'x₂',
          name: 'قواعد البيانات',
          unit: 'قاعدة',
          valuePerUnit: 140,
          monthlyCost: 200,
          resourceSummary: '٣٥ ساعة · ١٦ جيجابايت',
          slaLabel: 'حد أدنى ٢',
        },
        {
          symbolMath: 'x₃',
          name: 'تدريب الذكاء الاصطناعي',
          unit: 'عقدة',
          valuePerUnit: 310,
          monthlyCost: 450,
          resourceSummary: '٨٠ ساعة · ٤٠ جيجابايت',
          slaLabel: 'حد أقصى ٣',
        },
      ],
      formulation: {
        variablesHeading: 'متغيرات القرار (أعداد صحيحة)',
        objectiveHeading: 'دالة الهدف (تعظيم صافي العائد الشهري)',
        objectiveWhy:
          'بنجمع عائد كل خدمة مضروب في عدد الوحدات المشغّلة علشان نوصل لأعلى عائد شهري ممكن.',
        constraintsHeading: 'القيود التشغيلية وسبب كل قيد في الواقع',
        objectiveFormula: 'max Z = 90x₁ + 140x₂ + 310x₃',
        integralityFormula: 'x₁, x₂, x₃ ∈ ℤ⁺',
        integralityWhy: 'أعداد صحيحة كاملة فقط بدون كسور',
        variableDefs: [
          { symbol: 'x₁', desc: 'عدد سيرفرات الويب' },
          { symbol: 'x₂', desc: 'عدد قواعد البيانات' },
          { symbol: 'x₃', desc: 'عدد عقد تدريب الذكاء الاصطناعي' },
        ],
        constraintRows: [
          {
            label: 'قيد الميزانية',
            why: 'لضمان عدم تخطي الميزانية الشهرية المعتمدة (٢٬٤٠٠ دولار).',
            formula: '120x₁ + 200x₂ + 450x₃ ≤ 2400',
          },
          {
            label: 'قيد ساعات التشغيل',
            why: 'لعدم تجاوز سقف ساعات تشغيل الخوادم (٤٠٠ ساعة شهرياً).',
            formula: '20x₁ + 35x₂ + 80x₃ ≤ 400',
          },
          {
            label: 'قيد ذاكرة كروت الشاشة',
            why: 'لعدم استهلاك ذاكرة كروت الشاشة المحدودة (١٦٠ جيجابايت) فوق طاقتها.',
            formula: '8x₁ + 16x₂ + 40x₃ ≤ 160',
          },
          {
            label: 'الحد الأدنى لسيرفرات الويب',
            why: 'لضمان سرعة استجابة التطبيق وعدم سقوط الموقع وقت الذروة.',
            formula: 'x₁ ≥ 4',
          },
          {
            label: 'الحد الأدنى لقواعد البيانات',
            why: 'لضمان استقرار قاعدة البيانات وحفظ بيانات العملاء بنسخ احتياطي.',
            formula: 'x₂ ≥ 2',
          },
          {
            label: 'الحد الأقصى لعقد الذكاء الاصطناعي',
            why: 'أقصى عدد عقد متاح حجزه على السحابة لهذا الشهر.',
            formula: 'x₃ ≤ 3',
          },
        ],
      },
    };
  }

  return {
    pageTitle: 'Case Study: Cloud & AI Infrastructure Optimization',
    card1Title: 'Step 1: The Real-World Engineering Context',
    scenarioBrief:
      'A growing software startup is preparing to deploy its new AI-powered platform next month. The DevOps lead has strict monthly infrastructure ceilings that cannot be exceeded: a $2,400 cloud budget, a 400-hour server compute cap, and 160 GB of GPU VRAM.',
    scenarioDilemma:
      'The real engineering dilemma: Web API servers are affordable and keep the app fast, managed databases safeguard customer data, and AI GPU nodes bring the highest revenue per unit—but they devour VRAM and compute hours. Guessing the mix manually either wastes budget or crashes production under peak traffic.',
    summaryPills: [
      { label: 'Monthly Budget', value: '$2,400' },
      { label: 'Compute Hours', value: '400 hrs' },
      { label: 'GPU VRAM', value: '160 GB', highlight: true },
    ],
    card2Title: 'Step 2: Translating Business Goals into Decision Variables',
    variablesIntro:
      'First, the engineer maps each cloud service to an integer decision variable—because you cannot rent half a web server or half a GPU cluster in production. Here is the exact return, cost, resource usage, and SLA rule per service:',
    tableHeaders: {
      service: 'Cloud Service',
      monthlyReturn: 'Monthly Return / Unit',
      cost: 'Monthly Cost',
      resourceUsage: 'Resource Usage',
      limitRule: 'Required Min / Max',
    },
    card3Title: 'Step 3: Building the Mathematical Model Step by Step',
    finalDecisionHeading: 'Final Optimal Decision',
    totalReturnLabel: 'Total Monthly Net Value',
    bottleneckTakeaway:
      'Bottleneck: GPU VRAM (160 GB) reached 100% capacity and halted scaling',
    methodology: {
      title: 'Optimization Methodology & Algorithm Used',
      points: [
        {
          title: 'Why not the Graphical Method?',
          body: 'Because the model contains 3 decision variables rather than just two.',
          math: 'x₁, x₂, x₃',
        },
        {
          title: '1. Big-M Simplex Method',
          body: 'Used to handle the lower-bound constraints for server and database stability and locate a basic feasible solution.',
          math: 'x₁ ≥ 4,  x₂ ≥ 2',
        },
        {
          title: '2. Branch-and-Bound Algorithm',
          body: 'Applied to guarantee all final allocations are whole integers since cloud instances and servers cannot be rented in fractions.',
          math: 'x₁, x₂, x₃ ∈ ℤ⁺',
        },
      ],
    },
    workloads: [
      {
        symbolMath: 'x₁',
        name: 'Web API Servers',
        unit: 'servers',
        valuePerUnit: 90,
        monthlyCost: 120,
        resourceSummary: '20 hrs · 8 GB',
        slaLabel: 'Min 4',
      },
      {
        symbolMath: 'x₂',
        name: 'Managed Databases',
        unit: 'clusters',
        valuePerUnit: 140,
        monthlyCost: 200,
        resourceSummary: '35 hrs · 16 GB',
        slaLabel: 'Min 2',
      },
      {
        symbolMath: 'x₃',
        name: 'AI Training Nodes',
        unit: 'nodes',
        valuePerUnit: 310,
        monthlyCost: 450,
        resourceSummary: '80 hrs · 40 GB',
        slaLabel: 'Max 3',
      },
    ],
    formulation: {
      variablesHeading: 'Decision Variables (Integers)',
      objectiveHeading: 'Objective Function (Maximize Monthly Return)',
      objectiveWhy:
        'Multiplies each cloud service count by its monthly return to maximize total net value.',
      constraintsHeading: 'Operational Constraints & Real-World Rationale',
      objectiveFormula: 'max Z = 90x₁ + 140x₂ + 310x₃',
      integralityFormula: 'x₁, x₂, x₃ ∈ ℤ⁺',
      integralityWhy: 'Whole-number instance counts only (no fractional servers)',
      variableDefs: [
        { symbol: 'x₁', desc: 'Number of Web API Servers' },
        { symbol: 'x₂', desc: 'Number of Managed Databases' },
        { symbol: 'x₃', desc: 'Number of AI Training Nodes' },
      ],
      constraintRows: [
        {
          label: 'Monthly Budget Constraint',
          why: 'Ensures total monthly spend stays within the approved $2,400 budget.',
          formula: '120x₁ + 200x₂ + 450x₃ ≤ 2400',
        },
        {
          label: 'Compute Hours Constraint',
          why: 'Prevents workloads from exceeding the 400-hour monthly compute cap.',
          formula: '20x₁ + 35x₂ + 80x₃ ≤ 400',
        },
        {
          label: 'GPU VRAM Constraint',
          why: 'Keeps total GPU memory allocation within the 160 GB hardware ceiling.',
          formula: '8x₁ + 16x₂ + 40x₃ ≤ 160',
        },
        {
          label: 'Minimum Web SLA',
          why: 'Guarantees responsive API latency and uptime under peak traffic.',
          formula: 'x₁ ≥ 4',
        },
        {
          label: 'Minimum Database SLA',
          why: 'Ensures database stability and redundant customer data backups.',
          formula: 'x₂ ≥ 2',
        },
        {
          label: 'Maximum AI Node Quota',
          why: 'Reflects the monthly cap on available dedicated AI training nodes.',
          formula: 'x₃ ≤ 3',
        },
      ],
    },
  };
}

export function getCloudCaseStudyNaturalPrompt(lang: Lang): string {
  if (lang === 'ar') {
    return 'شركة برمجيات وذكاء اصطناعي بميزانية ٢٤٠٠ دولار و٤٠٠ ساعة تشغيل و١٦٠ جيجابايت لذاكرة كروت الشاشة: سيرفرات الويب عائدها ٩٠ دولار وتكلفتها ١٢٠ دولار وتستهلك ٢٠ ساعة و٨ جيجابايت بحد أدنى ٤؛ قواعد البيانات عائدها ١٤٠ دولار وتكلفتها ٢٠٠ دولار وتستهلك ٣٥ ساعة و١٦ جيجابايت بحد أدنى ٢؛ وتدريب الذكاء الاصطناعي عائده ٣١٠ دولار وتكلفته ٤٥٠ دولار ويستهلك ٨٠ ساعة و٤٠ جيجابايت بحد أقصى ٣.';
  }
  return 'Cloud & AI software company with $2,400 budget, 400 compute hours, and 160 GB GPU VRAM: Web API Servers earn $90, cost $120, and use 20 hrs & 8 GB VRAM (minimum 4); Managed Databases earn $140, cost $200, and use 35 hrs & 16 GB VRAM (minimum 2); AI Training Nodes earn $310, cost $450, and use 80 hrs & 40 GB VRAM (maximum 3).';
}
