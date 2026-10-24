import 'server-only';
import type { AiTask } from '@/lib/ai/prompts';
import { deterministicOutput } from '@/lib/ai/deterministic';

/**
 * Provider abstraction ([AI-1]).
 *
 * Four providers share one interface: the offline {@link MockAIProvider} that
 * makes the copilot work with zero credentials, and the three remote providers
 * (OpenAI, Anthropic, Groq). The remote ones take an injected `fetch`, so the
 * request they build is exercised by tests without any network call - they are
 * real code, not a stub that always returns canned text.
 */

/** What a provider is asked to produce. */
export interface AiPrompt {
  readonly task: AiTask;
  /** Validated contract input, so the offline provider can derive its answer. */
  readonly input: unknown;
  readonly system: string;
  readonly user: string;
  readonly model: string;
  readonly maxTokens: number;
}

/** What a provider returns. */
export interface AiCompletion {
  readonly text: string;
  readonly provider: string;
  readonly model: string;
  readonly promptTokens: number;
  readonly completionTokens: number;
}

/** The single provider contract ([AI-1]). */
export interface AiProvider {
  /** Stable provider id written to `ai_runs.provider`. */
  readonly id: string;
  readonly model: string;
  /** True when the provider reaches the network; used by the cost guard ([AI-6]). */
  readonly live: boolean;
  complete(prompt: AiPrompt, signal?: AbortSignal): Promise<AiCompletion>;
}

/** Injected fetch, so tests can assert the exact request without sockets. */
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Raised when a remote provider answers with a non-2xx status. */
export class AiProviderError extends Error {
  readonly provider: string;
  readonly status: number;

  constructor(provider: string, status: number, message: string) {
    super('Provider ' + provider + ' failed with status ' + String(status) + ': ' + message);
    this.name = 'AiProviderError';
    this.provider = provider;
    this.status = status;
  }
}

/** Default per-call timeout for a remote provider, in milliseconds. */
export const PROVIDER_TIMEOUT_MS = 30_000;

/** Rough token estimate used when a provider does not report usage. */
function approximateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

/**
 * Offline provider ([AI-1], [AI-4]).
 *
 * Produces the deterministic structured output for the contract input, serialised
 * as the JSON the model would have returned - so the whole validation, repair and
 * caching pipeline runs identically with or without a key.
 */
export class MockAIProvider implements AiProvider {
  readonly id = 'mock';
  readonly model: string;
  readonly live = false;

  constructor(model = 'mock-deterministic') {
    this.model = model;
  }

  async complete(prompt: AiPrompt): Promise<AiCompletion> {
    const text = JSON.stringify(deterministicOutput(prompt.task, prompt.input));
    return {
      text,
      provider: this.id,
      model: this.model,
      promptTokens: approximateTokens(prompt.system + prompt.user),
      completionTokens: approximateTokens(text),
    };
  }
}

/** Alias kept for the name the brief uses ([AI-1]). */
export { MockAIProvider as LocalAIProvider };

/** Parses an OpenAI-compatible chat completion body. */
function readChatCompletion(provider: string, body: unknown): { text: string; promptTokens: number; completionTokens: number } {
  const record = body as {
    choices?: { message?: { content?: unknown } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const content = record.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || content.length === 0) {
    throw new AiProviderError(provider, 502, 'response did not contain message content');
  }
  return {
    text: content,
    promptTokens: record.usage?.prompt_tokens ?? approximateTokens(content),
    completionTokens: record.usage?.completion_tokens ?? approximateTokens(content),
  };
}

/** Shared options for the OpenAI-compatible providers. */
export interface RemoteProviderOptions {
  readonly apiKey: string;
  readonly model: string;
  readonly fetch?: FetchLike;
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
}

/** OpenAI chat-completions provider ([AI-1]). */
export class OpenAIProvider implements AiProvider {
  readonly id: string;
  readonly model: string;
  readonly live = true;
  private readonly apiKey: string;
  private readonly fetchImpl: FetchLike;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(options: RemoteProviderOptions & { id?: string }) {
    this.id = options.id ?? 'openai';
    this.model = options.model;
    this.apiKey = options.apiKey;
    this.fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
    this.baseUrl = options.baseUrl ?? 'https://api.openai.com/v1';
    this.timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;
  }

  async complete(prompt: AiPrompt, signal?: AbortSignal): Promise<AiCompletion> {
    const response = await this.fetchImpl(this.baseUrl + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + this.apiKey },
      body: JSON.stringify({
        model: prompt.model,
        temperature: 0.2,
        max_tokens: prompt.maxTokens,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user },
        ],
      }),
      signal: signal ?? AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw new AiProviderError(this.id, response.status, await safeText(response));
    const parsed = readChatCompletion(this.id, await response.json());
    return { ...parsed, provider: this.id, model: prompt.model };
  }
}

/** Groq provider: OpenAI-compatible endpoint ([AI-1]). */
export class GroqProvider extends OpenAIProvider {
  constructor(options: RemoteProviderOptions) {
    super({ ...options, id: 'groq', baseUrl: options.baseUrl ?? 'https://api.groq.com/openai/v1' });
  }
}

/** Anthropic messages provider ([AI-1]). */
export class AnthropicProvider implements AiProvider {
  readonly id = 'anthropic';
  readonly model: string;
  readonly live = true;
  private readonly apiKey: string;
  private readonly fetchImpl: FetchLike;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(options: RemoteProviderOptions) {
    this.model = options.model;
    this.apiKey = options.apiKey;
    this.fetchImpl = options.fetch ?? ((input, init) => fetch(input, init));
    this.baseUrl = options.baseUrl ?? 'https://api.anthropic.com/v1';
    this.timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;
  }

  async complete(prompt: AiPrompt, signal?: AbortSignal): Promise<AiCompletion> {
    const response = await this.fetchImpl(this.baseUrl + '/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: prompt.model,
        max_tokens: prompt.maxTokens,
        temperature: 0.2,
        system: prompt.system,
        messages: [{ role: 'user', content: prompt.user }],
      }),
      signal: signal ?? AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw new AiProviderError(this.id, response.status, await safeText(response));
    const body = (await response.json()) as {
      content?: { type?: string; text?: unknown }[];
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const block = body.content?.find((entry) => entry.type === 'text');
    if (!block || typeof block.text !== 'string') {
      throw new AiProviderError(this.id, 502, 'response did not contain a text block');
    }
    return {
      text: block.text,
      provider: this.id,
      model: prompt.model,
      promptTokens: body.usage?.input_tokens ?? approximateTokens(prompt.user),
      completionTokens: body.usage?.output_tokens ?? approximateTokens(block.text),
    };
  }
}

/** Best-effort response text for an error message; never echoes a key. */
async function safeText(response: Response): Promise<string> {
  try {
    const text = await response.text();
    return text.slice(0, 200);
  } catch {
    return 'unreadable body';
  }
}

/** Configuration surface `createProvider` needs ([AI-1], [CFG-3]). */
export interface ProviderConfig {
  readonly provider: 'mock' | 'openai' | 'anthropic' | 'groq';
  readonly model: string;
  readonly apiKey?: string;
  readonly fetch?: FetchLike;
  readonly baseUrl?: string;
}

/**
 * Builds the provider for a resolved configuration ([AI-1]).
 *
 * A live provider is only returned when its key is present; otherwise the
 * offline provider is used, which is what keeps the copilot working in
 * zero-environment deployments.
 */
export function createProvider(config: ProviderConfig): AiProvider {
  const key = config.apiKey;
  if (config.provider === 'mock' || !key) return new MockAIProvider(config.model || 'mock-deterministic');
  const remote: RemoteProviderOptions = {
    apiKey: key,
    model: config.model,
    ...(config.fetch ? { fetch: config.fetch } : {}),
    ...(config.baseUrl ? { baseUrl: config.baseUrl } : {}),
  };
  if (config.provider === 'anthropic') return new AnthropicProvider(remote);
  if (config.provider === 'groq') return new GroqProvider(remote);
  return new OpenAIProvider(remote);
}