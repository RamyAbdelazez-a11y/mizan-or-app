import {
  DecisionHistoryEntry,
  ORModel,
  OROptimizationResult,
} from '../types/or';
import { resolveBusinessDisplayName } from './businessProfiles';
import { formatNum, Lang } from './i18n';

export const HISTORY_STORAGE_KEY = 'mizan_decision_history_v1';
const MAX_HISTORY_ENTRIES = 30;

function stripBlankFlags(model: ORModel): ORModel {
  return {
    ...model,
    objectiveNameAr: model.objectiveNameAr.trim() || 'الهدف الأساسي',
    objectiveNameEn: model.objectiveNameEn.trim() || 'Primary Goal',
    objectiveUnitAr: model.objectiveUnitAr.trim() || 'جنيه',
    objectiveUnitEn: model.objectiveUnitEn.trim() || 'EGP',
    delivery: model.delivery
      ? {
          enabled: model.delivery.enabled,
          costPerUnit: model.delivery.costPerUnit,
          maxDailyCapacity: model.delivery.maxDailyCapacity,
          maxDeliveryBudget: model.delivery.maxDeliveryBudget ?? null,
        }
      : undefined,
    variables: model.variables.map((v) => ({
      ...v,
      coeffBlank: false,
    })),
    constraints: model.constraints.map((c) => ({
      ...c,
      rhsBlank: false,
      coeffsBlank: c.coefficients.map(() => false),
    })),
  };
}

function sanitizeLoadedModel(rawModel: unknown): ORModel | null {
  if (!rawModel || typeof rawModel !== 'object') return null;
  const m = rawModel as Record<string, unknown>;
  if (!Array.isArray(m.variables) || m.variables.length === 0) return null;

  const variables = m.variables
    .filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object')
    .map((v, i) => ({
      id: typeof v.id === 'string' && v.id ? v.id : `v-${i + 1}`,
      symbol: typeof v.symbol === 'string' && v.symbol ? v.symbol : `x${i + 1}`,
      nameAr: typeof v.nameAr === 'string' ? v.nameAr : '',
      nameEn: typeof v.nameEn === 'string' ? v.nameEn : '',
      coefficient:
        typeof v.coefficient === 'number' && Number.isFinite(v.coefficient)
          ? v.coefficient
          : 0,
      type:
        v.type === 'integer' || v.type === 'binary'
          ? (v.type as 'integer' | 'binary')
          : ('continuous' as const),
      unitAr: typeof v.unitAr === 'string' ? v.unitAr : 'وحدة',
      unitEn: typeof v.unitEn === 'string' ? v.unitEn : 'unit',
      coeffBlank: Boolean(v.coeffBlank),
    }));

  if (variables.length === 0) return null;

  const rawConstraints = Array.isArray(m.constraints) ? m.constraints : [];
  const constraints = rawConstraints
    .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === 'object')
    .map((c, i) => {
      const rawCoeffs = Array.isArray(c.coefficients) ? c.coefficients : [];
      return {
        id: typeof c.id === 'string' && c.id ? c.id : `c-${i + 1}`,
        nameAr: typeof c.nameAr === 'string' ? c.nameAr : `شرط ${i + 1}`,
        nameEn: typeof c.nameEn === 'string' ? c.nameEn : `Rule ${i + 1}`,
        coefficients: variables.map((_, j) => {
          const val = Number(rawCoeffs[j]);
          return Number.isFinite(val) ? val : 0;
        }),
        operator:
          c.operator === '>=' || c.operator === '='
            ? (c.operator as '>=' | '=')
            : ('<=' as const),
        rhs: typeof c.rhs === 'number' && Number.isFinite(c.rhs) ? c.rhs : 0,
        rhsBlank: Boolean(c.rhsBlank),
      };
    });

  const rawDelivery =
    m.delivery && typeof m.delivery === 'object'
      ? (m.delivery as Record<string, unknown>)
      : null;

  return {
    id: typeof m.id === 'string' && m.id ? m.id : `restored-${Date.now()}`,
    businessName: typeof m.businessName === 'string' ? m.businessName : undefined,
    businessType:
      m.businessType === 'grocery' ||
      m.businessType === 'factory' ||
      m.businessType === 'restaurant'
        ? m.businessType
        : undefined,
    pillar:
      m.pillar === 'inventory' ||
      m.pillar === 'production' ||
      m.pillar === 'logistics' ||
      m.pillar === 'scheduling'
        ? m.pillar
        : undefined,
    pillars: Array.isArray(m.pillars)
      ? m.pillars.filter(
          (p): p is 'inventory' | 'production' | 'logistics' | 'scheduling' =>
            p === 'inventory' ||
            p === 'production' ||
            p === 'logistics' ||
            p === 'scheduling'
        )
      : undefined,
    delivery: rawDelivery
      ? {
          enabled: Boolean(rawDelivery.enabled),
          costPerUnit: Math.max(
            0,
            Number.isFinite(Number(rawDelivery.costPerUnit))
              ? Number(rawDelivery.costPerUnit)
              : 0
          ),
          maxDailyCapacity: Math.max(
            0,
            Number.isFinite(Number(rawDelivery.maxDailyCapacity))
              ? Number(rawDelivery.maxDailyCapacity)
              : 0
          ),
          maxDeliveryBudget:
            rawDelivery.maxDeliveryBudget !== null &&
            rawDelivery.maxDeliveryBudget !== undefined &&
            Number.isFinite(Number(rawDelivery.maxDeliveryBudget)) &&
            Number(rawDelivery.maxDeliveryBudget) > 0
              ? Number(rawDelivery.maxDeliveryBudget)
              : null,
        }
      : undefined,
    nameAr: typeof m.nameAr === 'string' ? m.nameAr : 'خطة قرار',
    nameEn: typeof m.nameEn === 'string' ? m.nameEn : 'Decision Plan',
    descriptionAr: typeof m.descriptionAr === 'string' ? m.descriptionAr : '',
    descriptionEn: typeof m.descriptionEn === 'string' ? m.descriptionEn : '',
    objectiveType: m.objectiveType === 'minimize' ? 'minimize' : 'maximize',
    objectiveNameAr:
      typeof m.objectiveNameAr === 'string' ? m.objectiveNameAr : 'الهدف الأساسي',
    objectiveNameEn:
      typeof m.objectiveNameEn === 'string' ? m.objectiveNameEn : 'Primary Goal',
    objectiveUnitAr:
      typeof m.objectiveUnitAr === 'string' ? m.objectiveUnitAr : 'جنيه',
    objectiveUnitEn:
      typeof m.objectiveUnitEn === 'string' ? m.objectiveUnitEn : 'EGP',
    variables,
    constraints,
  };
}

export function parseDecisionHistoryFromRaw(
  raw: string | null
): DecisionHistoryEntry[] {
  try {
    if (!raw || typeof raw !== 'string') return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: DecisionHistoryEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
      if (typeof obj.timestampIso !== 'string') continue;
      const cleanModel = sanitizeLoadedModel(obj.model);
      if (!cleanModel) continue;

      const status =
        obj.status === 'unique_optimal' ||
        obj.status === 'multiple_optimal' ||
        obj.status === 'infeasible' ||
        obj.status === 'unbounded'
          ? obj.status
          : 'unique_optimal';

      const optimalValue =
        typeof obj.optimalValue === 'number' && Number.isFinite(obj.optimalValue)
          ? obj.optimalValue
          : null;

      valid.push({
        id: obj.id,
        businessName:
          typeof obj.businessName === 'string' && obj.businessName.trim()
            ? obj.businessName.trim()
            : cleanModel.businessName || cleanModel.nameAr,
        titleAr:
          typeof obj.titleAr === 'string' && obj.titleAr.trim()
            ? obj.titleAr
            : cleanModel.nameAr,
        titleEn:
          typeof obj.titleEn === 'string' && obj.titleEn.trim()
            ? obj.titleEn
            : cleanModel.nameEn,
        timestampIso: obj.timestampIso,
        objectiveType: obj.objectiveType === 'minimize' ? 'minimize' : 'maximize',
        status,
        optimalValue,
        objectiveUnitAr:
          typeof obj.objectiveUnitAr === 'string' && obj.objectiveUnitAr.trim()
            ? obj.objectiveUnitAr
            : cleanModel.objectiveUnitAr,
        objectiveUnitEn:
          typeof obj.objectiveUnitEn === 'string' && obj.objectiveUnitEn.trim()
            ? obj.objectiveUnitEn
            : cleanModel.objectiveUnitEn,
        model: cleanModel,
      });
    }
    return valid.slice(0, MAX_HISTORY_ENTRIES);
  } catch {
    return [];
  }
}

export function loadDecisionHistory(): DecisionHistoryEntry[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    return parseDecisionHistoryFromRaw(raw);
  } catch {
    return [];
  }
}

export function saveDecisionHistory(entries: DecisionHistoryEntry[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_HISTORY_ENTRIES))
    );
  } catch {
    // Ignore localStorage quota or private mode errors
  }
}

export function upsertDecisionHistoryEntry(
  entries: DecisionHistoryEntry[],
  params: {
    activeId?: string | null;
    model: ORModel;
    result: OROptimizationResult;
    timestampIso?: string;
  }
): { entries: DecisionHistoryEntry[]; savedEntry: DecisionHistoryEntry } {
  const { activeId, model, result, timestampIso = new Date().toISOString() } = params;
  const cleanModel = stripBlankFlags(model);
  const businessName = (
    cleanModel.businessName?.trim() ||
    resolveBusinessDisplayName(cleanModel.businessName, cleanModel.businessType, 'ar')
  ).trim();

  const existing = activeId ? entries.find((e) => e.id === activeId) : undefined;
  const id = existing ? existing.id : `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  const savedEntry: DecisionHistoryEntry = {
    id,
    businessName,
    titleAr: cleanModel.nameAr?.trim() || businessName,
    titleEn: cleanModel.nameEn?.trim() || businessName,
    timestampIso,
    objectiveType: cleanModel.objectiveType,
    status: result.status,
    optimalValue: result.objectiveValue ? result.objectiveValue.decimal : null,
    objectiveUnitAr: cleanModel.objectiveUnitAr,
    objectiveUnitEn: cleanModel.objectiveUnitEn,
    model: cleanModel,
  };

  const remaining = entries.filter((e) => e.id !== id);
  const nextEntries = [savedEntry, ...remaining].slice(0, MAX_HISTORY_ENTRIES);
  return { entries: nextEntries, savedEntry };
}

export function deleteDecisionHistoryEntry(
  entries: DecisionHistoryEntry[],
  id: string
): DecisionHistoryEntry[] {
  return entries.filter((e) => e.id !== id);
}

export function formatHistoryResultSummary(
  entry: DecisionHistoryEntry,
  lang: Lang
): string {
  const isAr = lang === 'ar';
  if (entry.status === 'infeasible') {
    return isAr ? 'الشروط متعارضة' : 'Conflicting rules';
  }
  if (entry.status === 'unbounded' || entry.optimalValue === null) {
    return isAr ? 'الحل غير محدود' : 'Unbounded';
  }
  const unit = isAr ? entry.objectiveUnitAr : entry.objectiveUnitEn;
  const formatted = formatNum(entry.optimalValue, lang, 2);
  if (entry.objectiveType === 'minimize') {
    return isAr ? `أقل تكلفة: ${formatted} ${unit}` : `Min Cost: ${formatted} ${unit}`;
  }
  return isAr ? `صافي المكسب: ${formatted} ${unit}` : `Net Profit: ${formatted} ${unit}`;
}

export function formatHistoryTimestamp(iso: string, lang: Lang): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return '';
  }
}
