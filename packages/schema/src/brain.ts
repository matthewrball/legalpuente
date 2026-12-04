/**
 * Contract between the staff portal and the organization brain: retrieval over the public documentary library
 * (services/brain). The brain runs on the staff member's own computer, so queries built from case files never
 * leave it; it only searches public documents and returns passages with page references.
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
