import { Injectable } from '@nestjs/common';
import { FeatureExtractionPipeline, pipeline } from '@huggingface/transformers';

/** Same model the Python version used; 384 dimensions, runs locally on the CPU. */
const MODEL = 'Xenova/all-MiniLM-L6-v2';
const BATCH_SIZE = 32;

@Injectable()
export class EmbeddingService {
  private model?: Promise<FeatureExtractionPipeline>;

  async embed(texts: string[]): Promise<number[][]> {
    // loaded on first use; the first run downloads the model
    this.model ??= pipeline('feature-extraction', MODEL, { dtype: 'fp32' }).catch((e) => {
      this.model = undefined;
      throw e;
    });
    const model = await this.model;
    const vectors: number[][] = [];
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const output = await model(texts.slice(i, i + BATCH_SIZE), { pooling: 'mean', normalize: true });
      vectors.push(...(output.tolist() as number[][]));
    }
    return vectors;
  }
}
