export interface ResearchProgressStep {
  id: string;
  kind: 'thought' | 'search' | 'url';
  text: string;
}

export interface ResearchCitation {
  url: string;
  title: string;
}

export interface ParsedResearchInteraction {
  id: string;
  status: string;
  reportText: string;
  progressSteps: ResearchProgressStep[];
  citations: ResearchCitation[];
  errorMessage?: string;
}

interface RawStepContentPart {
  type?: string;
  text?: string;
  uri?: string;
  url?: string;
  title?: string;
}

interface RawInteractionStep {
  id?: string;
  type?: string;
  content?: RawStepContentPart[];
  summary?: Array<{ type?: string; text?: string }>;
  arguments?: Record<string, unknown>;
  queries?: string[];
  query?: string;
  urls?: string[];
  url?: string;
  result?: unknown;
}

export interface RawInteractionShape {
  id?: string;
  status?: string;
  steps?: RawInteractionStep[];
  output_text?: string | null;
  error?: unknown;
}

function addCitation(
  map: Map<string, ResearchCitation>,
  urlRaw: unknown,
  titleRaw?: unknown
) {
  if (typeof urlRaw !== 'string') return;
  const trimmed = urlRaw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return;
  if (!map.has(trimmed)) {
    const title =
      typeof titleRaw === 'string' && titleRaw.trim()
        ? titleRaw.trim()
        : trimmed.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0];
    map.set(trimmed, { url: trimmed, title });
  }
}

export function extractResearchInteraction(
  interaction: RawInteractionShape
): ParsedResearchInteraction {
  const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
  let reportText = '';
  const progressSteps: ResearchProgressStep[] = [];
  const citationMap = new Map<string, ResearchCitation>();

  steps.forEach((step, idx) => {
    const stepId = step.id || `step-${idx}`;

    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const part of step.content) {
        if (part.type === 'text' && typeof part.text === 'string') {
          reportText += (reportText ? '\n\n' : '') + part.text;
        }
      }
    } else if (step.type === 'thought') {
      const thoughtText = Array.isArray(step.summary)
        ? step.summary
            .map((c) => (typeof c.text === 'string' ? c.text : ''))
            .join('')
            .trim()
        : '';
      if (thoughtText) {
        progressSteps.push({
          id: stepId,
          kind: 'thought',
          text: thoughtText,
        });
      }
    } else if (step.type === 'google_search_call') {
      const args = step.arguments ?? {};
      const queries = Array.isArray(step.queries)
        ? step.queries
        : Array.isArray(args.queries)
        ? (args.queries as unknown[])
        : typeof step.query === 'string'
        ? [step.query]
        : typeof args.query === 'string'
        ? [args.query]
        : [];
      for (const q of queries) {
        if (typeof q === 'string' && q.trim()) {
          progressSteps.push({
            id: `${stepId}-${progressSteps.length}`,
            kind: 'search',
            text: q.trim(),
          });
        }
      }
    } else if (step.type === 'url_context_call') {
      const args = step.arguments ?? {};
      const urls = Array.isArray(step.urls)
        ? step.urls
        : Array.isArray(args.urls)
        ? (args.urls as unknown[])
        : typeof step.url === 'string'
        ? [step.url]
        : typeof args.url === 'string'
        ? [args.url]
        : [];
      for (const u of urls) {
        if (typeof u === 'string' && u.trim()) {
          progressSteps.push({
            id: `${stepId}-${progressSteps.length}`,
            kind: 'url',
            text: u.trim(),
          });
        }
      }
    } else if (
      step.type === 'google_search_result' ||
      step.type === 'url_context_result'
    ) {
      if (Array.isArray(step.content)) {
        for (const item of step.content) {
          addCitation(citationMap, item.uri || item.url, item.title);
        }
      }
      if (Array.isArray(step.result)) {
        for (const item of step.result) {
          if (item && typeof item === 'object') {
            const rec = item as Record<string, unknown>;
            addCitation(citationMap, rec.uri || rec.url, rec.title);
          }
        }
      } else if (step.result && typeof step.result === 'object') {
        const rec = step.result as Record<string, unknown>;
        if (Array.isArray(rec.results)) {
          for (const r of rec.results) {
            if (r && typeof r === 'object') {
              const rr = r as Record<string, unknown>;
              addCitation(citationMap, rr.uri || rr.url, rr.title);
            }
          }
        }
        addCitation(citationMap, rec.uri || rec.url, rec.title);
      }
    }
  });

  if (!reportText && typeof interaction.output_text === 'string') {
    reportText = interaction.output_text;
  }

  // Also extract inline markdown links [title](https://...) from final report text as citations
  const mdLinkRe = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = mdLinkRe.exec(reportText)) !== null) {
    addCitation(citationMap, m[2], m[1]);
  }

  const errorMessage =
    typeof interaction.error === 'string'
      ? interaction.error
      : interaction.error && typeof interaction.error === 'object'
      ? JSON.stringify(interaction.error)
      : undefined;

  return {
    id: String(interaction.id || ''),
    status: String(interaction.status || 'in_progress'),
    reportText: reportText.trim(),
    progressSteps,
    citations: Array.from(citationMap.values()),
    errorMessage,
  };
}
