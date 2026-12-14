import {
  BusinessType,
  Constraint,
  DecisionPillarId,
  DecisionVariable,
  DeliveryConfig,
  ORModel,
} from '../types/or';
import { Lang } from './i18n';

export interface DecisionPillarMeta {
  id: DecisionPillarId;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  badgeAr: string;
  badgeEn: string;
  defaultBusinessType: BusinessType;
}

export const DECISION_PILLARS: DecisionPillarMeta[] = [
  {
    id: 'inventory',
    titleAr: 'توزيع المخزون والشراء',
    titleEn: 'Inventory & Purchasing',
    subtitleAr: '',
    subtitleEn: '',
    badgeAr: 'المخزون',
    badgeEn: 'Inventory',
    defaultBusinessType: 'grocery',
  },
  {
    id: 'production',
    titleAr: 'خطط الإنتاج والتصنيع',
    titleEn: 'Production & Manufacturing',
    subtitleAr: '',
    subtitleEn: '',
    badgeAr: 'الإنتاج',
    badgeEn: 'Production',
    defaultBusinessType: 'factory',
  },
  {
    id: 'logistics',
    titleAr: 'التوصيل والدليفري',
    titleEn: 'Logistics & Delivery',
    subtitleAr: '',
    subtitleEn: '',
    badgeAr: 'التوصيل',
    badgeEn: 'Delivery',
    defaultBusinessType: 'restaurant',
  },
  {
    id: 'scheduling',
    titleAr: 'توزيع الموظفين والورديات',
    titleEn: 'Staff & Shift Scheduling',
    subtitleAr: '',
    subtitleEn: '',
    badgeAr: 'الموظفين والورديات',
    badgeEn: 'Staff & Shifts',
    defaultBusinessType: 'factory',
  },
];

export function getPillarMeta(
  pillar: DecisionPillarId | undefined
): DecisionPillarMeta {
  return (
    DECISION_PILLARS.find((p) => p.id === pillar) ?? DECISION_PILLARS[0]
  );
}

export function formatPillarsBadge(
  pillars: DecisionPillarId[] | undefined,
  fallbackPillar: DecisionPillarId | undefined,
  lang: Lang
): string {
  const list =
    pillars && pillars.length > 0
      ? pillars
      : [fallbackPillar ?? ('inventory' as DecisionPillarId)];
  return list
    .map((id) => {
      const meta = getPillarMeta(id);
      return lang === 'ar' ? meta.badgeAr : meta.badgeEn;
    })
    .join(' + ');
}

interface DomainDictionaryEntry {
  key: string;
  pattern: RegExp;
  defaultNameAr: string;
  defaultNameEn: string;
  businessType: BusinessType;
  inventoryUnitAr: string;
  inventoryUnitEn: string;
  productionUnitAr: string;
  productionUnitEn: string;
  items: {
    nameAr: string;
    nameEn: string;
    profit: number;
    cost: number;
    machineHours: number;
    rawMat: number;
  }[];
  inventoryConstraintsAr: [string, string, string];
  inventoryConstraintsEn: [string, string, string];
  productionConstraintsAr: [string, string, string];
  productionConstraintsEn: [string, string, string];
  logisticsItems: {
    nameAr: string;
    nameEn: string;
    profit: number;
    fleetHours: number;
  }[];
  deliveryCostPerUnit: number;
  deliveryCap: number;
  staffUnitAr: string;
  staffUnitEn: string;
}

const DOMAIN_DICTIONARY: DomainDictionaryEntry[] = [
  {
    key: 'pharmacy',
    pattern:
      /(صيدلي|أدوي|ادوي|دواء|علاج|مستلزمات طبي|pharmacy|pharma|drugstore|medicine|medical supply|apothecary)/i,
    defaultNameAr: 'صيدلية',
    defaultNameEn: 'Pharmacy',
    businessType: 'grocery',
    inventoryUnitAr: 'علبة',
    inventoryUnitEn: 'boxes',
    productionUnitAr: 'عبوة',
    productionUnitEn: 'packs',
    items: [
      {
        nameAr: 'أدوية الأمراض المزمنة',
        nameEn: 'Chronic Care Medications',
        profit: 45,
        cost: 180,
        machineHours: 2,
        rawMat: 3,
      },
      {
        nameAr: 'مسكنات ومضادات حيوية',
        nameEn: 'Pain Relief & Antibiotics',
        profit: 32,
        cost: 120,
        machineHours: 1,
        rawMat: 2,
      },
      {
        nameAr: 'فيتامينات ومستحضرات عناية',
        nameEn: 'Vitamins & Care Products',
        profit: 68,
        cost: 210,
        machineHours: 3,
        rawMat: 4,
      },
    ],
    inventoryConstraintsAr: [
      'رأس المال المتاح لشراء الأدوية',
      'سعة الأرفف والمخزن الدوائي',
      'الحد الأدنى لأدوية الأمراض المزمنة',
    ],
    inventoryConstraintsEn: [
      'Available Medication Capital',
      'Pharmacy Shelf & Cold Storage Capacity',
      'Minimum Chronic Care Stock',
    ],
    productionConstraintsAr: [
      'ساعات تجهيز التركيبات الصيدلانية',
      'المواد الدوائية والتغليف المعقم',
      'الحد الأدنى لطلبات التركيبات الأساسية',
    ],
    productionConstraintsEn: [
      'Compounding Lab Hours',
      'Active Ingredients & Sterile Packaging',
      'Minimum Essential Compound Packs',
    ],
    logisticsItems: [
      {
        nameAr: 'توصيل منزلي عاجل',
        nameEn: 'Urgent Home Delivery Orders',
        profit: 110,
        fleetHours: 1,
      },
      {
        nameAr: 'توريدات العيادات القريبة',
        nameEn: 'Nearby Clinic Supplies',
        profit: 175,
        fleetHours: 2,
      },
      {
        nameAr: 'طلبات الفروع والمراكز',
        nameEn: 'Branch & Center Transfers',
        profit: 95,
        fleetHours: 1,
      },
    ],
    deliveryCostPerUnit: 20,
    deliveryCap: 90,
    staffUnitAr: 'صيدلي',
    staffUnitEn: 'pharmacists',
  },
  {
    key: 'print',
    pattern:
      /(مطبع|طباع|بروشور|دعاي|إعلان|اعلان|كتالوج|ورق|print|press|publishing|packaging)/i,
    defaultNameAr: 'مطبعة',
    defaultNameEn: 'Print Shop',
    businessType: 'factory',
    inventoryUnitAr: 'رزمة',
    inventoryUnitEn: 'reams',
    productionUnitAr: 'دفعة',
    productionUnitEn: 'batches',
    items: [
      {
        nameAr: 'كتالوجات وبروشورات تجارية',
        nameEn: 'Commercial Brochures & Catalogs',
        profit: 145,
        cost: 320,
        machineHours: 2,
        rawMat: 4,
      },
      {
        nameAr: 'علب تغليف كرتونية مطبوعة',
        nameEn: 'Printed Packaging Boxes',
        profit: 260,
        cost: 540,
        machineHours: 3,
        rawMat: 5,
      },
      {
        nameAr: 'ملصقات ومطبوعات دعائية',
        nameEn: 'Promotional Labels & Flyers',
        profit: 95,
        cost: 190,
        machineHours: 1,
        rawMat: 2,
      },
    ],
    inventoryConstraintsAr: [
      'ميزانية شراء الورق والأحبار',
      'سعة مخزن الخامات والورق',
      'الحد الأدنى لطلبات الكتالوجات',
    ],
    inventoryConstraintsEn: [
      'Paper & Ink Purchasing Budget',
      'Paper Warehouse Capacity',
      'Minimum Brochure Stock',
    ],
    productionConstraintsAr: [
      'ساعات تشغيل ماكينات الطباعة',
      'مخزون الورق والأحبار المتاح',
      'الحد الأدنى لدفعات التعاقد الثابتة',
    ],
    productionConstraintsEn: [
      'Printing Press Operating Hours',
      'Available Paper & Ink Stock',
      'Minimum Contracted Print Batches',
    ],
    logisticsItems: [
      {
        nameAr: 'تسليم شركات ومؤسسات',
        nameEn: 'Corporate Print Deliveries',
        profit: 210,
        fleetHours: 2,
      },
      {
        nameAr: 'توصيل متاجر التجزئة',
        nameEn: 'Retail Packaging Deliveries',
        profit: 155,
        fleetHours: 1,
      },
      {
        nameAr: 'شحنات المحافظات',
        nameEn: 'Regional Courier Shipments',
        profit: 130,
        fleetHours: 2,
      },
    ],
    deliveryCostPerUnit: 30,
    deliveryCap: 80,
    staffUnitAr: 'فني طباعة',
    staffUnitEn: 'operators',
  },
  {
    key: 'clothing',
    pattern:
      /(ملابس|أزياء|ازياء|خياط|نسيج|مشغل|قماش|بوتيك|clothing|apparel|fashion|garment|textile|tailor)/i,
    defaultNameAr: 'متجر ملابس',
    defaultNameEn: 'Clothing Store',
    businessType: 'factory',
    inventoryUnitAr: 'قطعة',
    inventoryUnitEn: 'pieces',
    productionUnitAr: 'قطعة',
    productionUnitEn: 'pieces',
    items: [
      {
        nameAr: 'قمصان وتيشيرتات قطنية',
        nameEn: 'Cotton Shirts & Tees',
        profit: 110,
        cost: 220,
        machineHours: 2,
        rawMat: 3,
      },
      {
        nameAr: 'بناطيل وجينز عملي',
        nameEn: 'Denim & Casual Trousers',
        profit: 195,
        cost: 390,
        machineHours: 3,
        rawMat: 5,
      },
      {
        nameAr: 'جواكت ومعاطف موسمية',
        nameEn: 'Seasonal Jackets & Coats',
        profit: 280,
        cost: 580,
        machineHours: 4,
        rawMat: 6,
      },
    ],
    inventoryConstraintsAr: [
      'ميزانية شراء التشكيلة الموسمية',
      'سعة العرض والمخزن بالمحل',
      'الحد الأدنى من القمصان الأساسية',
    ],
    inventoryConstraintsEn: [
      'Seasonal Collection Budget',
      'Display & Rack Storage Capacity',
      'Minimum Core Shirts Stock',
    ],
    productionConstraintsAr: [
      'ساعات تشغيل ماكينات القص والخياطة',
      'أمتار الأقمشة المتاحة بالمخزن',
      'الحد الأدنى لطلبيات الجملة القياسية',
    ],
    productionConstraintsEn: [
      'Cutting & Sewing Machine Hours',
      'Available Fabric Meters',
      'Minimum Wholesale Garment Quota',
    ],
    logisticsItems: [
      {
        nameAr: 'طلبات المتجر الإلكتروني',
        nameEn: 'Online Store Orders',
        profit: 165,
        fleetHours: 1,
      },
      {
        nameAr: 'توريد محلات التجزئة',
        nameEn: 'Boutique Wholesale Drops',
        profit: 240,
        fleetHours: 2,
      },
      {
        nameAr: 'شحنات المحافظات السريعة',
        nameEn: 'Express Regional Parcels',
        profit: 135,
        fleetHours: 1,
      },
    ],
    deliveryCostPerUnit: 25,
    deliveryCap: 85,
    staffUnitAr: 'عامل إنتاج',
    staffUnitEn: 'tailors',
  },
  {
    key: 'food_restaurant',
    pattern:
      /(مطعم|مطبخ|كافيه|مخبز|حلوي|معجنات|مأكولات|وجب|restaurant|cafe|bakery|kitchen|catering|pastry)/i,
    defaultNameAr: 'مطعم',
    defaultNameEn: 'Restaurant',
    businessType: 'restaurant',
    inventoryUnitAr: 'حصة',
    inventoryUnitEn: 'portions',
    productionUnitAr: 'صينية',
    productionUnitEn: 'trays',
    items: [
      {
        nameAr: 'وجبات رئيسية طازجة',
        nameEn: 'Fresh Main Meals',
        profit: 95,
        cost: 160,
        machineHours: 2,
        rawMat: 3,
      },
      {
        nameAr: 'وجبات عائلية وعروض',
        nameEn: 'Family Combo Platters',
        profit: 185,
        cost: 310,
        machineHours: 3,
        rawMat: 5,
      },
      {
        nameAr: 'مخبوزات ومشروبات مميزة',
        nameEn: 'Specialty Bakery & Drinks',
        profit: 60,
        cost: 95,
        machineHours: 1,
        rawMat: 2,
      },
    ],
    inventoryConstraintsAr: [
      'ميزانية المكونات والخامات اليومية',
      'سعة التخزين والتبريد بالمطبخ',
      'الحد الأدنى من الوجبات الرئيسية',
    ],
    inventoryConstraintsEn: [
      'Daily Ingredients Budget',
      'Kitchen Cold-Storage Capacity',
      'Minimum Main Meal Prep',
    ],
    productionConstraintsAr: [
      'ساعات تشغيل الأفران وخط التجهيز',
      'المكونات الطازجة المتاحة يومياً',
      'الحد الأدنى للوجبات الأساسية',
    ],
    productionConstraintsEn: [
      'Oven & Prep Station Hours',
      'Available Daily Fresh Ingredients',
      'Minimum Core Meal Output',
    ],
    logisticsItems: [
      {
        nameAr: 'طلبات التوصيل القريبة',
        nameEn: 'Local Zone Deliveries',
        profit: 140,
        fleetHours: 1,
      },
      {
        nameAr: 'طلبات المجموعات والشركات',
        nameEn: 'Corporate & Group Orders',
        profit: 225,
        fleetHours: 2,
      },
      {
        nameAr: 'طلبات التطبيقات الخارجية',
        nameEn: 'App Marketplace Orders',
        profit: 115,
        fleetHours: 1,
      },
    ],
    deliveryCostPerUnit: 25,
    deliveryCap: 80,
    staffUnitAr: 'طاهٍ / موظف',
    staffUnitEn: 'crew members',
  },
  {
    key: 'shipping_logistics',
    pattern:
      /(شحن|توصيل|لوجست|نقل|بريد|سريع|أسطول|اسطول|shipping|courier|logistics|freight|delivery|transport)/i,
    defaultNameAr: 'شركة شحن',
    defaultNameEn: 'Shipping Company',
    businessType: 'restaurant',
    inventoryUnitAr: 'شحنة',
    inventoryUnitEn: 'shipments',
    productionUnitAr: 'رحلة',
    productionUnitEn: 'trips',
    items: [
      {
        nameAr: 'شحنات التوصيل السريع',
        nameEn: 'Express Delivery Parcels',
        profit: 150,
        cost: 120,
        machineHours: 1,
        rawMat: 2,
      },
      {
        nameAr: 'شحنات التوزيع المجمّع',
        nameEn: 'Consolidated Freight Loads',
        profit: 230,
        cost: 210,
        machineHours: 2,
        rawMat: 3,
      },
      {
        nameAr: 'شحنات العقود التجارية',
        nameEn: 'Commercial Contract Shipments',
        profit: 125,
        cost: 100,
        machineHours: 1,
        rawMat: 2,
      },
    ],
    inventoryConstraintsAr: [
      'ميزانية التشغيل والوقود اليومية',
      'السعة الاستيعابية لمركز الفرز',
      'الحد الأدنى لشحنات التوصيل السريع',
    ],
    inventoryConstraintsEn: [
      'Daily Fuel & Operations Budget',
      'Sorting Hub Capacity',
      'Minimum Express Parcels',
    ],
    productionConstraintsAr: [
      'ساعات تشغيل الأسطول اليومية',
      'طاقة التحميل المتاحة بالمستودع',
      'الحد الأدنى لرحلات العقود الثابتة',
    ],
    productionConstraintsEn: [
      'Daily Fleet Operating Hours',
      'Warehouse Loading Bay Capacity',
      'Minimum Contracted Trips',
    ],
    logisticsItems: [
      {
        nameAr: 'مسار التوصيل داخل المدينة',
        nameEn: 'Intra-City Courier Route',
        profit: 150,
        fleetHours: 1,
      },
      {
        nameAr: 'مسار التوزيع المجمّع بين الفروع',
        nameEn: 'Inter-Hub Consolidated Route',
        profit: 215,
        fleetHours: 2,
      },
      {
        nameAr: 'مسار الشحن التجاري الثقيل',
        nameEn: 'Commercial Fleet Route',
        profit: 120,
        fleetHours: 1,
      },
    ],
    deliveryCostPerUnit: 25,
    deliveryCap: 80,
    staffUnitAr: 'مندوب / سائق',
    staffUnitEn: 'drivers',
  },
  {
    key: 'wood_furniture',
    pattern:
      /(أخشاب|اخشاب|نجار|أثاث|اثاث|موبيليا|ديكور|wood|carpentry|furniture|cabinet)/i,
    defaultNameAr: 'ورشة أخشاب',
    defaultNameEn: 'Wood Workshop',
    businessType: 'factory',
    inventoryUnitAr: 'قطعة',
    inventoryUnitEn: 'pieces',
    productionUnitAr: 'قطعة',
    productionUnitEn: 'pieces',
    items: [
      {
        nameAr: 'طاولات ومكاتب خشبية',
        nameEn: 'Wooden Tables & Desks',
        profit: 420,
        cost: 900,
        machineHours: 3,
        rawMat: 5,
      },
      {
        nameAr: 'خزائن ووحدات تخزين',
        nameEn: 'Wardrobes & Storage Units',
        profit: 690,
        cost: 1450,
        machineHours: 4,
        rawMat: 7,
      },
      {
        nameAr: 'كراسي ووحدات جانبية',
        nameEn: 'Chairs & Side Units',
        profit: 210,
        cost: 420,
        machineHours: 2,
        rawMat: 3,
      },
    ],
    inventoryConstraintsAr: [
      'ميزانية شراء الأخشاب والإكسسوارات',
      'مساحة صالة العرض والتخزين',
      'الحد الأدنى من الطاولات القياسية',
    ],
    inventoryConstraintsEn: [
      'Timber & Hardware Budget',
      'Showroom & Storage Capacity',
      'Minimum Standard Tables',
    ],
    productionConstraintsAr: [
      'ساعات تشغيل ماكينات النجارة',
      'ألواح الأخشاب المتاحة بالورشة',
      'الحد الأدنى لطلبات الطاولات',
    ],
    productionConstraintsEn: [
      'Woodworking Machine Hours',
      'Available Timber Sheets',
      'Minimum Table Batch Quota',
    ],
    logisticsItems: [
      {
        nameAr: 'توصيل وتركيب داخل المدينة',
        nameEn: 'Local Delivery & Assembly',
        profit: 520,
        fleetHours: 2,
      },
      {
        nameAr: 'توريد معارض وشركات',
        nameEn: 'Showroom & Corporate Supply',
        profit: 740,
        fleetHours: 3,
      },
      {
        nameAr: 'شحنات مغلفة للمحافظات',
        nameEn: 'Flat-Pack Regional Orders',
        profit: 360,
        fleetHours: 2,
      },
    ],
    deliveryCostPerUnit: 85,
    deliveryCap: 45,
    staffUnitAr: 'نجار / فني',
    staffUnitEn: 'craftspeople',
  },
  {
    key: 'electronics',
    pattern:
      /(إلكترون|الكترون|موبايل|هواتف|كمبيوتر|لابتوب|أجهزة|اجهزة|electronics|mobile|phone|computer|tech|gadget)/i,
    defaultNameAr: 'متجر إلكترونيات',
    defaultNameEn: 'Electronics Store',
    businessType: 'grocery',
    inventoryUnitAr: 'جهاز',
    inventoryUnitEn: 'devices',
    productionUnitAr: 'وحدة',
    productionUnitEn: 'units',
    items: [
      {
        nameAr: 'هواتف ذكية اقتصادية',
        nameEn: 'Mainstream Smartphones',
        profit: 450,
        cost: 4200,
        machineHours: 2,
        rawMat: 3,
      },
      {
        nameAr: 'سماعات وإكسسوارات ذكية',
        nameEn: 'Smart Audio & Accessories',
        profit: 185,
        cost: 750,
        machineHours: 1,
        rawMat: 2,
      },
      {
        nameAr: 'أجهزة لوحية ومحمول',
        nameEn: 'Tablets & Laptops',
        profit: 820,
        cost: 8500,
        machineHours: 3,
        rawMat: 5,
      },
    ],
    inventoryConstraintsAr: [
      'رأس المال المتاح للمخزون التقني',
      'سعة الخزائن المؤمنة بالمعرض',
      'الحد الأدنى من الإكسسوارات السريعة',
    ],
    inventoryConstraintsEn: [
      'Tech Inventory Capital',
      'Secured Vault & Display Capacity',
      'Minimum Fast-Moving Accessories',
    ],
    productionConstraintsAr: [
      'ساعات الفحص والتجميع الفني',
      'المكونات الإلكترونية المتاحة',
      'الحد الأدنى للوحدات القياسية',
    ],
    productionConstraintsEn: [
      'Technical Assembly & QA Hours',
      'Available Electronic Components',
      'Minimum Standard Units',
    ],
    logisticsItems: [
      {
        nameAr: 'شحن مؤمّن سريع',
        nameEn: 'Insured Express Shipping',
        profit: 320,
        fleetHours: 1,
      },
      {
        nameAr: 'توريد شركات ومكاتب',
        nameEn: 'Corporate Tech Orders',
        profit: 580,
        fleetHours: 2,
      },
      {
        nameAr: 'طلبات المتجر الإلكتروني',
        nameEn: 'Online Retail Deliveries',
        profit: 240,
        fleetHours: 1,
      },
    ],
    deliveryCostPerUnit: 45,
    deliveryCap: 70,
    staffUnitAr: 'فني / بائع',
    staffUnitEn: 'specialists',
  },
  {
    key: 'grocery',
    pattern:
      /(بقالة|سوبر ماركت|ماركت|هايبر|تموين|سلع غذائية|grocery|supermarket|minimarket|mart)/i,
    defaultNameAr: 'متجر بقالة',
    defaultNameEn: 'Grocery Store',
    businessType: 'grocery',
    inventoryUnitAr: 'كرتونة',
    inventoryUnitEn: 'cartons',
    productionUnitAr: 'عبوة',
    productionUnitEn: 'packs',
    items: [
      {
        nameAr: 'مواد غذائية أساسية',
        nameEn: 'Staple Food Cartons',
        profit: 65,
        cost: 350,
        machineHours: 1,
        rawMat: 2,
      },
      {
        nameAr: 'مشروبات وعصائر يومية',
        nameEn: 'Daily Beverages & Juices',
        profit: 48,
        cost: 240,
        machineHours: 1,
        rawMat: 2,
      },
      {
        nameAr: 'منتجات تنظيف وعناية منزلية',
        nameEn: 'Home Care & Cleaning Packs',
        profit: 110,
        cost: 520,
        machineHours: 2,
        rawMat: 3,
      },
    ],
    inventoryConstraintsAr: [
      'رأس المال المتاح للمشتريات',
      'مساحة الرفوف والمخزن',
      'الحد الأدنى من المواد الأساسية',
    ],
    inventoryConstraintsEn: [
      'Available Purchasing Capital',
      'Shelf & Warehouse Space',
      'Minimum Staple Food Stock',
    ],
    productionConstraintsAr: [
      'ساعات التعبئة والتجهيز اليومية',
      'مواد التغليف والعبوات المتاحة',
      'الحد الأدنى للعبوات الجاهزة',
    ],
    productionConstraintsEn: [
      'Daily Packing Hours',
      'Available Packaging Supplies',
      'Minimum Prepared Packs',
    ],
    logisticsItems: [
      {
        nameAr: 'طلبات المنازل السريعة',
        nameEn: 'Quick Home Grocery Orders',
        profit: 95,
        fleetHours: 1,
      },
      {
        nameAr: 'طلبات التموين الأسبوعية',
        nameEn: 'Weekly Pantry Bundles',
        profit: 165,
        fleetHours: 2,
      },
      {
        nameAr: 'طلبات الأحياء المجاورة',
        nameEn: 'Neighboring District Orders',
        profit: 85,
        fleetHours: 1,
      },
    ],
    deliveryCostPerUnit: 20,
    deliveryCap: 95,
    staffUnitAr: 'موظف',
    staffUnitEn: 'staff',
  },
];

export function matchDomainDictionary(
  businessName: string
): DomainDictionaryEntry | null {
  const trimmed = businessName.trim();
  if (!trimmed) return null;
  return DOMAIN_DICTIONARY.find((entry) => entry.pattern.test(trimmed)) ?? null;
}

const PILLAR_CONSTRAINT_PLACEHOLDERS: Record<
  DecisionPillarId,
  {
    primary: { ar: string; en: string; op: '<=' | '>=' };
    secondary: { ar: string; en: string; op: '<=' | '>=' };
  }
> = {
  inventory: {
    primary: {
      ar: 'مثلاً: رأس المال أو الميزانية',
      en: 'e.g., Purchasing budget',
      op: '<=',
    },
    secondary: {
      ar: 'مثلاً: سعة الأرفف أو المخزن',
      en: 'e.g., Shelf or warehouse space',
      op: '<=',
    },
  },
  production: {
    primary: {
      ar: 'مثلاً: ساعات التشغيل المتاحة',
      en: 'e.g., Machine operating hours',
      op: '<=',
    },
    secondary: {
      ar: 'مثلاً: المواد الخام المتاحة',
      en: 'e.g., Available raw materials',
      op: '<=',
    },
  },
  logistics: {
    primary: {
      ar: 'مثلاً: ساعات التوصيل أو المناديب',
      en: 'e.g., Courier or fleet hours',
      op: '<=',
    },
    secondary: {
      ar: 'مثلاً: أقل عدد طلبات للتوصيل',
      en: 'e.g., Minimum delivery orders',
      op: '>=',
    },
  },
  scheduling: {
    primary: {
      ar: 'مثلاً: ساعات التغطية المطلوبة',
      en: 'e.g., Required shift hours',
      op: '>=',
    },
    secondary: {
      ar: 'مثلاً: أقصى عدد موظفين متاح',
      en: 'e.g., Maximum available staff',
      op: '<=',
    },
  },
};

export function createEmptyCombinedPillarModel(
  businessName: string,
  rawPillars: DecisionPillarId[]
): ORModel {
  const pillars: DecisionPillarId[] =
    rawPillars.length > 0 ? Array.from(new Set(rawPillars)) : ['inventory'];
  const primaryPillar = pillars[0];
  const trimmed = businessName.trim();
  const meta = getPillarMeta(primaryPillar);
  const hasLogistics = pillars.includes('logistics');
  const isMinOnly = pillars.length === 1 && primaryPillar === 'scheduling';

  const delivery: DeliveryConfig = {
    enabled: hasLogistics,
    costPerUnit: 0,
    costBlank: true,
    maxDailyCapacity: 0,
    capBlank: true,
    maxDeliveryBudget: null,
  };

  const now = Date.now();
  const variables: DecisionVariable[] = [
    {
      id: `empty-v1-${now}`,
      symbol: 'x1',
      nameAr: '',
      nameEn: '',
      coefficient: 0,
      coeffBlank: true,
      type: 'integer',
      unitAr: '',
      unitEn: '',
    },
    {
      id: `empty-v2-${now}`,
      symbol: 'x2',
      nameAr: '',
      nameEn: '',
      coefficient: 0,
      coeffBlank: true,
      type: 'integer',
      unitAr: '',
      unitEn: '',
    },
  ];

  const constraints: Constraint[] = [];
  pillars.forEach((pId, idx) => {
    const spec = PILLAR_CONSTRAINT_PLACEHOLDERS[pId];
    constraints.push({
      id: `empty-c${idx + 1}-${now}`,
      nameAr: '',
      nameEn: '',
      placeholderAr: spec.primary.ar,
      placeholderEn: spec.primary.en,
      coefficients: [0, 0],
      coeffsBlank: [true, true],
      operator: spec.primary.op,
      rhs: 0,
      rhsBlank: true,
    });
  });

  if (pillars.length === 1) {
    const spec = PILLAR_CONSTRAINT_PLACEHOLDERS[primaryPillar];
    constraints.push({
      id: `empty-c2-${now}`,
      nameAr: '',
      nameEn: '',
      placeholderAr: spec.secondary.ar,
      placeholderEn: spec.secondary.en,
      coefficients: [0, 0],
      coeffsBlank: [true, true],
      operator: spec.secondary.op,
      rhs: 0,
      rhsBlank: true,
    });
  }

  const emptyLabelAr =
    trimmed && /[\u0600-\u06FF]/.test(trimmed) ? trimmed : trimmed || 'شغلك';
  const emptyLabelEn =
    trimmed && /[A-Za-z]/.test(trimmed) ? trimmed : trimmed || 'Business';
  const combinedBadgeAr = formatPillarsBadge(pillars, primaryPillar, 'ar');
  const combinedBadgeEn = formatPillarsBadge(pillars, primaryPillar, 'en');

  return {
    id: `custom-empty-${pillars.join('-')}-${now}`,
    pillar: primaryPillar,
    pillars,
    businessType: pillars.includes('production')
      ? 'factory'
      : hasLogistics
      ? 'restaurant'
      : meta.defaultBusinessType,
    businessName: trimmed || undefined,
    delivery,
    nameAr: `${combinedBadgeAr}: ${emptyLabelAr}`,
    nameEn: `${combinedBadgeEn}: ${emptyLabelEn}`,
    descriptionAr: '',
    descriptionEn: '',
    objectiveType: isMinOnly ? 'minimize' : 'maximize',
    objectiveNameAr: '',
    objectiveNameEn: '',
    objectiveUnitAr: '',
    objectiveUnitEn: '',
    variables,
    constraints,
  };
}

export function createEmptyCustomPillarModel(
  businessName: string,
  pillar: DecisionPillarId
): ORModel {
  return createEmptyCombinedPillarModel(businessName, [pillar]);
}

export function offlineGenerateDomainModel(
  businessName: string,
  pillar: DecisionPillarId
): { model: ORModel; isEmptyCustom: boolean } {
  const trimmed = businessName.trim();
  const entry = matchDomainDictionary(trimmed);
  if (!entry) {
    return {
      model: createEmptyCustomPillarModel(trimmed, pillar),
      isEmptyCustom: true,
    };
  }

  const meta = getPillarMeta(pillar);
  const labelAr = /[\u0600-\u06FF]/.test(trimmed) ? trimmed : entry.defaultNameAr;
  const labelEn = /[A-Za-z]/.test(trimmed) ? trimmed : entry.defaultNameEn;

  if (pillar === 'inventory') {
    const variables: DecisionVariable[] = entry.items.map((item, idx) => ({
      id: `dom-${entry.key}-inv-v${idx + 1}`,
      symbol: `x${idx + 1}`,
      nameAr: item.nameAr,
      nameEn: item.nameEn,
      coefficient: item.profit,
      type: 'integer',
      costPerUnit: item.cost,
      unitAr: entry.inventoryUnitAr,
      unitEn: entry.inventoryUnitEn,
    }));

    // Scale realistic budget & shelf space relative to item costs so optimum is crisp & non-trivial
    const avgCost =
      entry.items.reduce((s, it) => s + it.cost, 0) / entry.items.length;
    const shelfLimit = 90;
    const budgetLimit = Math.round((avgCost * shelfLimit * 0.72) / 100) * 100;

    return {
      isEmptyCustom: false,
      model: {
        id: `dom-${entry.key}-inventory`,
        pillar,
        businessType: entry.businessType,
        businessName: trimmed,
        delivery: {
          enabled: false,
          costPerUnit: entry.deliveryCostPerUnit,
          maxDailyCapacity: entry.deliveryCap,
          maxDeliveryBudget: null,
        },
        nameAr: `${meta.titleAr}: ${labelAr}`,
        nameEn: `${meta.titleEn}: ${labelEn}`,
        descriptionAr: `تحديد كميات الطلب المثلى لنشاط «${labelAr}» لتعظيم الربح ضمن الميزانية وسعة التخزين.`,
        descriptionEn: `Optimize stock order quantities for ${labelEn} to maximize profit within budget and space.`,
        objectiveType: 'maximize',
        objectiveNameAr: 'صافي الربح المتوقع',
        objectiveNameEn: 'Expected Net Profit',
        objectiveUnitAr: 'جنيه',
        objectiveUnitEn: 'EGP',
        variables,
        constraints: [
          {
            id: `dom-${entry.key}-inv-c1`,
            nameAr: entry.inventoryConstraintsAr[0],
            nameEn: entry.inventoryConstraintsEn[0],
            coefficients: entry.items.map((it) => it.cost),
            operator: '<=',
            rhs: budgetLimit,
          },
          {
            id: `dom-${entry.key}-inv-c2`,
            nameAr: entry.inventoryConstraintsAr[1],
            nameEn: entry.inventoryConstraintsEn[1],
            coefficients: entry.items.map(() => 1),
            operator: '<=',
            rhs: shelfLimit,
          },
          {
            id: `dom-${entry.key}-inv-c3`,
            nameAr: entry.inventoryConstraintsAr[2],
            nameEn: entry.inventoryConstraintsEn[2],
            coefficients: [1, 0, 0],
            operator: '>=',
            rhs: 15,
          },
        ],
      },
    };
  }

  if (pillar === 'production') {
    const variables: DecisionVariable[] = entry.items.map((item, idx) => ({
      id: `dom-${entry.key}-prod-v${idx + 1}`,
      symbol: `x${idx + 1}`,
      nameAr: item.nameAr,
      nameEn: item.nameEn,
      coefficient: item.profit,
      type: 'integer',
      costPerUnit: item.cost,
      unitAr: entry.productionUnitAr,
      unitEn: entry.productionUnitEn,
    }));

    return {
      isEmptyCustom: false,
      model: {
        id: `dom-${entry.key}-production`,
        pillar,
        businessType: 'factory',
        businessName: trimmed,
        delivery: {
          enabled: false,
          costPerUnit: entry.deliveryCostPerUnit,
          maxDailyCapacity: entry.deliveryCap,
          maxDeliveryBudget: null,
        },
        nameAr: `${meta.titleAr}: ${labelAr}`,
        nameEn: `${meta.titleEn}: ${labelEn}`,
        descriptionAr: `تخطيط دفعات الإنتاج بالأعداد الصحيحة لنشاط «${labelAr}» وفق ساعات التشغيل والمواد الخام.`,
        descriptionEn: `Plan whole-number production batches for ${labelEn} within machine hours and raw material limits.`,
        objectiveType: 'maximize',
        objectiveNameAr: 'صافي ربح التشغيل',
        objectiveNameEn: 'Net Operating Profit',
        objectiveUnitAr: 'جنيه',
        objectiveUnitEn: 'EGP',
        variables,
        constraints: [
          {
            id: `dom-${entry.key}-prod-c1`,
            nameAr: entry.productionConstraintsAr[0],
            nameEn: entry.productionConstraintsEn[0],
            coefficients: entry.items.map((it) => it.machineHours),
            operator: '<=',
            rhs: 120,
          },
          {
            id: `dom-${entry.key}-prod-c2`,
            nameAr: entry.productionConstraintsAr[1],
            nameEn: entry.productionConstraintsEn[1],
            coefficients: entry.items.map((it) => it.rawMat),
            operator: '<=',
            rhs: 240,
          },
          {
            id: `dom-${entry.key}-prod-c3`,
            nameAr: entry.productionConstraintsAr[2],
            nameEn: entry.productionConstraintsEn[2],
            coefficients: [1, 0, 0],
            operator: '>=',
            rhs: 10,
          },
        ],
      },
    };
  }

  if (pillar === 'logistics') {
    const variables: DecisionVariable[] = entry.logisticsItems.map(
      (item, idx) => ({
        id: `dom-${entry.key}-log-v${idx + 1}`,
        symbol: `x${idx + 1}`,
        nameAr: item.nameAr,
        nameEn: item.nameEn,
        coefficient: item.profit,
        type: 'integer',
        unitAr: 'طلب',
        unitEn: 'orders',
      })
    );

    return {
      isEmptyCustom: false,
      model: {
        id: `dom-${entry.key}-logistics`,
        pillar,
        businessType: 'restaurant',
        businessName: trimmed,
        delivery: {
          enabled: true,
          costPerUnit: entry.deliveryCostPerUnit,
          maxDailyCapacity: entry.deliveryCap,
          maxDeliveryBudget: entry.deliveryCostPerUnit * entry.deliveryCap + 500,
        },
        nameAr: `${meta.titleAr}: ${labelAr}`,
        nameEn: `${meta.titleEn}: ${labelEn}`,
        descriptionAr: `توزيع الشحنات والمسارات اليومية لنشاط «${labelAr}» مع احتساب تكلفة وطاقة التوصيل تلقائياً.`,
        descriptionEn: `Optimize daily shipment routes for ${labelEn} while factoring in unit delivery cost and courier capacity.`,
        objectiveType: 'maximize',
        objectiveNameAr: 'صافي العائد بعد التوصيل',
        objectiveNameEn: 'Net Profit After Delivery',
        objectiveUnitAr: 'جنيه',
        objectiveUnitEn: 'EGP',
        variables,
        constraints: [
          {
            id: `dom-${entry.key}-log-c1`,
            nameAr: 'ساعات تشغيل التوصيل والأسطول',
            nameEn: 'Daily Fleet & Courier Hours',
            coefficients: entry.logisticsItems.map((it) => it.fleetHours),
            operator: '<=',
            rhs: 140,
          },
          {
            id: `dom-${entry.key}-log-c2`,
            nameAr: `الحد الأدنى لـ ${entry.logisticsItems[0].nameAr}`,
            nameEn: `Minimum ${entry.logisticsItems[0].nameEn}`,
            coefficients: [1, 0, 0],
            operator: '>=',
            rhs: 20,
          },
          {
            id: `dom-${entry.key}-log-c3`,
            nameAr: `الحد الأدنى لـ ${entry.logisticsItems[2].nameAr}`,
            nameEn: `Minimum ${entry.logisticsItems[2].nameEn}`,
            coefficients: [0, 0, 1],
            operator: '>=',
            rhs: 10,
          },
        ],
      },
    };
  }

  // Scheduling pillar (Minimize cost)
  const staffUnitAr = entry.staffUnitAr;
  const staffUnitEn = entry.staffUnitEn;
  const variables: DecisionVariable[] = [
    {
      id: `dom-${entry.key}-sch-v1`,
      symbol: 'x1',
      nameAr: 'وردية الصباح',
      nameEn: 'Morning Shift',
      coefficient: 400,
      type: 'integer',
      unitAr: staffUnitAr,
      unitEn: staffUnitEn,
    },
    {
      id: `dom-${entry.key}-sch-v2`,
      symbol: 'x2',
      nameAr: 'وردية المساء',
      nameEn: 'Evening Shift',
      coefficient: 520,
      type: 'integer',
      unitAr: staffUnitAr,
      unitEn: staffUnitEn,
    },
    {
      id: `dom-${entry.key}-sch-v3`,
      symbol: 'x3',
      nameAr: 'وردية الذروة والضغط',
      nameEn: 'Peak Hours Shift',
      coefficient: 650,
      type: 'integer',
      unitAr: staffUnitAr,
      unitEn: staffUnitEn,
    },
  ];

  return {
    isEmptyCustom: false,
    model: {
      id: `dom-${entry.key}-scheduling`,
      pillar,
      businessType: 'factory',
      businessName: trimmed,
      delivery: {
        enabled: false,
        costPerUnit: entry.deliveryCostPerUnit,
        maxDailyCapacity: entry.deliveryCap,
        maxDeliveryBudget: null,
      },
      nameAr: `${meta.titleAr}: ${labelAr}`,
      nameEn: `${meta.titleEn}: ${labelEn}`,
      descriptionAr: `توزيع الموارد والورديات لنشاط «${labelAr}» لتغطية ساعات العمل والطلب بأقل تكلفة تشغيلية.`,
      descriptionEn: `Schedule shifts and team capacity for ${labelEn} to cover daily service demand at minimum cost.`,
      objectiveType: 'minimize',
      objectiveNameAr: 'إجمالي تكلفة التشغيل والورديات',
      objectiveNameEn: 'Total Shift & Staffing Cost',
      objectiveUnitAr: 'جنيه',
      objectiveUnitEn: 'EGP',
      variables,
      constraints: [
        {
          id: `dom-${entry.key}-sch-c1`,
          nameAr: 'إجمالي ساعات التغطية اليومية المطلوبة',
          nameEn: 'Required Daily Service Hours',
          coefficients: [6, 6, 8],
          operator: '>=',
          rhs: 96,
        },
        {
          id: `dom-${entry.key}-sch-c2`,
          nameAr: 'الحد الأدنى لفريق وردية الصباح',
          nameEn: 'Minimum Morning Shift Team',
          coefficients: [1, 0, 0],
          operator: '>=',
          rhs: 4,
        },
        {
          id: `dom-${entry.key}-sch-c3`,
          nameAr: 'الحد الأدنى لفريق وردية المساء',
          nameEn: 'Minimum Evening Shift Team',
          coefficients: [0, 1, 0],
          operator: '>=',
          rhs: 3,
        },
        {
          id: `dom-${entry.key}-sch-c4`,
          nameAr: 'أقصى طاقة للفريق المتاح يومياً',
          nameEn: 'Maximum Available Daily Team Size',
          coefficients: [1, 1, 1],
          operator: '<=',
          rhs: 18,
        },
      ],
    },
  };
}

export function getNeutralInitialModel(): ORModel {
  return createEmptyCustomPillarModel('', 'inventory');
}

export function isModelCleanEmptyPlaceholder(
  model: ORModel,
  _lang: Lang
): boolean {
  return (
    model.variables.length > 0 &&
    model.variables.every(
      (v) => v.nameAr.trim() === '' && v.nameEn.trim() === '' && v.coefficient === 0
    )
  );
}
