import {
  BusinessType,
  Constraint,
  DecisionPillarId,
  DecisionVariable,
  DeliveryConfig,
  ORModel,
} from '../types/or';
import { Lang } from './i18n';
import { offlineGenerateDomainModel } from './domainGenerator';
import {
  offlineBuildModelFromText,
  offlineChatTurn,
  offlineParseConstraintFromText,
} from './offlineCopilot';
import { assessProblemDescriptionCompleteness } from './problemValidation';

const AI_MODEL_BUILD_TIMEOUT_MS = 3500;
const AI_COPILOT_TIMEOUT_MS = 6000;
const AI_ASYNC_TOOL_TIMEOUT_MS = 10000;

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return {
      ok: res.ok,
      data: data && typeof data === 'object' ? data : {},
    };
  } finally {
    clearTimeout(timer);
  }
}

function normalizePillar(
  rawVal: unknown,
  fallback?: DecisionPillarId
): DecisionPillarId | undefined {
  if (
    rawVal === 'inventory' ||
    rawVal === 'production' ||
    rawVal === 'logistics' ||
    rawVal === 'scheduling'
  ) {
    return rawVal;
  }
  return fallback;
}

function normalizeBusinessType(
  rawVal: unknown,
  fallback?: BusinessType
): BusinessType | undefined {
  if (rawVal === 'grocery' || rawVal === 'factory' || rawVal === 'restaurant') {
    return rawVal;
  }
  return fallback;
}

function normalizeDeliveryConfig(
  rawDelivery: unknown,
  fallback?: DeliveryConfig
): DeliveryConfig | undefined {
  if (!rawDelivery || typeof rawDelivery !== 'object') {
    return fallback;
  }
  const d = rawDelivery as Record<string, unknown>;
  const rawBudget = d.maxDeliveryBudget;
  const maxDeliveryBudget =
    rawBudget !== null && rawBudget !== undefined && Number(rawBudget) > 0
      ? Number(rawBudget)
      : null;

  return {
    enabled: Boolean(d.enabled),
    costPerUnit: Math.max(0, Number(d.costPerUnit) || 0),
    maxDailyCapacity: Math.max(0, Number(d.maxDailyCapacity) || 0),
    maxDeliveryBudget,
  };
}

function normalizeRawModel(
  raw: Record<string, unknown>,
  fallbackDesc: string,
  baseModel?: ORModel
): ORModel {
  const vars = Array.isArray(raw.variables) ? raw.variables : [];
  const constraints = Array.isArray(raw.constraints) ? raw.constraints : [];

  return {
    id: `ai-${Date.now()}`,
    pillar: normalizePillar(raw.pillar, baseModel?.pillar),
    businessType: normalizeBusinessType(raw.businessType, baseModel?.businessType),
    businessName:
      typeof raw.businessName === 'string' && raw.businessName.trim()
        ? raw.businessName.trim()
        : baseModel?.businessName,
    delivery: normalizeDeliveryConfig(raw.delivery, baseModel?.delivery),
    nameAr: String(raw.nameAr || 'خطة قرار مخصصة'),
    nameEn: String(raw.nameEn || 'Custom Decision Plan'),
    descriptionAr: String(raw.descriptionAr || fallbackDesc),
    descriptionEn: String(raw.descriptionEn || fallbackDesc),
    objectiveType: raw.objectiveType === 'minimize' ? 'minimize' : 'maximize',
    objectiveNameAr: String(raw.objectiveNameAr || 'الهدف التشغيلي'),
    objectiveNameEn: String(raw.objectiveNameEn || 'Objective'),
    objectiveUnitAr: String(raw.objectiveUnitAr || 'جنيه'),
    objectiveUnitEn: String(raw.objectiveUnitEn || 'EGP'),
    variables: vars.map((v: Record<string, unknown>, i: number) => ({
      id: `gv-${Date.now()}-${i}`,
      symbol: String(v.symbol || `x${i + 1}`),
      nameAr: String(v.nameAr || `عنصر ${i + 1}`),
      nameEn: String(v.nameEn || `Item ${i + 1}`),
      coefficient: Number(v.coefficient) || 0,
      type:
        v.type === 'integer' || v.type === 'binary' ? v.type : 'continuous',
      unitAr: String(v.unitAr || 'وحدة'),
      unitEn: String(v.unitEn || 'unit'),
    })),
    constraints: constraints.map((c: Record<string, unknown>, i: number) => ({
      id: `gc-${Date.now()}-${i}`,
      nameAr: String(c.nameAr || `شرط ${i + 1}`),
      nameEn: String(c.nameEn || `Rule ${i + 1}`),
      coefficients: Array.isArray(c.coefficients)
        ? c.coefficients.map((x) => Number(x) || 0)
        : [],
      operator:
        c.operator === '>=' || c.operator === '=' ? c.operator : '<=',
      rhs: Number(c.rhs) || 0,
    })),
  };
}

export type BuildModelResult =
  | { status: 'ok'; model: ORModel; usedGemini: boolean }
  | { status: 'needs_info'; missingMessage: string; usedGemini: boolean };

export async function buildModelFromPlainText(
  prompt: string,
  lang: Lang,
  baseModel?: ORModel,
  timeoutMs = AI_MODEL_BUILD_TIMEOUT_MS
): Promise<BuildModelResult> {
  const localCheck = assessProblemDescriptionCompleteness(
    prompt,
    lang,
    baseModel?.delivery
  );
  if (!localCheck.isComplete) {
    return {
      status: 'needs_info',
      missingMessage: localCheck.message ?? '',
      usedGemini: false,
    };
  }

  try {
    const { ok, data } = await fetchJsonWithTimeout(
      '/api/copilot',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'build_model',
          prompt,
          lang,
          businessName: baseModel?.businessName,
          pillar: baseModel?.pillar,
          delivery: baseModel?.delivery,
        }),
      },
      timeoutMs
    );

    if (ok && data.available && data.isComplete === false) {
      const msg =
        lang === 'ar'
          ? String(data.missingInfoAr || '').trim()
          : String(data.missingInfoEn || '').trim();
      return {
        status: 'needs_info',
        missingMessage:
          msg ||
          (lang === 'ar'
            ? 'محتاجين شوية أرقام إضافية (زي الميزانية أو ربح كل صنف) علشان نحسبلك الخطة بدقة.'
            : 'Please add the missing numbers (such as budget or item profit) so we can optimize accurately.'),
        usedGemini: true,
      };
    }

    const rawModel = data.model as Record<string, unknown> | undefined;
    if (
      ok &&
      data.available &&
      rawModel &&
      Array.isArray(rawModel.variables) &&
      rawModel.variables.length > 0 &&
      Array.isArray(rawModel.constraints) &&
      rawModel.constraints.length > 0
    ) {
      return {
        status: 'ok',
        model: normalizeRawModel(rawModel, prompt, baseModel),
        usedGemini: true,
      };
    }
  } catch {
    // AbortError, timeout, network offline, or invalid JSON -> instant deterministic fallback
  }

  return {
    status: 'ok',
    model: offlineBuildModelFromText(prompt, {
      businessName: baseModel?.businessName,
      businessType: baseModel?.businessType,
      pillar: baseModel?.pillar,
    }),
    usedGemini: false,
  };
}

export async function parseConstraintFromPlainText(
  sentence: string,
  variables: DecisionVariable[],
  lang: Lang
): Promise<{ constraint: Constraint; usedGemini: boolean }> {
  try {
    const { ok, data } = await fetchJsonWithTimeout(
      '/api/copilot',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'parse_constraint',
          sentence,
          variables: variables.map((v) => ({
            nameAr: v.nameAr,
            nameEn: v.nameEn,
            unitAr: v.unitAr,
            unitEn: v.unitEn,
          })),
          lang,
        }),
      },
      AI_MODEL_BUILD_TIMEOUT_MS
    );

    const raw = data.constraint as Record<string, unknown> | undefined;
    const rawCoeffs =
      raw && Array.isArray(raw.coefficients) ? raw.coefficients : null;
    if (ok && data.available && raw && rawCoeffs) {
      const coeffs = variables.map((_, idx) => Number(rawCoeffs[idx]) || 0);
      const op =
        raw.operator === '>=' || raw.operator === '=' ? raw.operator : '<=';
      return {
        constraint: {
          id: `rule-${Date.now()}`,
          nameAr: String(raw.nameAr || sentence.slice(0, 60)),
          nameEn: String(raw.nameEn || sentence.slice(0, 60)),
          coefficients: coeffs,
          operator: op,
          rhs: Number(raw.rhs) || 0,
        },
        usedGemini: true,
      };
    }
  } catch {
    // Fallback cleanly to deterministic offline constraint parser
  }

  return {
    constraint: offlineParseConstraintFromText(sentence, variables, lang),
    usedGemini: false,
  };
}

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export async function sendChatTurn(
  messages: ChatHistoryTurn[],
  currentModel: ORModel,
  lang: Lang
): Promise<{
  reply: string;
  shouldUpdateModel: boolean;
  updatedModel: ORModel | null;
  usedGemini: boolean;
}> {
  const latestUserMsg = messages[messages.length - 1]?.content ?? '';

  try {
    const { ok, data } = await fetchJsonWithTimeout(
      '/api/copilot',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'chat',
          messages,
          currentModel,
          lang,
        }),
      },
      AI_COPILOT_TIMEOUT_MS
    );

    const rawModel = data.model as Record<string, unknown> | undefined;
    if (ok && data.available && typeof data.reply === 'string') {
      const hasValidModel =
        Boolean(data.shouldUpdateModel) &&
        Boolean(rawModel) &&
        Array.isArray(rawModel?.variables) &&
        rawModel.variables.length > 0;

      return {
        reply: data.reply,
        shouldUpdateModel: hasValidModel,
        updatedModel:
          hasValidModel && rawModel
            ? normalizeRawModel(rawModel, latestUserMsg, currentModel)
            : null,
        usedGemini: true,
      };
    }
  } catch {
    // Fallback cleanly to deterministic offline conversational advisor
  }

  const offline = offlineChatTurn(latestUserMsg, currentModel, lang);
  return {
    ...offline,
    usedGemini: false,
  };
}

export async function generateDomainModel(params: {
  businessName: string;
  pillar: DecisionPillarId;
  lang: Lang;
}): Promise<{ model: ORModel; usedGemini: boolean; isEmptyCustom: boolean }> {
  const { businessName, pillar, lang } = params;
  const trimmed = businessName.trim();

  try {
    const { ok, data } = await fetchJsonWithTimeout(
      '/api/copilot',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate_domain_model',
          businessName: trimmed,
          pillar,
          lang,
        }),
      },
      AI_MODEL_BUILD_TIMEOUT_MS
    );

    const rawModel = data.model as Record<string, unknown> | undefined;
    if (
      ok &&
      data.available &&
      rawModel &&
      Array.isArray(rawModel.variables) &&
      rawModel.variables.length > 0 &&
      Array.isArray(rawModel.constraints) &&
      rawModel.constraints.length > 0
    ) {
      const normalized = normalizeRawModel(rawModel, trimmed);
      normalized.pillar = pillar;
      normalized.businessName = trimmed;
      return {
        model: normalized,
        usedGemini: true,
        isEmptyCustom: false,
      };
    }
  } catch {
    // Fallback cleanly to smart Arabic/English domain dictionary or clean empty template
  }

  const offline = offlineGenerateDomainModel(trimmed, pillar);
  return {
    model: offline.model,
    usedGemini: false,
    isEmptyCustom: offline.isEmptyCustom,
  };
}

export async function startDeepResearch(
  prompt: string
): Promise<{ interactionId: string; status: string }> {
  const { ok, data } = await fetchJsonWithTimeout(
    '/api/research',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    },
    AI_ASYNC_TOOL_TIMEOUT_MS
  );
  if (!ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'Deep Research failed to start'
    );
  }
  return {
    interactionId: String(data.interactionId),
    status: String(data.status || 'in_progress'),
  };
}

export async function pollDeepResearch(interactionId: string) {
  const { ok, data } = await fetchJsonWithTimeout(
    `/api/research/${encodeURIComponent(interactionId)}`,
    {},
    AI_ASYNC_TOOL_TIMEOUT_MS
  );
  if (!ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'Failed to poll research status'
    );
  }
  return data as unknown as import('./researchParser').ParsedResearchInteraction;
}

export async function runSmartSearchMatch(params: {
  queryText?: string;
  media?: { data: string; mimeType: string };
  candidates: { id: string; text: string }[];
}): Promise<{ id: string; score: number; similarityPct: number }[]> {
  const { ok, data } = await fetchJsonWithTimeout(
    '/api/search-match',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    },
    AI_ASYNC_TOOL_TIMEOUT_MS
  );
  if (!ok) {
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'Semantic search request failed'
    );
  }
  return Array.isArray(data.matches) ? data.matches : [];
}
