import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import {
  extractResearchInteraction,
  RawInteractionShape,
} from './src/utils/researchParser';
import { rankCandidatesByEmbedding } from './src/utils/similarity';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '10mb' }));

function getApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY || process.env.API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY' || key.trim() === '') return null;
  return key.trim();
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateWithModel(
  ai: GoogleGenAI,
  params: Omit<Parameters<typeof ai.models.generateContent>[0], 'model'>
) {
  return await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    ...params,
  });
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

app.get('/api/copilot/status', (_req, res) => {
  res.json({ geminiActive: getApiKey() !== null });
});

app.post('/api/copilot', async (req, res) => {
  const apiKey = getApiKey();
  if (!apiKey) {
    res.json({ available: false, reason: 'NO_API_KEY' });
    return;
  }

  const { action, prompt, sentence, variables, lang, model, result } = req.body ?? {};

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    if (action === 'generate_domain_model') {
      const { businessName, pillar } = req.body ?? {};
      if (!businessName || typeof businessName !== 'string') {
        res.status(400).json({ error: 'businessName is required' });
        return;
      }

      const validPillar =
        pillar === 'inventory' ||
        pillar === 'production' ||
        pillar === 'logistics' ||
        pillar === 'scheduling'
          ? pillar
          : 'inventory';

      const pillarGuidance: Record<string, string> = {
        inventory:
          'Inventory & Stock Allocation: Maximize net profit (objectiveType="maximize"). Populate 3 realistic items specific to this exact business with realistic unit profits, appropriate domain units (e.g. "علبة"/"boxes" for pharmacy, "قطعة"/"pieces" for clothing, "وحدة"/"units"), and constraints for Capital Budget (<=), Shelf/Warehouse Capacity (<=), and Minimum Stock Demand (>=). Disable delivery unless relevant.',
        production:
          'Production Mix & Capacity: Maximize operating profit (objectiveType="maximize") with type="integer" for all items. Populate 3 realistic production products/batches specific to this exact business, and constraints for Machine/Operating Hours (<=), Labor/Team Hours (<=) or Raw Material Limits (<=), and Minimum Order Quota (>=).',
        logistics:
          'Logistics & Delivery Routing Cost: Populate 3 realistic delivery zones/routes or shipment tiers specific to this business, either minimizing total shipping cost (objectiveType="minimize") with SLA zone quotas (>=) and fleet capacity (<=), OR maximizing net profit after delivery with delivery={ enabled: true, costPerUnit, maxDailyCapacity, maxDeliveryBudget }.',
        scheduling:
          'Shift & Resource Scheduling: Minimize total operating/staffing cost (objectiveType="minimize") with type="integer" for all shift/channel slots (e.g. Morning/Evening/Peak shifts or channels tailored to this exact business), and constraints for Minimum Coverage/Demand per shift or period (>=) and Total Team/Capacity Limit (<=).',
      };

      const response = await generateWithModel(ai, {
        contents: `Generate a realistic, mathematically solvable Operations Research optimization model for this exact business and operational decision pillar:
Business Name: "${businessName.trim()}"
Decision Pillar: "${validPillar}"
Pillar Specification: ${pillarGuidance[validPillar]}

Ensure:
1. All item names, unit labels (e.g., علبة / boxes for pharmacy, قطعة / pieces for garments, دفعة / batches for print shop, وردية / shifts for scheduling), and constraints are 100% authentic to "${businessName.trim()}" — NEVER generic grocery rice/oil items unless the business is a grocery store.
2. The model MUST be mathematically feasible with non-zero optimal values and at least one binding resource constraint so ROI comparison and bottleneck insights work cleanly.
3. Pure Arabic text in all *Ar fields (zero English letters or math symbols like x1, <=, >=) and pure English text in all *En fields (zero Arabic characters).`,
        config: {
          systemInstruction:
            'You are an expert Operations Research & Decision Intelligence architect. Return a valid, realistic, feasible LP/MIP JSON matching the schema strictly. Use pure Arabic in *Ar fields and pure English in *En fields.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              businessType: { type: Type.STRING, enum: ['grocery', 'factory', 'restaurant'] },
              delivery: {
                type: Type.OBJECT,
                properties: {
                  enabled: { type: Type.BOOLEAN },
                  costPerUnit: { type: Type.NUMBER },
                  maxDailyCapacity: { type: Type.NUMBER },
                  maxDeliveryBudget: { type: Type.NUMBER, nullable: true },
                },
                required: ['enabled', 'costPerUnit', 'maxDailyCapacity'],
              },
              nameAr: { type: Type.STRING },
              nameEn: { type: Type.STRING },
              descriptionAr: { type: Type.STRING },
              descriptionEn: { type: Type.STRING },
              objectiveType: { type: Type.STRING, enum: ['maximize', 'minimize'] },
              objectiveNameAr: { type: Type.STRING },
              objectiveNameEn: { type: Type.STRING },
              objectiveUnitAr: { type: Type.STRING },
              objectiveUnitEn: { type: Type.STRING },
              variables: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    symbol: { type: Type.STRING },
                    nameAr: { type: Type.STRING },
                    nameEn: { type: Type.STRING },
                    coefficient: { type: Type.NUMBER },
                    type: { type: Type.STRING, enum: ['continuous', 'integer', 'binary'] },
                    unitAr: { type: Type.STRING },
                    unitEn: { type: Type.STRING },
                  },
                  required: ['symbol', 'nameAr', 'nameEn', 'coefficient', 'type', 'unitAr', 'unitEn'],
                },
              },
              constraints: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    nameAr: { type: Type.STRING },
                    nameEn: { type: Type.STRING },
                    coefficients: {
                      type: Type.ARRAY,
                      items: { type: Type.NUMBER },
                    },
                    operator: { type: Type.STRING, enum: ['<=', '>=', '='] },
                    rhs: { type: Type.NUMBER },
                  },
                  required: ['nameAr', 'nameEn', 'coefficients', 'operator', 'rhs'],
                },
              },
            },
            required: [
              'nameAr',
              'nameEn',
              'objectiveType',
              'objectiveNameAr',
              'objectiveNameEn',
              'objectiveUnitAr',
              'objectiveUnitEn',
              'variables',
              'constraints',
            ],
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown>>(response.text, {});
      res.json({ available: true, model: parsed });
      return;
    }

    if (action === 'build_model') {
      const { businessName, pillar, delivery } = req.body ?? {};
      if (!prompt || typeof prompt !== 'string') {
        res.status(400).json({ error: 'Prompt is required' });
        return;
      }

      const contextHint = businessName
        ? `\nActive Business Context: "${String(businessName)}"${pillar ? ` (Decision Pillar: ${String(pillar)})` : ''}.`
        : '';
      const deliveryHint =
        delivery && delivery.enabled
          ? `\nUser enabled Delivery settings: costPerUnit=${Number(delivery.costPerUnit) || 0}, maxDailyCapacity=${Number(delivery.maxDailyCapacity) || 0}. Do NOT treat missing capacity as missing if maxDailyCapacity > 0.`
          : '';

      const response = await generateWithModel(ai, {
        contents: `Convert this everyday business or Operations Research problem description into a structured Linear/Integer Programming model JSON:${contextHint}${deliveryHint}\n\n"${prompt}"`,
        config: {
          systemInstruction:
            'You are an expert Operations Research engineer. First check if the user provided enough critical numbers to formulate a real optimization model (both item profit/cost values AND at least one budget, capacity, time, or quota limit). If critical numbers are missing (for example, they forgot item profits/costs or forgot any budget/capacity/quota limit), set isComplete=false, keep variables/constraints empty, and write a brief friendly clarification asking for the missing numbers in pure Egyptian Arabic in missingInfoAr (zero English words) and pure English in missingInfoEn (zero Arabic words) — never invent fake numbers. Otherwise set isComplete=true and ALWAYS populate ALL decision variables AND ALL linear constraints from the text (e.g., budget <= 20000 using unit purchase costs as coefficients, warehouse/shelf capacity <= 100 using [1,1,...], machine hours <= 30, minimum quotas >= X). Never return an empty constraints array when isComplete=true. Provide pure Arabic labels in *Ar fields (zero English words) and pure English labels in *En fields (zero Arabic words).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isComplete: { type: Type.BOOLEAN },
              missingInfoAr: { type: Type.STRING },
              missingInfoEn: { type: Type.STRING },
              businessType: { type: Type.STRING, enum: ['grocery', 'factory', 'restaurant'] },
              delivery: {
                type: Type.OBJECT,
                properties: {
                  enabled: { type: Type.BOOLEAN },
                  costPerUnit: { type: Type.NUMBER },
                  maxDailyCapacity: { type: Type.NUMBER },
                  maxDeliveryBudget: { type: Type.NUMBER, nullable: true },
                },
                required: ['enabled', 'costPerUnit', 'maxDailyCapacity'],
              },
              nameAr: { type: Type.STRING },
              nameEn: { type: Type.STRING },
              descriptionAr: { type: Type.STRING },
              descriptionEn: { type: Type.STRING },
              objectiveType: { type: Type.STRING, enum: ['maximize', 'minimize'] },
              objectiveNameAr: { type: Type.STRING },
              objectiveNameEn: { type: Type.STRING },
              objectiveUnitAr: { type: Type.STRING },
              objectiveUnitEn: { type: Type.STRING },
              variables: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    symbol: { type: Type.STRING },
                    nameAr: { type: Type.STRING },
                    nameEn: { type: Type.STRING },
                    coefficient: { type: Type.NUMBER },
                    type: { type: Type.STRING, enum: ['continuous', 'integer', 'binary'] },
                    unitAr: { type: Type.STRING },
                    unitEn: { type: Type.STRING },
                  },
                  required: ['symbol', 'nameAr', 'nameEn', 'coefficient', 'type'],
                },
              },
              constraints: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    nameAr: { type: Type.STRING },
                    nameEn: { type: Type.STRING },
                    coefficients: {
                      type: Type.ARRAY,
                      items: { type: Type.NUMBER },
                    },
                    operator: { type: Type.STRING, enum: ['<=', '>=', '='] },
                    rhs: { type: Type.NUMBER },
                  },
                  required: ['nameAr', 'nameEn', 'coefficients', 'operator', 'rhs'],
                },
              },
            },
            required: ['isComplete'],
          },
        },
      });

      const parsed = safeJsonParse<{
        isComplete?: boolean;
        missingInfoAr?: string;
        missingInfoEn?: string;
        [key: string]: unknown;
      }>(response.text, {});
      res.json({
        available: true,
        isComplete: parsed.isComplete !== false,
        missingInfoAr: parsed.missingInfoAr,
        missingInfoEn: parsed.missingInfoEn,
        model: parsed.isComplete === false ? null : parsed,
      });
      return;
    }

    if (action === 'parse_constraint') {
      if (!sentence || typeof sentence !== 'string' || !Array.isArray(variables)) {
        res.status(400).json({ error: 'Sentence and variables are required' });
        return;
      }

      const varList = variables
        .map(
          (v: { nameAr?: string; nameEn?: string; unitAr?: string; unitEn?: string }, idx: number) =>
            `${idx + 1}. Arabic="${v.nameAr ?? ''}", English="${v.nameEn ?? ''}", Unit="${lang === 'en' ? v.unitEn ?? '' : v.unitAr ?? ''}"`
        )
        .join('\n');

      const response = await generateWithModel(ai, {
        contents: `Translate this plain-language rule into a single linear constraint over the listed decision variables (length of coefficients array MUST equal ${variables.length}):\n\nVariables:\n${varList}\n\nRule sentence: "${sentence}"`,
        config: {
          systemInstruction:
            'You convert a plain-language Arabic or English business rule into one linear constraint JSON. Return coefficients in the exact order of the listed variables, operator ("<=", ">=", or "="), rhs number, pure Arabic nameAr (no English), and pure English nameEn (no Arabic).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              nameAr: { type: Type.STRING },
              nameEn: { type: Type.STRING },
              coefficients: {
                type: Type.ARRAY,
                items: { type: Type.NUMBER },
              },
              operator: { type: Type.STRING, enum: ['<=', '>=', '='] },
              rhs: { type: Type.NUMBER },
            },
            required: ['nameAr', 'nameEn', 'coefficients', 'operator', 'rhs'],
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown>>(response.text, {});
      res.json({ available: true, constraint: parsed });
      return;
    }

    if (action === 'interpret') {
      const targetLang =
        lang === 'en'
          ? '100% pure English with zero Arabic text'
          : '100% pure, practical Arabic with zero English words or parenthetical English terms';
      const summaryContext = JSON.stringify({ model, result });

      const response = await generateWithModel(ai, {
        contents: `Analyze this solved Operations Research model and explain the executive decision, binding constraints, resource shadow value, and any infeasibility or integrality gap in ${targetLang}:\n\n${summaryContext}`,
        config: {
          systemInstruction:
            'You are Mizan Decision Co-Pilot. Explain exact numerical findings clearly without inventing any numbers outside the provided JSON. Strictly follow the requested output language with zero mixed-language terms.',
        },
      });

      res.json({ available: true, explanation: response.text ?? '' });
      return;
    }

    if (action === 'chat') {
      const { messages, currentModel } = req.body ?? {};
      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Messages array is required' });
        return;
      }

      const targetLangInstruction =
        lang === 'en'
          ? 'Respond in 100% pure, friendly business English with zero Arabic words. Put pure English labels in *En fields.'
          : 'أجب بلغة عربية عملية وواضحة ١٠٠٪ بدون أي كلمات إنجليزية أو رموز رياضية أكاديمية مثل x1 أو Z*. استخدم تسميات عربية خالصة في حقول *Ar وتسميات إنجليزية في حقول *En.';

      const historyText = messages
        .slice(-10)
        .map(
          (m: { role?: string; content?: string }) =>
            `${m.role === 'assistant' ? 'Advisor' : 'User'}: ${String(m.content ?? '')}`
        )
        .join('\n');

      const activeDomain = currentModel?.businessName
        ? `${currentModel.businessName} (${currentModel?.businessType ?? 'custom'})`
        : currentModel?.businessType ?? 'custom';

      const response = await generateWithModel(ai, {
        contents: `Current active business: "${activeDomain}"\nCurrent active decision model JSON:\n${JSON.stringify(
          currentModel ?? null
        )}\n\nConversation history:\n${historyText}\n\nRespond to the user's latest message. If the user describes a new problem OR tweaks numbers/constraints/delivery settings on the current model (e.g., changing budget, capacity, item profit/cost, delivery cost per unit, daily delivery capacity, enabling/disabling delivery, or adding a constraint), set shouldUpdateModel=true and return the complete updated model JSON (preserving existing items, businessName, businessType, delivery config, and constraints that were not changed). Notice that delivery costs and delivery capacity are stored in "model.delivery" (do NOT manually subtract delivery costPerUnit from variable.coefficient or duplicate delivery capacity constraints in model.constraints, because the solver applies model.delivery automatically). If the user is only greeting or asking about the current model without changing numbers, set shouldUpdateModel=false.`,
        config: {
          systemInstruction: `You are Mizan Conversational Decision Advisor supporting any business or operational system (${activeDomain}). ${targetLangInstruction} Never invent mathematical results — only extract or update the model structure cleanly so the exact solver calculates the final numbers. Keep "reply" concise, warm, and business-focused.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              shouldUpdateModel: { type: Type.BOOLEAN },
              model: {
                type: Type.OBJECT,
                properties: {
                  businessType: {
                    type: Type.STRING,
                    enum: ['grocery', 'factory', 'restaurant'],
                  },
                  businessName: { type: Type.STRING },
                  delivery: {
                    type: Type.OBJECT,
                    properties: {
                      enabled: { type: Type.BOOLEAN },
                      costPerUnit: { type: Type.NUMBER },
                      maxDailyCapacity: { type: Type.NUMBER },
                      maxDeliveryBudget: { type: Type.NUMBER, nullable: true },
                    },
                    required: ['enabled', 'costPerUnit', 'maxDailyCapacity'],
                  },
                  nameAr: { type: Type.STRING },
                  nameEn: { type: Type.STRING },
                  descriptionAr: { type: Type.STRING },
                  descriptionEn: { type: Type.STRING },
                  objectiveType: {
                    type: Type.STRING,
                    enum: ['maximize', 'minimize'],
                  },
                  objectiveNameAr: { type: Type.STRING },
                  objectiveNameEn: { type: Type.STRING },
                  objectiveUnitAr: { type: Type.STRING },
                  objectiveUnitEn: { type: Type.STRING },
                  variables: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        symbol: { type: Type.STRING },
                        nameAr: { type: Type.STRING },
                        nameEn: { type: Type.STRING },
                        coefficient: { type: Type.NUMBER },
                        type: {
                          type: Type.STRING,
                          enum: ['continuous', 'integer', 'binary'],
                        },
                        unitAr: { type: Type.STRING },
                        unitEn: { type: Type.STRING },
                      },
                      required: [
                        'symbol',
                        'nameAr',
                        'nameEn',
                        'coefficient',
                        'type',
                      ],
                    },
                  },
                  constraints: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        nameAr: { type: Type.STRING },
                        nameEn: { type: Type.STRING },
                        coefficients: {
                          type: Type.ARRAY,
                          items: { type: Type.NUMBER },
                        },
                        operator: {
                          type: Type.STRING,
                          enum: ['<=', '>=', '='],
                        },
                        rhs: { type: Type.NUMBER },
                      },
                      required: [
                        'nameAr',
                        'nameEn',
                        'coefficients',
                        'operator',
                        'rhs',
                      ],
                    },
                  },
                },
                required: [
                  'nameAr',
                  'nameEn',
                  'objectiveType',
                  'objectiveNameAr',
                  'objectiveNameEn',
                  'variables',
                  'constraints',
                ],
              },
            },
            required: ['reply', 'shouldUpdateModel'],
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown>>(response.text, {});
      res.json({ available: true, ...parsed });
      return;
    }

    res.status(400).json({ error: 'Unknown action' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gemini request failed';
    res.status(200).json({
      available: false,
      reason: 'API_UNAVAILABLE',
      apiError: message,
    });
  }
});

// Autonomous Deep Research Agent (Interactions API)
app.post('/api/research', async (req, res) => {
  const apiKey = getApiKey();
  if (!apiKey) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured' });
    return;
  }

  const { prompt } = req.body ?? {};
  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400).json({ error: 'Research prompt is required' });
    return;
  }

  try {
    const ai = createGeminiClient(apiKey);
    const interaction = await ai.interactions.create({
      input: prompt.trim(),
      agent: 'deep-research-preview-04-2026',
      background: true,
      agent_config: {
        type: 'deep-research',
        thinking_summaries: 'auto',
      },
    });

    res.json({
      interactionId: interaction.id,
      status: interaction.status,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Deep Research request failed';
    res.status(502).json({ error: message });
  }
});

app.get('/api/research/:id', async (req, res) => {
  const apiKey = getApiKey();
  if (!apiKey) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured' });
    return;
  }

  const interactionId = req.params.id;
  if (!interactionId) {
    res.status(400).json({ error: 'Interaction ID is required' });
    return;
  }

  try {
    const ai = createGeminiClient(apiKey);
    const interaction = await ai.interactions.get(interactionId);
    const parsed = extractResearchInteraction(
      interaction as unknown as RawInteractionShape
    );
    res.json(parsed);
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Failed to fetch research status';
    res.status(502).json({ error: message });
  }
});

// Smart Semantic & Multimodal Search & Match (gemini-embedding-2)
app.post('/api/search-match', async (req, res) => {
  const apiKey = getApiKey();
  if (!apiKey) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured' });
    return;
  }

  const { queryText, media, candidates } = req.body ?? {};
  const trimmedQuery = typeof queryText === 'string' ? queryText.trim() : '';
  const hasMedia =
    media &&
    typeof media === 'object' &&
    typeof media.data === 'string' &&
    media.data.length > 0 &&
    typeof media.mimeType === 'string' &&
    media.mimeType.length > 0;

  if (!trimmedQuery && !hasMedia) {
    res.status(400).json({ error: 'Query text or media attachment is required' });
    return;
  }

  if (!Array.isArray(candidates) || candidates.length === 0) {
    res.json({ matches: [] });
    return;
  }

  try {
    const ai = createGeminiClient(apiKey);
    const queryContents: Array<
      string | { inlineData: { data: string; mimeType: string } }
    > = [];
    if (trimmedQuery) {
      queryContents.push(trimmedQuery);
    }
    if (hasMedia) {
      queryContents.push({
        inlineData: {
          data: String(media.data),
          mimeType: String(media.mimeType),
        },
      });
    }

    const validCandidates = candidates
      .filter(
        (c): c is { id: string; text: string } =>
          Boolean(c) &&
          typeof c.id === 'string' &&
          typeof c.text === 'string' &&
          c.text.trim().length > 0
      )
      .slice(0, 40);

    if (validCandidates.length === 0) {
      res.json({ matches: [] });
      return;
    }

    const [queryRes, candRes] = await Promise.all([
      ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: queryContents.length === 1 ? queryContents[0] : queryContents,
      }),
      ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: validCandidates.map((c) => c.text),
      }),
    ]);

    const queryVec = queryRes.embeddings?.[0]?.values ?? [];
    const embeddedCandidates = validCandidates.map((c, idx) => ({
      id: c.id,
      vector: candRes.embeddings?.[idx]?.values ?? [],
    }));

    const matches = rankCandidatesByEmbedding(
      queryVec,
      embeddedCandidates,
      validCandidates.length
    );

    res.json({ matches });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Semantic search failed';
    res.status(502).json({ error: message });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // Serve a zero-WebSocket Vite client shim so HMR-disabled dev mode never opens a dead ws:// connection
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export class ErrorOverlay extends HTMLElement {}
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mizan OR server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
