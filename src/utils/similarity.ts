export function cosineSimilarity(a: number[], b: number[]): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i += 1) {
    const va = Number(a[i]) || 0;
    const vb = Number(b[i]) || 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }

  if (normA <= 0 || normB <= 0) {
    return 0;
  }

  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface EmbeddingCandidate<T = unknown> {
  id: string;
  vector: number[];
  payload?: T;
}

export interface RankedMatch<T = unknown> {
  id: string;
  score: number;
  similarityPct: number;
  payload?: T;
}

export function rankCandidatesByEmbedding<T = unknown>(
  queryVector: number[],
  candidates: EmbeddingCandidate<T>[],
  topK = 10
): RankedMatch<T>[] {
  return candidates
    .map((candidate) => {
      const score = cosineSimilarity(queryVector, candidate.vector);
      const similarityPct = Math.max(0, Math.min(100, Math.round(score * 100)));
      return {
        id: candidate.id,
        score,
        similarityPct,
        payload: candidate.payload,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
