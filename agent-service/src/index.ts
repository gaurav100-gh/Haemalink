import { loadConfig } from './config.js';
import { AgentHttpServer } from './server.js';
import { StreamableHttpMcpClient } from './mcp/mcpClient.js';
import { createLlmProvider, ILlmProvider, UnconfiguredLlmProvider } from './providers/llmProvider.js';
import { AgentError } from './agent/errors.js';
import { IConversationMemory, MemoryConversationMemory, RedisConversationMemory } from './memory/conversationMemory.js';
import { IRateLimiter, MemoryRateLimiter, RedisRateLimiter } from './ratelimit/rateLimiter.js';
import { AgentRuntime } from './agent/agentRuntime.js';
import { logger } from './utils/logger.js';

async function main() {
  const config = loadConfig();
  logger.info(`Starting HaemaLink Agent Service (Env: ${config.nodeEnv})`);

  // Initialize Rate Limiter
  let rateLimiter: IRateLimiter;
  if (config.useRedis) {
    const redisLimiter = new RedisRateLimiter(config.redisUrl);
    const connected = await redisLimiter.verifyConnection();
    if (!connected && config.nodeEnv !== 'production') {
      logger.warn('Redis unavailable for rate limiter; falling back to in-memory limiter for dev.');
      rateLimiter = new MemoryRateLimiter();
    } else {
      rateLimiter = redisLimiter;
    }
  } else {
    rateLimiter = new MemoryRateLimiter();
  }

  // Initialize Conversation Memory with explicit startup Redis verification
  let memory: IConversationMemory;
  if (config.useRedis) {
    const redisMemory = new RedisConversationMemory(
      config.redisUrl,
      config.memoryMaxTurns,
      config.memoryTtlSeconds,
      { keyPrefix: config.redisKeyPrefix }
    );
    const memoryConnected = await redisMemory.verifyConnection();
    if (!memoryConnected && config.nodeEnv !== 'production') {
      logger.warn('Redis unavailable for conversation memory; falling back to in-memory store for dev.');
      await redisMemory.close();
      memory = new MemoryConversationMemory(config.memoryMaxTurns, config.memoryTtlSeconds);
    } else {
      memory = redisMemory;
    }
  } else {
    memory = new MemoryConversationMemory(config.memoryMaxTurns, config.memoryTtlSeconds);
  }

  // Initialize MCP Client with configured server URL and Agent origin context
  const mcpClient = new StreamableHttpMcpClient(config.mcpServerUrl, {
    agentHost: config.host,
    agentPort: config.port,
  });

  // Initialize LLM Provider (fail-closed in production; explicit Unconfigured provider otherwise)
  let llmProvider: ILlmProvider;
  try {
    llmProvider = createLlmProvider(config);
  } catch (err: any) {
    if (config.nodeEnv === 'production') {
      throw err;
    }
    const reason = err instanceof AgentError ? err.message : `LLM provider initialization failed: ${err?.message || 'Unknown configuration error'}`;
    logger.error(reason);
    llmProvider = new UnconfiguredLlmProvider(reason);
  }

  // Initialize Runtime
  const runtime = new AgentRuntime(config, mcpClient, llmProvider, memory);

  // Start HTTP Server
  const server = new AgentHttpServer(config, runtime, rateLimiter);
  await server.start();

  const shutdown = async () => {
    logger.info('Shutting down Agent Service...');
    await server.stop();
    if (rateLimiter.close) await rateLimiter.close();
    if (memory.close) await memory.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (process.argv[1] && (process.argv[1].endsWith('index.ts') || process.argv[1]?.endsWith('index.js'))) {
  main().catch((err) => {
    logger.error(`Fatal agent service error: ${err.message}`);
    process.exit(1);
  });
}
