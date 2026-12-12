import { AgentServiceConfig } from '../config.js';
import { logger } from '../utils/logger.js';
import { AgentErrorCode, AgentError } from '../agent/errors.js';
import { Sanitizer } from '../security/sanitizer.js';
import { streamExplicitMockDevCompletion } from './mockAssistantResponder.js';

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  thoughtSignature?: string;
  /**
   * Tracks where `id` came from. Gemini 3.x and OpenAI supply a provider-generated
   * call identifier that must be echoed back verbatim. Locally generated fallback
   * identifiers (legacy Gemini 1.x/2.x streams without an id) are marked 'synthetic'.
   */
  idSource?: 'provider' | 'synthetic';
}

export interface ToolResult {
  toolCallId: string;
  name: string;
  result: unknown;
  isError: boolean;
}

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  name?: string;
  toolCallId?: string;
  toolCalls?: ToolCall[];
}

export interface LlmStreamChunk {
  type: 'token' | 'thought' | 'tool_call' | 'done';
  content?: string;
  toolCall?: ToolCall;
}

export interface LlmCompletionRequest {
  messages: LlmMessage[];
  tools?: any[];
  temperature?: number;
  maxTokens?: number;
}

export interface ILlmProvider {
  name: string;
  streamCompletion(request: LlmCompletionRequest): AsyncIterable<LlmStreamChunk>;
}

export interface MockStep {
  toolCalls?: ToolCall[];
  text?: string;
}

/**
 * Mock LLM Provider for unit testing, offline development, and deterministic evaluation.
 */
export class MockLLMProvider implements ILlmProvider {
  public name = 'mock-llm';
  private mockSteps: MockStep[] = [];

  constructor(
    private mockResponses: string[] = [],
    private mockToolCalls: ToolCall[] = []
  ) {}

  setResponses(responses: string[]): void {
    this.mockResponses = [...responses];
  }

  setToolCalls(calls: ToolCall[]): void {
    this.mockToolCalls = [...calls];
  }

  setMockSteps(steps: MockStep[]): void {
    this.mockSteps = [...steps];
  }

  async *streamCompletion(request: LlmCompletionRequest): AsyncIterable<LlmStreamChunk> {
    // 1. If multi-step mock sequence is configured, consume the next step
    if (this.mockSteps.length > 0) {
      const step = this.mockSteps.shift()!;
      if (step.toolCalls && step.toolCalls.length > 0) {
        for (const toolCall of step.toolCalls) {
          yield {
            type: 'tool_call',
            toolCall,
          };
        }
        return;
      }
      if (step.text) {
        const words = step.text.split(' ');
        for (const word of words) {
          yield {
            type: 'token',
            content: word + ' ',
          };
        }
        yield { type: 'done' };
        return;
      }
    }

    // 2. If single-turn mock tool calls are configured, yield them
    if (this.mockToolCalls.length > 0) {
      while (this.mockToolCalls.length > 0) {
        const toolCall = this.mockToolCalls.shift()!;
        yield {
          type: 'tool_call',
          toolCall,
        };
      }
      return;
    }

    // 3. Explicit mock/development fallback (uses scripted mockResponses if provided,
    // otherwise invokes explicit dev responder clearly labeled as Mock Mode)
    const scripted = this.mockResponses.shift();
    if (scripted !== undefined) {
      const words = scripted.split(' ');
      for (const word of words) {
        yield {
          type: 'token',
          content: word + ' ',
        };
      }
      yield { type: 'done' };
      return;
    }

    yield* streamExplicitMockDevCompletion(request);
  }
}

/**
 * Fail-closed provider used in non-production runtime when no LLM provider or API
 * key is configured, ensuring chat requests return a clear configuration error
 * instead of silently impersonating live AI with fake responses.
 */
export class UnconfiguredLlmProvider implements ILlmProvider {
  public name = 'unconfigured';

  constructor(private readonly errorMessage: string) {}

  async *streamCompletion(): AsyncIterable<LlmStreamChunk> {
    throw new AgentError(AgentErrorCode.LLM_PROVIDER_ERROR, this.errorMessage, false);
  }
}

const GEMINI_UNSUPPORTED_SCHEMA_KEYS = new Set([
  '$schema',
  'additionalProperties',
  '$id',
  '$defs',
  'definitions',
  'strict',
  'default',
  '$ref',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'patternProperties',
  'prefixItems',
  '$comment',
  'examples',
  'contentEncoding',
  'contentMediaType',
]);

const GEMINI_SUPPORTED_STRING_FORMATS = new Set(['enum', 'date-time']);

/**
 * Recursively transforms MCP/Zod JSON Schema objects into the OpenAPI 3.0 subset
 * accepted by Google Gemini `function_declarations[].parameters`.
 */
export function sanitizeSchemaForGemini(schema: any): Record<string, any> {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) {
    return { type: 'object', properties: {} };
  }

  // Handle Zod optional/nullable union schemas if anyOf/oneOf appears
  const unionCandidates = Array.isArray(schema.anyOf)
    ? schema.anyOf
    : Array.isArray(schema.oneOf)
      ? schema.oneOf
      : null;
  if (unionCandidates && !schema.type) {
    const nonNull = unionCandidates.find((s: any) => s && s.type !== 'null');
    const hasNull = unionCandidates.some((s: any) => s && s.type === 'null');
    const converted = sanitizeSchemaForGemini(nonNull || unionCandidates[0]);
    if (hasNull) {
      converted.nullable = true;
    }
    if (typeof schema.description === 'string' && !converted.description) {
      converted.description = schema.description;
    }
    return converted;
  }

  const out: Record<string, any> = {};

  for (const [key, value] of Object.entries(schema)) {
    if (GEMINI_UNSUPPORTED_SCHEMA_KEYS.has(key) || key === 'anyOf' || key === 'oneOf') {
      continue;
    }

    if (key === 'const') {
      if (!out.enum && value !== undefined) {
        out.enum = [value];
      }
      if (!out.type) {
        if (typeof value === 'number') out.type = Number.isInteger(value) ? 'integer' : 'number';
        else if (typeof value === 'boolean') out.type = 'boolean';
        else out.type = 'string';
      }
      continue;
    }

    if (key === 'format') {
      if (typeof value === 'string' && GEMINI_SUPPORTED_STRING_FORMATS.has(value)) {
        out.format = value;
      }
      continue;
    }

    if (key === 'type') {
      if (Array.isArray(value)) {
        const nonNullType = value.find((t) => t !== 'null');
        if (nonNullType) out.type = nonNullType;
        if (value.includes('null')) out.nullable = true;
      } else {
        out.type = value;
      }
      continue;
    }

    if (key === 'properties' && value && typeof value === 'object' && !Array.isArray(value)) {
      const sanitizedProps: Record<string, any> = {};
      for (const [propName, propVal] of Object.entries(value)) {
        sanitizedProps[propName] = sanitizeSchemaForGemini(propVal);
      }
      out.properties = sanitizedProps;
      continue;
    }

    if (key === 'items' && value && typeof value === 'object') {
      out.items = sanitizeSchemaForGemini(value);
      continue;
    }

    out[key] = value;
  }

  if (!out.type) {
    out.type = out.properties ? 'object' : 'string';
  }
  if (out.type === 'object' && !out.properties) {
    out.properties = {};
  }

  return out;
}

/**
 * Gemini `finishReason` values that indicate the response was blocked, truncated by
 * a safety/policy filter, or structurally invalid. These must surface as typed errors
 * instead of silently degrading into an empty successful completion.
 */
const GEMINI_FAILED_FINISH_REASONS = new Set([
  'SAFETY',
  'RECITATION',
  'LANGUAGE',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
  'MALFORMED_FUNCTION_CALL',
  'MALFORMED_RESPONSE',
  'MISSING_THOUGHT_SIGNATURE',
  'UNEXPECTED_TOOL_CALL',
  'TOO_MANY_TOOL_CALLS',
  'IMAGE_SAFETY',
  'IMAGE_PROHIBITED_CONTENT',
  'IMAGE_OTHER',
  'IMAGE_RECITATION',
  'ESCALATION',
  'PUP_LIMITED_DISABLED',
]);

interface GeminiStreamState {
  sawCandidate: boolean;
  sawUsableContent: boolean;
  malformedChunks: number;
  finishReason?: string;
}

/**
 * Production Google Gemini Live LLM Provider.
 * Connects directly to Google Generative Language REST API via streaming SSE.
 */
export class GeminiLiveProvider implements ILlmProvider {
  public name = 'gemini-live';
  private lastCallCompletedAt = 0;

  constructor(private config: AgentServiceConfig) {}

  /**
   * Gemini 3.x uses a different generation and function-call contract than 1.x/2.x.
   * The model identifier is the only reliable discriminator available before the call.
   */
  private isGemini3OrNewer(): boolean {
    const normalizedModel = (this.config.llmModel || '').trim().toLowerCase();
    return /^gemini-(?:[3-9]|\d{2,})(?:\.|$|-)/.test(normalizedModel);
  }

  private *extractSseBlockChunks(
    block: string,
    state: GeminiStreamState
  ): Iterable<LlmStreamChunk> {
    if (!block.trim()) return;

    const lines = block.split(/\r?\n/);
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).replace(/^ /, ''));
      }
    }

    const dataStr = dataLines.join('\n').trim();
    if (!dataStr || dataStr === '[DONE]') return;

    let parsed: any;
    try {
      parsed = JSON.parse(dataStr);
    } catch {
      // Track malformed chunks so a totally unreadable stream fails closed at end-of-stream
      // instead of being reported as a successful empty completion.
      state.malformedChunks++;
      return;
    }

    // Prompt-level safety/policy block: no candidates are returned for this case.
    const blockReason = typeof parsed?.promptFeedback?.blockReason === 'string'
      ? parsed.promptFeedback.blockReason
      : undefined;
    if (blockReason) {
      throw new AgentError(
        AgentErrorCode.LLM_PROVIDER_ERROR,
        `Gemini blocked the request (reason: ${Sanitizer.redactSensitive(blockReason)}).`,
        false
      );
    }

    const candidates = Array.isArray(parsed.candidates) ? parsed.candidates : [];
    for (const cand of candidates) {
      state.sawCandidate = true;

      const finishReason = typeof cand?.finishReason === 'string' ? cand.finishReason.toUpperCase() : undefined;
      if (finishReason && finishReason !== 'FINISH_REASON_UNSPECIFIED') {
        state.finishReason = finishReason;
      }
      if (finishReason && GEMINI_FAILED_FINISH_REASONS.has(finishReason)) {
        throw new AgentError(
          AgentErrorCode.LLM_PROVIDER_ERROR,
          `Gemini response could not be completed safely (finish reason: ${Sanitizer.redactSensitive(finishReason)}).`,
          false
        );
      }

      const parts = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
      for (const part of parts) {
        if (part.text && part.thought !== true) {
          state.sawUsableContent = true;
          yield { type: 'token', content: part.text };
        }
        if (part.functionCall) {
          const name = part.functionCall.name;
          if (!name || typeof name !== 'string') {
            throw new AgentError(
              AgentErrorCode.LLM_PROVIDER_ERROR,
              'Invalid tool call structure received from Gemini provider.'
            );
          }

          const rawProviderId = part.functionCall.id;
          const providerId =
            typeof rawProviderId === 'string' && rawProviderId.trim().length > 0
              ? rawProviderId.trim()
              : undefined;
          if (!providerId && this.isGemini3OrNewer()) {
            // Gemini 3 requires a provider-supplied call id so the matching
            // FunctionResponse can be correlated on the next turn. Never invent one.
            throw new AgentError(
              AgentErrorCode.LLM_PROVIDER_ERROR,
              'Gemini 3 returned a function call without a required call identifier. The tool call cannot be correlated safely.',
              false
            );
          }

          const thoughtSignature =
            typeof part.thoughtSignature === 'string'
              ? part.thoughtSignature
              : typeof part.thought_signature === 'string'
                ? part.thought_signature
                : undefined;

          state.sawUsableContent = true;
          yield {
            type: 'tool_call',
            toolCall: {
              id: providerId || `call-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
              name,
              arguments: part.functionCall.args || {},
              idSource: providerId ? 'provider' : 'synthetic',
              ...(thoughtSignature ? { thoughtSignature } : {}),
            },
          };
        }
      }
    }
  }

  async *streamCompletion(request: LlmCompletionRequest): AsyncIterable<LlmStreamChunk> {
    const baseUrl = (this.config.llmBaseUrl || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
    const model = encodeURIComponent(this.config.llmModel);
    const url = `${baseUrl}/v1beta/models/${model}:streamGenerateContent?alt=sse`;
    const isGemini3OrNewer = this.isGemini3OrNewer();

    // 1. Separate system instructions and conversation contents
    let systemInstructionText = '';
    const contents: Array<{ role: string; parts: any[] }> = [];

    for (const msg of request.messages) {
      if (msg.role === 'system') {
        systemInstructionText += (systemInstructionText ? '\n\n' : '') + msg.content;
      } else if (msg.role === 'user') {
        contents.push({
          role: 'user',
          parts: [{ text: msg.content }],
        });
      } else if (msg.role === 'assistant') {
        const parts: any[] = [];
        if (msg.toolCalls && msg.toolCalls.length > 0) {
          for (const tc of msg.toolCalls) {
            const functionCall: Record<string, any> = {
              name: tc.name,
              args: tc.arguments || {},
            };
            if (isGemini3OrNewer) {
              const providerId = typeof tc.id === 'string' ? tc.id.trim() : '';
              if (!providerId || tc.idSource === 'synthetic') {
                throw new AgentError(
                  AgentErrorCode.LLM_PROVIDER_ERROR,
                  'Cannot serialize Gemini 3 function call history: the provider call identifier is missing or locally generated.',
                  false
                );
              }
              // Gemini 3 correlates the model functionCall with the client FunctionResponse
              // using this opaque identifier. Replay it unchanged on the model turn.
              functionCall.id = providerId;
            }
            const fcPart: Record<string, any> = { functionCall };
            if (tc.thoughtSignature) {
              fcPart.thoughtSignature = tc.thoughtSignature;
            }
            parts.push(fcPart);
          }
        }
        if (msg.content) {
          parts.push({ text: msg.content });
        }
        contents.push({
          role: 'model',
          parts: parts.length > 0 ? parts : [{ text: '' }],
        });
      } else if (msg.role === 'tool') {
        // Gemini REST API requires role: 'user' for functionResponse turns
        const functionResponse: Record<string, any> = {
          name: msg.name || 'tool',
          response: { output: msg.content },
        };
        if (isGemini3OrNewer) {
          const callId = typeof msg.toolCallId === 'string' ? msg.toolCallId.trim() : '';
          if (!callId) {
            throw new AgentError(
              AgentErrorCode.LLM_PROVIDER_ERROR,
              'Cannot serialize Gemini 3 function response: the matching function call identifier is missing.',
              false
            );
          }
          // Required by the Gemini 3 generateContent contract so the response can be
          // matched to the originating functionCall (including parallel calls).
          functionResponse.id = callId;
        }
        const part = { functionResponse };
        const last = contents[contents.length - 1];
        if (
          last &&
          last.role === 'user' &&
          Array.isArray(last.parts) &&
          last.parts.length > 0 &&
          last.parts.every((p) => p && typeof p === 'object' && 'functionResponse' in p)
        ) {
          last.parts.push(part);
        } else {
          contents.push({
            role: 'user',
            parts: [part],
          });
        }
      }
    }

    // Build Gemini request body.
    // Gemini 3.x deprecates sampling parameters (temperature/top_p/top_k) and replaces
    // the numeric thinking budget with a string thinking level. Gemini 1.x/2.x keep the
    // legacy shape unchanged.
    const generationConfig: Record<string, any> = {
      maxOutputTokens: request.maxTokens || this.config.maxGenerationTokens || 2048,
    };

    if (!isGemini3OrNewer) {
      generationConfig.temperature = request.temperature ?? 0.2;
      if (
        typeof this.config.geminiThinkingBudget === 'number' &&
        this.config.geminiThinkingBudget >= 0
      ) {
        generationConfig.thinkingConfig = {
          thinkingBudget: this.config.geminiThinkingBudget,
        };
      }
    } else if (this.config.geminiThinkingLevel) {
      generationConfig.thinkingConfig = {
        thinkingLevel: this.config.geminiThinkingLevel,
      };
    }

    const body: Record<string, any> = {
      contents,
      generationConfig,
    };

    if (systemInstructionText) {
      body.system_instruction = {
        parts: [{ text: systemInstructionText }],
      };
    }

    // Format tool declarations from MCP definitions using Gemini-compatible schema sanitizer.
    // Omit `parameters` for zero-argument tools because Gemini rejects OBJECT schemas with empty properties.
    if (request.tools && request.tools.length > 0) {
      body.tools = [
        {
          function_declarations: request.tools.map((t) => {
            const sanitizedParams = sanitizeSchemaForGemini(t.inputSchema);
            const decl: Record<string, any> = {
              name: t.name,
              description: t.description || '',
            };
            const isEmptyObjectSchema =
              sanitizedParams.type === 'object' &&
              (!sanitizedParams.properties || Object.keys(sanitizedParams.properties).length === 0);
            if (!isEmptyObjectSchema) {
              decl.parameters = sanitizedParams;
            }
            return decl;
          }),
        },
      ];
    }

    // Enforce free-tier minimum interval pacing between outbound Gemini requests
    const timeoutMs = this.config.llmTimeoutMs || 30000;
    const minIntervalMs = this.config.llmMinIntervalMs || 0;
    if (minIntervalMs > 0 && this.lastCallCompletedAt > 0) {
      const elapsed = Date.now() - this.lastCallCompletedAt;
      const waitMs = minIntervalMs - elapsed;
      if (waitMs > 0) {
        if (waitMs >= timeoutMs) {
          throw new AgentError(
            AgentErrorCode.LLM_RATE_LIMITED,
            'Rate-limit cooldown exceeds request timeout. Please wait before retrying.',
            true
          );
        }
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }

    // 2. Set up request with timeout controller
    const controller = new AbortController();
    const timeoutHandle = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.config.llmApiKey!,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (err: any) {
      clearTimeout(timeoutHandle);
      this.lastCallCompletedAt = Date.now();
      if (err.name === 'AbortError') {
        throw new AgentError(
          AgentErrorCode.LLM_TIMEOUT,
          `LLM provider request timed out after ${timeoutMs / 1000} seconds.`
        );
      }
      throw new AgentError(
        AgentErrorCode.LLM_PROVIDER_ERROR,
        `Failed to connect to Gemini LLM provider service: ${Sanitizer.redactSensitive(err.message)}`
      );
    } finally {
      clearTimeout(timeoutHandle);
    }

    // 3. Handle HTTP status errors cleanly without leaking API keys or PII
    if (!response.ok) {
      this.lastCallCompletedAt = Date.now();
      const rawErrorText = await response.text().catch(() => '');
      let safeDetail = '';
      if (rawErrorText) {
        try {
          const parsedErr = JSON.parse(rawErrorText);
          const baseMsg = parsedErr?.error?.message || parsedErr?.message || '';
          const detailsArr = Array.isArray(parsedErr?.error?.details) ? parsedErr.error.details : [];
          const detailParts: string[] = [];
          for (const d of detailsArr) {
            if (Array.isArray(d?.fieldViolations)) {
              for (const fv of d.fieldViolations) {
                const field = typeof fv?.field === 'string' ? fv.field : 'unknown_field';
                const desc = typeof fv?.description === 'string' ? fv.description : 'invalid';
                detailParts.push(`${field}: ${desc}`);
              }
            } else if (typeof d?.reason === 'string') {
              detailParts.push(d.reason);
            } else if (typeof d?.message === 'string') {
              detailParts.push(d.message);
            }
          }
          safeDetail = detailParts.length > 0 ? `${baseMsg} [${detailParts.join('; ')}]` : baseMsg;
        } catch {
          safeDetail = rawErrorText.slice(0, 300);
        }
        safeDetail = Sanitizer.redactSensitive(safeDetail).slice(0, 400);
      }

      if (response.status === 401 || response.status === 403) {
        throw new AgentError(
          AgentErrorCode.AUTHENTICATION_FAILED,
          'LLM provider authentication failed. Check API credentials.'
        );
      }
      if (response.status === 429) {
        const retryAfterRaw = response.headers?.get?.('retry-after');
        const retryAfterSec = retryAfterRaw ? parseInt(retryAfterRaw, 10) : NaN;
        const retryHint =
          !Number.isNaN(retryAfterSec) && retryAfterSec > 0
            ? ` Retry after ${retryAfterSec} seconds.`
            : ' Please wait a moment.';
        throw new AgentError(
          AgentErrorCode.LLM_RATE_LIMITED,
          `LLM provider rate limit exceeded.${retryHint}`,
          true
        );
      }
      if (response.status >= 500) {
        throw new AgentError(
          AgentErrorCode.LLM_PROVIDER_ERROR,
          `Gemini LLM provider service temporarily unavailable (HTTP ${response.status}).`,
          true
        );
      }

      logger.warn(
        `Gemini HTTP ${response.status} rejected request${safeDetail ? `: ${safeDetail}` : '.'}`,
        { model: this.config.llmModel, errorCategory: 'GEMINI_HTTP_4XX' }
      );
      throw new AgentError(
        AgentErrorCode.LLM_PROVIDER_ERROR,
        safeDetail
          ? `Gemini LLM provider request failed with HTTP ${response.status}: ${safeDetail}`
          : `Gemini LLM provider request failed with HTTP ${response.status}.`
      );
    }

    // 4. Stream response body
    const reader = response.body?.getReader();
    if (!reader) {
      this.lastCallCompletedAt = Date.now();
      throw new AgentError(
        AgentErrorCode.LLM_PROVIDER_ERROR,
        'Gemini response stream body is unavailable.'
      );
    }

    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    const streamState: GeminiStreamState = {
      sawCandidate: false,
      sawUsableContent: false,
      malformedChunks: 0,
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() || '';

        for (const block of blocks) {
          yield* this.extractSseBlockChunks(block, streamState);
        }
      }

      // Flush remaining UTF-8 bytes and final SSE block when stream closes without trailing blank line
      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const block of buffer.split(/\r?\n\r?\n/)) {
          yield* this.extractSseBlockChunks(block, streamState);
        }
      }

      // Fail closed: a safety-blocked, empty, or unreadable response must never be
      // surfaced to the agent runtime as a successful completion with no answer.
      if (!streamState.sawUsableContent && streamState.malformedChunks > 0) {
        throw new AgentError(
          AgentErrorCode.LLM_PROVIDER_ERROR,
          'Gemini returned a malformed or unreadable response stream.',
          false
        );
      }
      if (!streamState.sawCandidate) {
        throw new AgentError(
          AgentErrorCode.LLM_PROVIDER_ERROR,
          'Gemini returned no response candidates. The request may have been blocked or the provider returned an invalid stream.',
          false
        );
      }
      if (!streamState.sawUsableContent) {
        const reasonHint = streamState.finishReason
          ? ` (finish reason: ${Sanitizer.redactSensitive(streamState.finishReason)})`
          : '';
        throw new AgentError(
          AgentErrorCode.LLM_PROVIDER_ERROR,
          `Gemini returned an empty response with no content or tool calls${reasonHint}.`,
          false
        );
      }

      yield { type: 'done' };
    } finally {
      this.lastCallCompletedAt = Date.now();
      try {
        reader.releaseLock();
      } catch {
        // Ignore stream reader lock release errors
      }
    }
  }
}

/**
 * Production OpenAI-compatible Live LLM Provider.
 * Connects to OpenAI-style /chat/completions endpoint via streaming SSE.
 */
export class OpenAILiveProvider implements ILlmProvider {
  public name = 'openai-live';

  constructor(private config: AgentServiceConfig) {}

  async *streamCompletion(request: LlmCompletionRequest): AsyncIterable<LlmStreamChunk> {
    const baseUrl = (this.config.llmBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const url = `${baseUrl}/chat/completions`;

    // 1. Format messages for OpenAI Chat Completions API
    const messages = request.messages.map((m) => {
      if (m.role === 'tool') {
        return {
          role: 'tool',
          tool_call_id: m.toolCallId || 'call-1',
          content: m.content,
        };
      }
      if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length > 0) {
        return {
          role: 'assistant',
          content: m.content || null,
          tool_calls: m.toolCalls.map((tc) => ({
            id: tc.id,
            type: 'function',
            function: {
              name: tc.name,
              arguments: JSON.stringify(tc.arguments || {}),
            },
          })),
        };
      }
      return {
        role: m.role,
        content: m.content,
      };
    });

    const body: Record<string, any> = {
      model: this.config.llmModel,
      messages,
      stream: true,
      max_tokens: request.maxTokens || this.config.maxGenerationTokens || 2048,
      temperature: request.temperature ?? 0.2,
    };

    if (request.tools && request.tools.length > 0) {
      body.tools = request.tools.map((t) => ({
        type: 'function',
        function: {
          name: t.name,
          description: t.description || '',
          parameters: t.inputSchema || { type: 'object', properties: {} },
        },
      }));
    }

    const controller = new AbortController();
    const timeoutMs = this.config.llmTimeoutMs || 30000;
    const timeoutHandle = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.config.llmApiKey!}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (err: any) {
      clearTimeout(timeoutHandle);
      if (err.name === 'AbortError') {
        throw new AgentError(
          AgentErrorCode.LLM_TIMEOUT,
          `LLM provider request timed out after ${timeoutMs / 1000} seconds.`
        );
      }
      throw new AgentError(
        AgentErrorCode.LLM_PROVIDER_ERROR,
        `Failed to connect to OpenAI LLM provider: ${Sanitizer.redactSensitive(err.message)}`
      );
    } finally {
      clearTimeout(timeoutHandle);
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new AgentError(
          AgentErrorCode.AUTHENTICATION_FAILED,
          'LLM provider authentication failed. Check API credentials.'
        );
      }
      if (response.status === 429) {
        throw new AgentError(
          AgentErrorCode.LLM_RATE_LIMITED,
          'LLM provider rate limit exceeded. Please wait a moment.',
          true
        );
      }
      if (response.status >= 500) {
        throw new AgentError(
          AgentErrorCode.LLM_PROVIDER_ERROR,
          `OpenAI LLM provider service temporarily unavailable (HTTP ${response.status}).`,
          true
        );
      }
      throw new AgentError(
        AgentErrorCode.LLM_PROVIDER_ERROR,
        `OpenAI LLM provider request failed with HTTP ${response.status}.`
      );
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new AgentError(
        AgentErrorCode.LLM_PROVIDER_ERROR,
        'OpenAI response stream body is unavailable.'
      );
    }

    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    // Accumulate streamed tool_call argument fragments by index before JSON parsing
    const pendingToolCalls = new Map<number, { id: string; name: string; argumentsBuffer: string }>();

    const flushToolCalls = (): ToolCall[] => {
      if (pendingToolCalls.size === 0) return [];
      const sortedIndices = Array.from(pendingToolCalls.keys()).sort((a, b) => a - b);
      const assembled: ToolCall[] = [];
      for (const idx of sortedIndices) {
        const entry = pendingToolCalls.get(idx)!;
        if (!entry.name || entry.name.trim().length === 0) {
          throw new AgentError(
            AgentErrorCode.LLM_PROVIDER_ERROR,
            'Incomplete tool call structure received from OpenAI stream (missing tool name).'
          );
        }
        let parsedArgs: Record<string, unknown> = {};
        const rawArgs = entry.argumentsBuffer.trim();
        if (rawArgs.length > 0) {
          try {
            const parsed = JSON.parse(rawArgs);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
              throw new Error('Tool arguments must deserialize to a JSON object');
            }
            parsedArgs = parsed as Record<string, unknown>;
          } catch {
            throw new AgentError(
              AgentErrorCode.LLM_PROVIDER_ERROR,
              `Malformed JSON tool arguments received from OpenAI stream for tool "${entry.name}".`
            );
          }
        }
        assembled.push({
          id: entry.id || `call-${Date.now()}-${idx}`,
          name: entry.name,
          arguments: parsedArgs,
          idSource: entry.id ? 'provider' : 'synthetic',
        });
      }
      pendingToolCalls.clear();
      return assembled;
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() || '';

        for (const block of blocks) {
          if (!block.trim()) continue;
          const lines = block.split(/\r?\n/);
          let dataStr = '';
          for (const line of lines) {
            if (line.startsWith('data:')) {
              dataStr += line.slice(5).trim();
            }
          }

          if (!dataStr) continue;
          if (dataStr === '[DONE]') {
            for (const tc of flushToolCalls()) {
              yield { type: 'tool_call', toolCall: tc };
            }
            continue;
          }

          let parsed: any;
          try {
            parsed = JSON.parse(dataStr);
          } catch {
            continue;
          }

          const choice = parsed.choices?.[0];
          if (!choice) continue;

          const delta = choice.delta;
          if (delta?.content) {
            yield { type: 'token', content: delta.content };
          }

          if (Array.isArray(delta?.tool_calls)) {
            for (const tc of delta.tool_calls) {
              const index = typeof tc.index === 'number' ? tc.index : 0;
              let entry = pendingToolCalls.get(index);
              if (!entry) {
                entry = { id: '', name: '', argumentsBuffer: '' };
                pendingToolCalls.set(index, entry);
              }
              if (typeof tc.id === 'string' && tc.id.length > 0) {
                entry.id = tc.id;
              }
              if (typeof tc.function?.name === 'string' && tc.function.name.length > 0) {
                entry.name += tc.function.name;
              }
              if (typeof tc.function?.arguments === 'string') {
                entry.argumentsBuffer += tc.function.arguments;
              }
            }
          }

          if (choice.finish_reason === 'tool_calls') {
            for (const tc of flushToolCalls()) {
              yield { type: 'tool_call', toolCall: tc };
            }
          }
        }
      }

      // Flush any trailing buffered tool calls at natural stream end
      for (const tc of flushToolCalls()) {
        yield { type: 'tool_call', toolCall: tc };
      }

      yield { type: 'done' };
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Ignore stream lock release errors
      }
    }
  }
}

/**
 * Factory for creating configured LLM provider.
 * Strictly validates startup configuration and refuses silent fallback.
 */
export function createLlmProvider(config: AgentServiceConfig): ILlmProvider {
  const provider = (config.llmProvider || '').trim().toLowerCase();

  if (!provider || provider === 'unconfigured') {
    throw new AgentError(
      AgentErrorCode.LLM_PROVIDER_ERROR,
      'Configuration Error: No LLM provider configured. Set LLM_PROVIDER=gemini (with GEMINI_API_KEY or LLM_API_KEY), LLM_PROVIDER=openai (with LLM_API_KEY), or LLM_PROVIDER=mock explicitly for local development/testing.'
    );
  }

  // 1. Explicit Mock Mode (disallowed in production)
  if (provider === 'mock') {
    if (config.nodeEnv === 'production') {
      throw new AgentError(
        AgentErrorCode.LLM_PROVIDER_ERROR,
        'Configuration Error: Mock LLM provider is prohibited in production. Configure LLM_PROVIDER=gemini or openai with valid credentials.'
      );
    }
    logger.warn('Initialized EXPLICIT Mock LLM provider (development/testing mode only; live LLM credentials are not active).');
    return new MockLLMProvider();
  }

  // 2. Production Google Gemini Live Provider
  if (provider === 'gemini') {
    if (!config.llmApiKey || !config.llmApiKey.trim()) {
      throw new AgentError(
        AgentErrorCode.LLM_PROVIDER_ERROR,
        "Configuration Error: Gemini LLM provider requested ('gemini') but no API key was provided. Set LLM_API_KEY or GEMINI_API_KEY."
      );
    }
    if (!config.llmModel || !config.llmModel.trim()) {
      throw new AgentError(
        AgentErrorCode.LLM_PROVIDER_ERROR,
        "Configuration Error: Gemini LLM provider requested ('gemini') but no model name was provided. Set LLM_MODEL or AGENT_GEMINI_MODEL."
      );
    }

    logger.info(`Initialized live Gemini LLM provider (Model: ${config.llmModel})`);
    return new GeminiLiveProvider(config);
  }

  // 3. Production OpenAI-compatible Live Provider
  if (provider === 'openai') {
    if (!config.llmApiKey || !config.llmApiKey.trim()) {
      throw new AgentError(
        AgentErrorCode.LLM_PROVIDER_ERROR,
        "Configuration Error: OpenAI LLM provider requested ('openai') but no API key was provided. Set LLM_API_KEY."
      );
    }
    if (!config.llmModel || !config.llmModel.trim()) {
      throw new AgentError(
        AgentErrorCode.LLM_PROVIDER_ERROR,
        "Configuration Error: OpenAI LLM provider requested ('openai') but no model name was provided. Set LLM_MODEL."
      );
    }

    logger.info(`Initialized live OpenAI LLM provider (Model: ${config.llmModel})`);
    return new OpenAILiveProvider(config);
  }

  // 4. Strict rejection of unknown provider names
  throw new AgentError(
    AgentErrorCode.LLM_PROVIDER_ERROR,
    `Configuration Error: Unsupported LLM provider '${config.llmProvider}'. Supported providers: mock, gemini, openai.`
  );
}
