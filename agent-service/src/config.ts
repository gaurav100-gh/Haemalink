import dotenv from 'dotenv';
dotenv.config();

export interface AgentServiceConfig {
  port: number;
  host: string;
  nodeEnv: string;
  mcpServerUrl: string;
  redisUrl: string;
  redisKeyPrefix: string;
  useRedis: boolean;
  maxAgentSteps: number;
  maxToolCallsPerTurn: number;
  maxToolResultLength: number;
  maxInputTokens: number;
  maxGenerationTokens: number;
  requestTimeoutMs: number;
  rateLimitAuthMax: number;
  rateLimitGuestMax: number;
  rateLimitWindowMs: number;
  memoryMaxTurns: number;
  memoryTtlSeconds: number;
  allowedOrigins: string[];
  allowedHosts: string[];
  trustProxy: boolean;
  llmProvider: string;
  llmProviderExplicit: boolean;
  llmApiKey?: string;
  llmModel: string;
  llmBaseUrl?: string;
  llmTimeoutMs: number;
  llmMinIntervalMs: number;
  geminiThinkingBudget?: number;
  geminiThinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
  syntheticOnlyMode: boolean;
  geminiApiKey?: string;
  geminiModel: string;
}

export interface LlmProviderStatus {
  provider: string;
  mode: 'live' | 'mock' | 'unconfigured';
  model: string | null;
  configured: boolean;
  message: string;
}

export function getLlmProviderStatus(config: AgentServiceConfig): LlmProviderStatus {
  const provider = (config.llmProvider || '').trim().toLowerCase();

  if (provider === 'mock') {
    if (config.nodeEnv === 'production') {
      return {
        provider: 'mock',
        mode: 'unconfigured',
        model: null,
        configured: false,
        message: 'Mock LLM provider is disabled in production. Configure a live LLM_PROVIDER and API key.',
      };
    }
    return {
      provider: 'mock-llm',
      mode: 'mock',
      model: 'mock-dev-mode',
      configured: true,
      message: 'Explicit Mock/Development mode active. Configure LLM_PROVIDER (gemini or openai) and API key for live AI.',
    };
  }

  if (provider === 'gemini' || provider === 'openai') {
    const hasKey = Boolean(config.llmApiKey && config.llmApiKey.trim().length > 0);
    const hasModel = Boolean(config.llmModel && config.llmModel.trim().length > 0);
    if (!hasKey || !hasModel) {
      return {
        provider,
        mode: 'unconfigured',
        model: config.llmModel || null,
        configured: false,
        message: `Live provider '${provider}' is missing required API key or model configuration.`,
      };
    }
    return {
      provider: `${provider}-live`,
      mode: 'live',
      model: config.llmModel,
      configured: true,
      message: `Live ${provider} LLM provider configured.`,
    };
  }

  return {
    provider: provider || 'unconfigured',
    mode: 'unconfigured',
    model: null,
    configured: false,
    message:
      'No LLM provider configured. Set LLM_PROVIDER=gemini (with GEMINI_API_KEY or LLM_API_KEY), LLM_PROVIDER=openai (with LLM_API_KEY), or LLM_PROVIDER=mock for development.',
  };
}

export function isLoopbackHost(host: string): boolean {
  const normalized = host.trim().toLowerCase();
  return (
    normalized === '127.0.0.1' ||
    normalized === 'localhost' ||
    normalized === '::1' ||
    normalized === '0:0:0:0:0:0:0:1'
  );
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AgentServiceConfig {
  const port = parseInt(env.AGENT_PORT || '8082', 10);
  const host = env.AGENT_HOST || '127.0.0.1';
  const nodeEnv = env.NODE_ENV || 'development';

  const mcpServerUrl = env.MCP_SERVER_URL || 'http://127.0.0.1:8081/mcp';
  const redisUrl = env.REDIS_URL || 'redis://127.0.0.1:6379';
  const rawPrefix = (env.AGENT_REDIS_KEY_PREFIX || 'agent:memory:').trim();
  const redisKeyPrefix = rawPrefix.endsWith(':') ? rawPrefix : `${rawPrefix}:`;
  const useRedis = env.AGENT_USE_REDIS ? env.AGENT_USE_REDIS === 'true' : true;

  const maxAgentSteps = parseInt(env.AGENT_MAX_STEPS || '5', 10);
  const maxToolCallsPerTurn = parseInt(env.AGENT_MAX_TOOL_CALLS || '5', 10);
  const maxToolResultLength = parseInt(env.AGENT_MAX_TOOL_RESULT_LENGTH || '8000', 10);
  const maxInputTokens = parseInt(env.AGENT_MAX_INPUT_TOKENS || '16000', 10);
  const maxGenerationTokens = parseInt(env.AGENT_MAX_GENERATION_TOKENS || '2048', 10);
  const requestTimeoutMs = parseInt(env.AGENT_REQUEST_TIMEOUT_MS || '30000', 10);

  const rateLimitAuthMax = parseInt(env.AGENT_RATE_LIMIT_AUTH_MAX || '15', 10);
  const rateLimitGuestMax = parseInt(env.AGENT_RATE_LIMIT_GUEST_MAX || '5', 10);
  const rateLimitWindowMs = parseInt(env.AGENT_RATE_LIMIT_WINDOW_MS || '60000', 10);

  const memoryMaxTurns = parseInt(env.AGENT_MEMORY_MAX_TURNS || '10', 10);
  const memoryTtlSeconds = parseInt(env.AGENT_MEMORY_TTL_SECONDS || '1800', 10);

  const rawOrigins = env.AGENT_ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000';
  const allowedOrigins = rawOrigins
    .split(',')
    .map((o) => o.trim().toLowerCase())
    .filter(Boolean);

  const rawHosts = env.AGENT_ALLOWED_HOSTS || '127.0.0.1,localhost';
  const allowedHosts = rawHosts
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  const trustProxy = env.AGENT_TRUST_PROXY === 'true';

  const rawProvider = (env.LLM_PROVIDER || env.AGENT_LLM_PROVIDER || '').trim().toLowerCase();
  const llmProviderExplicit = rawProvider.length > 0;
  const llmProvider = rawProvider || 'unconfigured';
  const llmApiKey = env.LLM_API_KEY || env.GEMINI_API_KEY;
  const llmModel = env.LLM_MODEL || env.AGENT_GEMINI_MODEL || (llmProvider === 'openai' ? 'gpt-4o-mini' : 'gemini-3.8-flash');
  const llmBaseUrl = env.LLM_BASE_URL || env.AGENT_LLM_BASE_URL;
  const llmTimeoutMs = parseInt(env.LLM_TIMEOUT_MS || env.AGENT_LLM_TIMEOUT_MS || env.AGENT_REQUEST_TIMEOUT_MS || '30000', 10);
  const isTestRuntime = env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT);
  const llmMinIntervalMs = parseInt(
    env.LLM_MIN_INTERVAL_MS || env.AGENT_LLM_MIN_INTERVAL_MS || (llmProvider === 'gemini' && !isTestRuntime ? '4000' : '0'),
    10
  );
  const rawThinkingBudget = env.GEMINI_THINKING_BUDGET ?? env.AGENT_GEMINI_THINKING_BUDGET;
  const parsedThinkingBudget =
    rawThinkingBudget !== undefined && rawThinkingBudget !== '' && !Number.isNaN(Number(rawThinkingBudget))
      ? parseInt(rawThinkingBudget, 10)
      : undefined;
  // Gemini 3.x replaces the numeric thinking budget with a string effort level.
  // Only the values supported by both Gemini 3.8 Flash and 3.5 Flash-Lite are accepted.
  const rawThinkingLevel = (env.GEMINI_THINKING_LEVEL || env.AGENT_GEMINI_THINKING_LEVEL || '').trim().toUpperCase();
  const geminiThinkingLevel =
    rawThinkingLevel === 'LOW' || rawThinkingLevel === 'MEDIUM' || rawThinkingLevel === 'HIGH'
      ? (rawThinkingLevel as 'LOW' | 'MEDIUM' | 'HIGH')
      : undefined;
  const syntheticOnlyMode = env.AGENT_SYNTHETIC_ONLY
    ? env.AGENT_SYNTHETIC_ONLY === 'true'
    : (llmProvider === 'gemini' && nodeEnv !== 'production');
  const geminiApiKey = llmApiKey;
  const geminiModel = llmModel;

  return {
    port,
    host,
    nodeEnv,
    mcpServerUrl,
    redisUrl,
    redisKeyPrefix,
    useRedis,
    maxAgentSteps,
    maxToolCallsPerTurn,
    maxToolResultLength,
    maxInputTokens,
    maxGenerationTokens,
    requestTimeoutMs,
    rateLimitAuthMax,
    rateLimitGuestMax,
    rateLimitWindowMs,
    memoryMaxTurns,
    memoryTtlSeconds,
    allowedOrigins,
    allowedHosts,
    trustProxy,
    llmProvider,
    llmProviderExplicit,
    llmApiKey,
    llmModel,
    llmBaseUrl,
    llmTimeoutMs,
    llmMinIntervalMs: Number.isNaN(llmMinIntervalMs) ? 0 : Math.max(0, llmMinIntervalMs),
    geminiThinkingBudget: parsedThinkingBudget,
    geminiThinkingLevel,
    syntheticOnlyMode,
    geminiApiKey,
    geminiModel,
  };
}
