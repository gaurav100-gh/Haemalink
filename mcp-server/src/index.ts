import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { loadConfig } from './config.js';
import { BackendApiClient } from './client/backendClient.js';
import { IdentityResolver, MemoryIdentityCache, RedisIdentityCache } from './auth/introspection.js';
import { createRateLimiter } from './ratelimit/rateLimiter.js';
import { registerAllTools } from './tools/registry.js';
import { HttpTransportServer } from './transport/httpTransport.js';
import { runStdioTransport } from './transport/stdioTransport.js';
import { logger } from './utils/logger.js';

export function createConfiguredMcpServer(apiClient: BackendApiClient): McpServer {
  const server = new McpServer({
    name: 'haemaLink-mcp-server',
    version: '1.0.0',
  });

  registerAllTools(server, apiClient, { includeSensitive: true });
  return server;
}

async function main() {
  const config = loadConfig();
  const isStdio = process.argv.includes('--stdio');

  logger.info(
    `Starting HaemaLink MCP Server v1.0.0 (Mode: ${isStdio ? 'stdio' : 'streamable-http'}, Env: ${config.nodeEnv})`
  );
  logger.info(`Target backend: ${config.backendBaseUrl}`);

  const apiClient = new BackendApiClient(
    config.backendBaseUrl,
    config.requestTimeoutMs,
    config.maxResponseSizeBytes
  );

  const identityCache = config.useRedis
    ? new RedisIdentityCache(config.redisUrl)
    : new MemoryIdentityCache();

  const identityResolver = new IdentityResolver(
    config.backendBaseUrl,
    config.requestTimeoutMs,
    identityCache,
    config.identityCacheTtlSeconds
  );

  const rateLimiter = createRateLimiter(
    config.useRedis,
    config.redisUrl,
    config.allowMemoryRateLimiter,
    config.nodeEnv === 'production'
  );

  // Verify rate limiter connection before serving requests
  await rateLimiter.verifyConnection();

  const serverFactory = () => createConfiguredMcpServer(apiClient);

  if (isStdio) {
    await runStdioTransport(serverFactory);
  } else {
    const httpTransport = new HttpTransportServer(
      config,
      serverFactory,
      identityResolver,
      rateLimiter
    );

    await httpTransport.start();

    const shutdown = async () => {
      logger.info('Shutting down MCP Server gracefully...');
      await httpTransport.stop();
      await rateLimiter.close();
      await identityCache.close();
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  }
}

if (process.argv[1] && (process.argv[1].endsWith('index.ts') || process.argv[1]?.endsWith('index.js'))) {
  main().catch((err) => {
    logger.error('Fatal startup error:', err.message);
    process.exit(1);
  });
}
