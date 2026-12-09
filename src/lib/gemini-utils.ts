/**
 * @module lib/gemini-utils
 * Grounding source extraction and embedding vector similarity math for
 * {@link module:lib/gemini}.
 */
import type { GenerateContentResponse, GroundingChunk } from '@google/genai';
import { API } from '../config';
import { isSafeHttpsUrl, sanitiseModelText } from './sanitise';

/** One verified web source extracted from Google Search `groundingMetadata`. */
export interface GroundedSource {
  readonly title: string;
  readonly uri: string;
}

/** Result of a Google Search grounded call. */
export interface GroundedSearchResult {
  readonly text: string;
  readonly sources: readonly GroundedSource[];
}

/**
 * Extracts deduplicated, verified HTTPS web sources from `groundingMetadata`.
 *
 * @param response - Gemini generateContent response candidate container.
 * @returns Deduplicated list of safe HTTPS sources with sanitised titles.
 */
export function extractGroundingSources(
  response: Pick<GenerateContentResponse, 'candidates'>,
): GroundedSource[] {
  const chunks: readonly GroundingChunk[] =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seen = new Set<string>();
  const sources: GroundedSource[] = [];
  for (const chunk of chunks) {
    const uri = chunk.web?.uri?.trim();
    if (!uri || !isSafeHttpsUrl(uri) || seen.has(uri)) continue;
    seen.add(uri);
    const hostname = new URL(uri).hostname;
    const cleanTitle = sanitiseModelText(chunk.web?.title?.trim() ?? '', API.maxLabelChars);
    sources.push({ title: cleanTitle.length > 0 ? cleanTitle : hostname, uri });
  }
  return sources;
}

/**
 * Computes cosine similarity in [-1, 1] between two numeric embedding vectors.
 *
 * @param a - First embedding vector.
 * @param b - Second embedding vector.
 * @returns Cosine similarity clamped to `[-1, 1]`.
 */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : Math.min(1, Math.max(-1, dot / denom));
}

/**
 * Maps cosine similarity from [-1, 1] into [0, 1] for rule+embedding blending.
 *
 * @param similarity - Raw cosine similarity in `[-1, 1]`.
 * @returns Normalised score in `[0, 1]`.
 */
export function normaliseCosine(similarity: number): number {
  return Math.min(1, Math.max(0, (similarity + 1) / 2));
}
