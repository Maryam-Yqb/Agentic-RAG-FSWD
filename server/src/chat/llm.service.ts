import { Injectable } from '@nestjs/common';
import Groq from 'groq-sdk';

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

/** The only place that talks to Groq. */
@Injectable()
export class LlmService {
  private groq?: Groq;

  private get client() {
    if (!process.env.GROQ_API_KEY) throw new Error('GROQ_API_KEY is not set');
    return (this.groq ??= new Groq({ apiKey: process.env.GROQ_API_KEY }));
  }

  private get model() {
    return process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
  }

  /** For the pipeline's decisions, where the whole reply is needed at once. */
  async complete(prompt: string, { temperature = 0, json = false } = {}): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [{ role: 'user', content: prompt }],
      temperature,
      ...(json && { response_format: { type: 'json_object' as const } }),
    });
    return response.choices[0]?.message.content?.trim() ?? '';
  }

  /** For the final answer, sent to the browser token by token. */
  async *stream(messages: ChatMessage[], signal: AbortSignal): AsyncGenerator<string> {
    const stream = await this.client.chat.completions.create(
      { model: this.model, messages, temperature: 0.4, stream: true },
      { signal },
    );
    for await (const chunk of stream) {
      const token = chunk.choices[0]?.delta?.content;
      if (token) yield token;
    }
  }
}
