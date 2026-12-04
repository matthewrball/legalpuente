/**
 * Local multilingual embeddings (multilingual-e5-small, 8-bit) through onnxruntime-node. The model is downloaded
 * once into `.data/models`; texts are embedded on this computer only.
 */
import { pipeline } from '@huggingface/transformers';
import { MODELS_DIR } from './catalog';

export const MODEL_ID = 'Xenova/multilingual-e5-small';

export interface Embedder {
  dims: number;
  /** Library passages, row-major `texts.length × dims`, L2-normalized. */
  passages(texts: string[]): Promise<Float32Array>;
  /** One search query, L2-normalized. */
  query(text: string): Promise<Float32Array>;
}

export async function loadEmbedder(): Promise<Embedder> {
  const extractor = await pipeline('feature-extraction', MODEL_ID, { dtype: 'q8', cache_dir: MODELS_DIR, device: 'cpu' });
  const run = async (texts: string[]) => {
    const output = await extractor(texts, { pooling: 'mean', normalize: true });
    return { data: output.data as Float32Array, dims: output.dims.at(-1)! };
  };
  const probe = await run(['query: probe']);
  return {
    dims: probe.dims,
    // e5 was trained with these prefixes; leaving them out degrades retrieval.
    passages: async (texts) => (await run(texts.map((t) => `passage: ${t}`))).data,
    query: async (text) => (await run([`query: ${text}`])).data,
  };
}
