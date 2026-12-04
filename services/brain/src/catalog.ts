/**
 * The private library catalogue (`.data/catalog.json`) and the local data layout. Nothing under `.data/` is
 * committed: catalogue, library files, extracted text and index all stay on the staff member's computer.
 */
import { join, resolve } from 'node:path';

export const DATA_DIR = resolve(import.meta.dir, '..', '.data');
export const CATALOG_PATH = join(DATA_DIR, 'catalog.json');
export const LIBRARY_DIR = join(DATA_DIR, 'library');
export const INDEX_PATH = join(DATA_DIR, 'brain.sqlite');
export const MODELS_DIR = join(DATA_DIR, 'models');
export const FETCH_REPORT_PATH = join(DATA_DIR, 'fetch-report.json');

/** The catalogue fields the brain uses. Other fields (including any storage links) are ignored on purpose. */
export interface CatalogRecord {
  id: string;
  title: string;
  organization: string;
  reference_year: number | null;
  publication_date: string;
  doc_symbol: string;
  language: 'ES' | 'EN';
  document_type: string;
  section: string;
  download_status: string;
  file_kind: string;
  format: 'PDF' | 'DOCX';
  relative_file: string;
  source_url: string;
  download_url: string;
  downloaded_from: string;
  pages: number | null;
  size_bytes: number;
  sha256: string;
  /** Free text or a list of topics, depending on the record. */
  topics: string | string[];
  parent_id?: string;
}

export const DOWNLOADED = 'descargado';

export async function readCatalog(path = CATALOG_PATH): Promise<CatalogRecord[]> {
  const file = Bun.file(path);
  if (!(await file.exists())) throw new Error(`Catalogue not found at ${path}`);
  const raw = (await file.json()) as { records?: CatalogRecord[] } | CatalogRecord[];
  const records = Array.isArray(raw) ? raw : raw.records;
  if (!Array.isArray(records)) throw new Error(`Catalogue at ${path} has no records array`);
  return records;
}

/** Records that have a library file (the rest are catalogued as links only). */
export function libraryRecords(records: CatalogRecord[]): CatalogRecord[] {
  return records.filter((r) => r.download_status === DOWNLOADED && r.relative_file);
}

export function libraryPath(record: Pick<CatalogRecord, 'relative_file'>): string {
  return join(LIBRARY_DIR, record.relative_file);
}

export async function sha256File(path: string): Promise<string> {
  const hasher = new Bun.CryptoHasher('sha256');
  const stream = Bun.file(path).stream();
  for await (const chunk of stream) hasher.update(chunk);
  return hasher.digest('hex');
}
