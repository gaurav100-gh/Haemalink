import dotenv from 'dotenv';
dotenv.config();

export interface ServerConfig {
  nodeEnv: string;
  port: number;
  host: string;
  allowExternalBinding?: boolean;
  backendBaseUrl: string;
  requestTimeoutMs: number;
  maxResponseSizeBytes: number;
  useRedis: boolean;
  redisUrl: string;
  allowMemoryRateLimiter: boolean;
  trustProxy: boolean;
  allowedOrigins: string[];
  allowedHosts: string[];
  rateLimitUserMax: number;
  rateLimitUserWindowMs: number;
  rateLimitIpMax: number;
  rateLimitIpWindowMs: number;
  identityCacheTtlSeconds: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}

export function isLoopbackHost(host: string): boolean {
  if (!host) return false;
  const lower = host.trim().toLowerCase();
  return (
    lower === '127.0.0.1' ||
    lower === 'localhost' ||
    lower === '::1' ||
    lower === '0:0:0:0:0:0:0:1' ||
    lower.startsWith('127.')
  );
}

export function loadConfig(): ServerConfig {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const useRedis = process.env.USE_REDIS === 'true';
  const isTestOrDev = nodeEnv === 'test' || nodeEnv === 'development';
  const allowMemoryRateLimiter = process.env.ALLOW_MEMORY_RATE_LIMITER === 'true' || isTestOrDev;

  // Strict production requirement: Redis is mandatory in production
  if (nodeEnv === 'production' && !useRedis) {
    throw new Error(
      'FATAL CONFIGURATION ERROR: Production deployment requires Redis rate limiting (USE_REDIS=true). ' +
      'In-memory rate limiting is strictly prohibited in production to prevent bypass across scaled instances. ' +
      'Set USE_REDIS=true and configure REDIS_URL.'
    );
  }

  const allowExternalBinding =
    process.env.MCP_ALLOW_EXTERNAL_BINDING === 'true' ||
    process.env.ALLOW_EXTERNAL_BINDING === 'true';

  const requestedHost = process.env.MCP_HOST || process.env.HOST || '127.0.0.1';

  if (!isLoopbackHost(requestedHost) && !allowExternalBinding) {
    throw new Error(
      `FATAL CONFIGURATION ERROR: Binding MCP server to external/wildcard interface (${requestedHost}) is prohibited by default. ` +
      `For security, the MCP server must bind to loopback (127.0.0.1) and be fronted by a reverse proxy. ` +
      `To explicitly permit external exposure, set MCP_ALLOW_EXTERNAL_BINDING=true.`
    );
  }

  const rawOrigins = process.env.MCP_ALLOWED_ORIGINS ||
    'http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173,http://127.0.0.1:3000,http://127.0.0.1:8082,http://localhost:8082';

  const allowedOrigins = rawOrigins
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const rawHosts = process.env.MCP_ALLOWED_HOSTS ||
    'localhost:8081,127.0.0.1:8081,localhost,127.0.0.1';

  const allowedHosts = rawHosts
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  return {
    nodeEnv,
    port: parseInt(process.env.MCP_PORT || process.env.PORT || '8081', 10),
    host: requestedHost,
    allowExternalBinding,
    backendBaseUrl: (process.env.HAEMALINK_BACKEND_URL || 'http://localhost:8080/api').replace(/\/+$/, ''),
    requestTimeoutMs: parseInt(process.env.MCP_REQUEST_TIMEOUT_MS || '5000', 10),
    maxResponseSizeBytes: parseInt(process.env.MCP_MAX_RESPONSE_SIZE_BYTES || '2097152', 10), // 2 MB default
    useRedis,
    redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
    allowMemoryRateLimiter,
    trustProxy: process.env.TRUST_PROXY === 'true',
    allowedOrigins,
    allowedHosts,
    rateLimitUserMax: parseInt(process.env.MCP_RATE_LIMIT_USER_MAX || '30', 10),
    rateLimitUserWindowMs: parseInt(process.env.MCP_RATE_LIMIT_USER_WINDOW_MS || '60000', 10),
    rateLimitIpMax: parseInt(process.env.MCP_RATE_LIMIT_IP_MAX || '10', 10),
    rateLimitIpWindowMs: parseInt(process.env.MCP_RATE_LIMIT_IP_WINDOW_MS || '60000', 10),
    identityCacheTtlSeconds: Math.min(parseInt(process.env.MCP_IDENTITY_CACHE_TTL_SEC || '60', 10), 60),
    logLevel: (process.env.MCP_LOG_LEVEL as ServerConfig['logLevel']) || 'info',
  };
}
