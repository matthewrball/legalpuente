/**
 * Contract between the staff portal and the organization brain (services/brain): retrieval over the public
 * documentary library, and embeddings for searching the open cases by meaning. The brain runs on the staff
 * member's own computer, so queries and case text sent to it never leave it. It indexes only public documents;
 * texts sent to /embed are turned into vectors and forgotten, never stored or logged.
 */
import { z } from 'zod';

export const LIBRARY_LANGUAGES = ['ES', 'EN'] as const;

export const BrainFiltersSchema = z
  .object({
    /** Catalogue sections, e.g. "CIDH · Medidas cautelares". */
    sections: z.array(z.string()).optional(),
    organizations: z.array(z.string()).optional(),
    languages: z.array(z.enum(LIBRARY_LANGUAGES)).optional(),
    yearFrom: z.number().int().optional(),
    yearTo: z.number().int().optional(),
  })
  .strict();
export type BrainFilters = z.infer<typeof BrainFiltersSchema>;

export const BrainSearchRequestSchema = z
  .object({
    query: z.string().trim().min(2).max(2_000),
    /** Passages to return. */
    k: z.number().int().min(1).max(30).default(8),
    filters: BrainFiltersSchema.optional(),
  })
  .strict();
export type BrainSearchRequest = z.input<typeof BrainSearchRequestSchema>;

/** Texts at most per /embed call, and characters per text (e5 reads about 512 tokens anyway). */
export const BRAIN_EMBED_TEXTS = 64;
export const BRAIN_EMBED_CHARS = 2_000;

export const BrainEmbedRequestSchema = z
  .object({
    /** e5 embeds questions and the passages that answer them differently. */
    kind: z.enum(['query', 'passage']),
    texts: z.array(z.string().trim().min(1).max(BRAIN_EMBED_CHARS)).min(1).max(BRAIN_EMBED_TEXTS),
  })
  .strict();
export type BrainEmbedRequest = z.input<typeof BrainEmbedRequestSchema>;

/** L2-normalized vectors, row-major `texts.length × dims`, as little-endian float32 in base64. */
export const BrainEmbedResponseSchema = z.object({
  dims: z.number().int().positive(),
  vectors: z.string(),
});
export type BrainEmbedResponse = z.infer<typeof BrainEmbedResponseSchema>;

/** One passage of one library document. */
export const BrainPassageSchema = z.object({
  chunkId: z.string(),
  docId: z.string(),
  title: z.string(),
  organization: z.string(),
  section: z.string(),
  documentType: z.string(),
  /** Official symbol when the document has one (A/HRC/52/63, MC 1172-18…). */
  docSymbol: z.string(),
  language: z.enum(LIBRARY_LANGUAGES),
  /** Publication or reference year as recorded in the catalogue. */
  year: z.number().int().nullable(),
  publicationDate: z.string(),
  /** 1-based PDF page the passage starts on; null for Word documents. */
  page: z.number().int().positive().nullable(),
  text: z.string(),
  /** Fused relevance score; only meaningful for ordering within one response. */
  score: z.number(),
  /** Public page or file of the original document. */
  sourceUrl: z.string(),
});
export type BrainPassage = z.infer<typeof BrainPassageSchema>;

export const BrainSearchResponseSchema = z.object({ passages: z.array(BrainPassageSchema) });

export const BrainHealthSchema = z.object({
  documents: z.number().int(),
  chunks: z.number().int(),
  /** Embedding model used for the index and for queries. */
  model: z.string(),
  builtAt: z.string(),
  /** Catalogue facets for the portal's filters. */
  sections: z.array(z.string()),
  organizations: z.array(z.string()),
  years: z.array(z.number().int()),
});
export type BrainHealth = z.infer<typeof BrainHealthSchema>;
