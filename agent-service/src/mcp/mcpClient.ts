import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { getAuthContext } from '../auth/context.js';
import { logger } from '../utils/logger.js';

export interface McpToolDefinition {
  name: string;
  description?: string;
  inputSchema?: any;
}

export interface HitlPendingEnvelope {
  status: 'PENDING_APPROVAL';
  message: string;
  ticketReferenceId: string;
  toolName: string;
  targetType: string;
  targetId: string;
  requiresRole: string;
  expiresAt: string;
  correlationId?: string;
  [key: string]: any;
}

export interface McpToolCallResult {
  isError: boolean;
  content: string;
  isHitlPending?: boolean;
  hitlEnvelope?: HitlPendingEnvelope;
  raw?: any;
}

export interface UserProfileContext {
  userId: number;
  username: string;
  email: string;
  roles: string[];
  hospitalReferenceId?: string | null;
  doctorReferenceId?: string | null;
}

export interface McpTransportClientLike {
  connect(): Promise<void>;
  listTools(): Promise<{ tools?: any[] }>;
  callTool(params: { name: string; arguments: Record<string, any> }): Promise<any>;
  close(): Promise<void>;
}

export interface StreamableHttpMcpClientOptions {
  toolsCacheTtlMs?: number;
  clientFactory?: (mcpServerUrl: string, headers: Record<string, string>) => McpTransportClientLike;
  agentHost?: string;
  agentPort?: number;
  agentOrigin?: string;
}

function validateAndResolveMcpTarget(mcpServerUrl: string): { parsedUrl: URL; hostHeader: string } {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(mcpServerUrl);
  } catch {
    throw new Error(`Invalid MCP server URL: "${mcpServerUrl}".`);
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error(`Unsupported MCP server protocol "${parsedUrl.protocol}". Only http/https are permitted.`);
  }
  if (parsedUrl.username || parsedUrl.password) {
    throw new Error('MCP server URL must not contain embedded credentials.');
  }
  if (!parsedUrl.host || !parsedUrl.hostname) {
    throw new Error('MCP server URL must include a valid host.');
  }
  return { parsedUrl, hostHeader: parsedUrl.host };
}

function resolveAgentOriginHeader(
  mcpProtocol: string,
  options: StreamableHttpMcpClientOptions
): string {
  if (options.agentOrigin !== undefined) {
    const rawOrigin = options.agentOrigin.trim();
    let parsedOrigin: URL;
    try {
      parsedOrigin = new URL(rawOrigin);
    } catch {
      throw new Error(`Invalid agentOrigin URL: "${options.agentOrigin}".`);
    }
    if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
      throw new Error(`Unsupported agentOrigin protocol "${parsedOrigin.protocol}".`);
    }
    if (
      parsedOrigin.username ||
      parsedOrigin.password ||
      parsedOrigin.pathname !== '/' ||
      parsedOrigin.search ||
      parsedOrigin.hash ||
      rawOrigin !== parsedOrigin.origin
    ) {
      throw new Error(`Invalid agentOrigin "${options.agentOrigin}": must be a clean origin without path, query, or credentials.`);
    }
    return parsedOrigin.origin;
  }

  const rawHost = (options.agentHost ?? process.env.AGENT_HOST ?? '127.0.0.1').trim();
  if (
    !rawHost ||
    rawHost.includes('://') ||
    rawHost.includes('/') ||
    rawHost.includes('\\') ||
    rawHost.includes('@') ||
    rawHost.includes('?') ||
    rawHost.includes('#') ||
    /[\s\r\n]/.test(rawHost)
  ) {
    throw new Error(`Invalid agentHost "${rawHost}" for MCP Origin header.`);
  }

  const normalizedHost = rawHost === '0.0.0.0' || rawHost === '::' || rawHost === '[::]' ? '127.0.0.1' : rawHost;
  const formattedHost =
    normalizedHost.includes(':') && !normalizedHost.startsWith('[') ? `[${normalizedHost}]` : normalizedHost;

  const port =
    options.agentPort !== undefined ? options.agentPort : parseInt(process.env.AGENT_PORT || '8082', 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid agentPort "${port}" for MCP Origin header.`);
  }

  const originCandidate = `${mcpProtocol}//${formattedHost}:${port}`;
  let verified: URL;
  try {
    verified = new URL(originCandidate);
  } catch {
    throw new Error(`Constructed invalid MCP Origin header "${originCandidate}".`);
  }
  return verified.origin;
}

export interface IMcpClient {
  listTools(): Promise<McpToolDefinition[]>;
  callTool(name: string, args: Record<string, any>): Promise<McpToolCallResult>;
  getCurrentUserProfile(): Promise<UserProfileContext | null>;
  withSession?<T>(fn: (scopedClient: IMcpClient) => Promise<T>): Promise<T>;
}

const DEFAULT_TOOLS_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export class StreamableHttpMcpClient implements IMcpClient {
  private cachedTools: McpToolDefinition[] | null = null;
  private toolsCacheExpiresAt = 0;
  private inFlightListTools: Promise<McpToolDefinition[]> | null = null;
  private readonly toolsCacheTtlMs: number;
  private readonly clientFactory?: (mcpServerUrl: string, headers: Record<string, string>) => McpTransportClientLike;
  private readonly targetHostHeader: string;
  private readonly agentOriginHeader: string;

  constructor(private mcpServerUrl: string, options: StreamableHttpMcpClientOptions = {}) {
    const { parsedUrl, hostHeader } = validateAndResolveMcpTarget(mcpServerUrl);
    this.targetHostHeader = hostHeader;
    this.agentOriginHeader = resolveAgentOriginHeader(parsedUrl.protocol, options);
    this.toolsCacheTtlMs =
      typeof options.toolsCacheTtlMs === 'number' && options.toolsCacheTtlMs >= 0
        ? options.toolsCacheTtlMs
        : DEFAULT_TOOLS_CACHE_TTL_MS;
    this.clientFactory = options.clientFactory;
  }

  invalidateToolCache(): void {
    this.cachedTools = null;
    this.toolsCacheExpiresAt = 0;
  }

  private createConnectedClientHandle(boundToken?: string | null, boundCorrelationId?: string): McpTransportClientLike {
    const authCtx = getAuthContext();
    const activeToken = boundToken !== undefined ? boundToken : (authCtx?.rawToken ?? null);
    const activeCorrelationId = boundCorrelationId !== undefined ? boundCorrelationId : authCtx?.correlationId;

    const headers: Record<string, string> = {
      'Host': this.targetHostHeader,
      'Origin': this.agentOriginHeader,
    };

    if (activeToken) {
      headers['Authorization'] = `Bearer ${activeToken.trim()}`;
    }

    if (activeCorrelationId) {
      headers['X-Correlation-Id'] = activeCorrelationId;
    }

    if (this.clientFactory) {
      return this.clientFactory(this.mcpServerUrl, headers);
    }

    const transport = new StreamableHTTPClientTransport(new URL(this.mcpServerUrl), {
      requestInit: {
        headers,
      },
    });

    const client = new Client(
      {
        name: 'haemalink-agent-service-client',
        version: '1.0.0',
      },
      { capabilities: {} }
    );

    return {
      connect: () => client.connect(transport),
      listTools: () => client.listTools(),
      callTool: (params) => client.callTool(params),
      close: () => client.close(),
    };
  }

  private getCachedTools(): McpToolDefinition[] | null {
    if (this.cachedTools && Date.now() < this.toolsCacheExpiresAt) {
      return this.cachedTools;
    }
    return null;
  }

  private async fetchAndCacheTools(
    clientProvider: () => Promise<{ client: McpTransportClientLike; owned: boolean }>
  ): Promise<McpToolDefinition[]> {
    const cached = this.getCachedTools();
    if (cached) {
      return cached;
    }

    if (this.inFlightListTools) {
      return this.inFlightListTools;
    }

    this.inFlightListTools = (async () => {
      let handle: { client: McpTransportClientLike; owned: boolean } | null = null;
      try {
        handle = await clientProvider();
        const res = await handle.client.listTools();
        const definitions = (res.tools || []).map((t: any) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
        }));
        this.cachedTools = definitions;
        this.toolsCacheExpiresAt = Date.now() + this.toolsCacheTtlMs;
        return definitions;
      } catch (err: any) {
        logger.error(`Failed to list tools from MCP server: ${err.message}`);
        throw new Error(`MCP tool discovery failed: ${err.message}`);
      } finally {
        if (handle?.owned) {
          try {
            await handle.client.close();
          } catch {}
        }
      }
    })();

    try {
      return await this.inFlightListTools;
    } finally {
      this.inFlightListTools = null;
    }
  }

  async listTools(): Promise<McpToolDefinition[]> {
    return this.fetchAndCacheTools(async () => {
      const client = this.createConnectedClientHandle();
      try {
        await client.connect();
        return { client, owned: true };
      } catch (err) {
        try {
          await client.close();
        } catch {}
        throw err;
      }
    });
  }

  private async executeToolCall(
    client: McpTransportClientLike,
    name: string,
    args: Record<string, any>,
    startTime: number
  ): Promise<McpToolCallResult> {
    const result = await client.callTool({ name, arguments: args });

    const latencyMs = Date.now() - startTime;
    const isError = Boolean(result.isError);

    let textOutput = '';
    if (Array.isArray(result.content)) {
      textOutput = result.content
        .map((c: any) => (c.type === 'text' ? c.text : JSON.stringify(c)))
        .join('\n');
    }

    // Detect PENDING_APPROVAL HITL envelope from either nested parsed.ticket or normalized flat payloads.
    // Never interpret failed tool responses (isError=true) as HITL pending approvals.
    let normalizedError = isError;
    let isHitlPending = false;
    let hitlEnvelope: HitlPendingEnvelope | undefined;

    if (!normalizedError) {
      const parsedResult = parseHitlToolResponse(name, textOutput);
      if (parsedResult.malformedHitl) {
        normalizedError = true;
      } else if (parsedResult.envelope) {
        isHitlPending = true;
        hitlEnvelope = parsedResult.envelope;
        logger.info(`HITL ticket staged via tool [${name}]: ${hitlEnvelope.ticketReferenceId}`, {
          toolName: name,
          toolStatus: 'SUCCESS',
          ticketReferenceId: hitlEnvelope.ticketReferenceId,
          latencyMs,
        });
      }
    }

    if (!isHitlPending) {
      logger.info(`MCP tool [${name}] completed`, {
        toolName: name,
        toolStatus: normalizedError ? 'ERROR' : 'SUCCESS',
        latencyMs,
      });
    }

    return {
      isError: normalizedError,
      content: textOutput,
      isHitlPending,
      hitlEnvelope,
      raw: result,
    };
  }

  async callTool(name: string, args: Record<string, any>): Promise<McpToolCallResult> {
    const client = this.createConnectedClientHandle();
    const startTime = Date.now();
    logger.info(`Invoking MCP tool [${name}]`, { toolName: name, toolStatus: 'STARTED' });

    try {
      await client.connect();
      return await this.executeToolCall(client, name, args, startTime);
    } catch (err: any) {
      const latencyMs = Date.now() - startTime;
      logger.error(`MCP tool [${name}] execution error: ${err.message}`, {
        toolName: name,
        toolStatus: 'ERROR',
        latencyMs,
      });
      return {
        isError: true,
        content: `Tool execution failed: ${err.message}`,
        raw: err,
      };
    } finally {
      try {
        await client.close();
      } catch {}
    }
  }

  /**
   * Executes a single chat turn using one isolated, turn-scoped MCP client session bound
   * strictly to the caller's AsyncLocalStorage identity. Never shares sessions across users
   * or concurrent requests, and always closes the session in finally.
   */
  async withSession<T>(fn: (scopedClient: IMcpClient) => Promise<T>): Promise<T> {
    const startAuth = getAuthContext();
    const boundToken = startAuth?.rawToken ?? null;
    const boundCorrelationId = startAuth?.correlationId;

    let sessionClient: McpTransportClientLike | null = null;
    let connectPromise: Promise<McpTransportClientLike> | null = null;

    const assertCallerIsolation = (): void => {
      const currentToken = getAuthContext()?.rawToken ?? null;
      if (currentToken !== boundToken) {
        throw new Error('AsyncLocalStorage identity mismatch prevented cross-user MCP session reuse.');
      }
    };

    const getOrConnectSessionClient = async (): Promise<McpTransportClientLike> => {
      assertCallerIsolation();
      if (sessionClient) {
        return sessionClient;
      }
      if (!connectPromise) {
        connectPromise = (async () => {
          const client = this.createConnectedClientHandle(boundToken, boundCorrelationId);
          try {
            await client.connect();
            sessionClient = client;
            return client;
          } catch (err) {
            try {
              await client.close();
            } catch {}
            connectPromise = null;
            throw err;
          }
        })();
      }
      return connectPromise;
    };

    const scopedClient: IMcpClient = {
      listTools: () =>
        this.fetchAndCacheTools(async () => {
          const client = await getOrConnectSessionClient();
          return { client, owned: false };
        }),
      callTool: async (name: string, args: Record<string, any>): Promise<McpToolCallResult> => {
        const startTime = Date.now();
        logger.info(`Invoking MCP tool [${name}]`, { toolName: name, toolStatus: 'STARTED' });
        try {
          const client = await getOrConnectSessionClient();
          return await this.executeToolCall(client, name, args, startTime);
        } catch (err: any) {
          const latencyMs = Date.now() - startTime;
          logger.error(`MCP tool [${name}] execution error: ${err.message}`, {
            toolName: name,
            toolStatus: 'ERROR',
            latencyMs,
          });
          return {
            isError: true,
            content: `Tool execution failed: ${err.message}`,
            raw: err,
          };
        }
      },
      getCurrentUserProfile: () => this.fetchCurrentUserProfile(scopedClient, boundToken),
    };

    try {
      return await fn(scopedClient);
    } finally {
      const toClose = sessionClient as McpTransportClientLike | null;
      sessionClient = null;
      connectPromise = null;
      if (toClose) {
        try {
          await toClose.close();
        } catch {}
      }
    }
  }

  private async fetchCurrentUserProfile(
    clientToUse: IMcpClient,
    expectedToken?: string | null
  ): Promise<UserProfileContext | null> {
    const authCtx = getAuthContext();
    const activeToken = expectedToken !== undefined ? expectedToken : (authCtx?.rawToken ?? null);
    if (!activeToken) {
      return null;
    }

    try {
      const result = await clientToUse.callTool('get_current_user_profile', {});
      if (result.isError || !result.content) {
        return null;
      }
      const data = JSON.parse(result.content);
      return {
        userId: data.id || data.userId,
        username: data.username,
        email: data.email,
        roles: Array.isArray(data.roles) ? data.roles : [],
        hospitalReferenceId: data.hospitalReferenceId || null,
        doctorReferenceId: data.doctorReferenceId || null,
      };
    } catch {
      return null;
    }
  }

  async getCurrentUserProfile(): Promise<UserProfileContext | null> {
    return this.fetchCurrentUserProfile(this);
  }
}

export interface ParsedHitlToolResult {
  envelope?: HitlPendingEnvelope;
  malformedHitl: boolean;
}

/**
 * Safely parses a JSON tool response from MCP to detect HITL staging envelopes.
 * Supports both nested (`{ status: 'PENDING_APPROVAL', ticket: { ticketReferenceId, ... } }`)
 * and normalized flat envelopes while rejecting malformed PENDING_APPROVAL payloads.
 */
export function parseHitlToolResponse(toolName: string, textOutput: string): ParsedHitlToolResult {
  if (!textOutput || !textOutput.trim()) {
    return { malformedHitl: false };
  }

  let parsed: any;
  try {
    parsed = JSON.parse(textOutput);
  } catch {
    return { malformedHitl: false };
  }

  if (!parsed || typeof parsed !== 'object' || parsed.status !== 'PENDING_APPROVAL') {
    return { malformedHitl: false };
  }

  const ticketObj =
    parsed.ticket && typeof parsed.ticket === 'object' && !Array.isArray(parsed.ticket)
      ? parsed.ticket
      : parsed;

  const ticketReferenceId =
    typeof ticketObj.ticketReferenceId === 'string' && ticketObj.ticketReferenceId.trim().length > 0
      ? ticketObj.ticketReferenceId.trim()
      : '';

  if (!ticketReferenceId) {
    return { malformedHitl: true };
  }

  const requiresRole =
    typeof ticketObj.requiredRole === 'string'
      ? ticketObj.requiredRole
      : typeof ticketObj.requiresRole === 'string'
        ? ticketObj.requiresRole
        : typeof parsed.requiredRole === 'string'
          ? parsed.requiredRole
          : typeof parsed.requiresRole === 'string'
            ? parsed.requiresRole
            : '';

  const envelope: HitlPendingEnvelope = {
    status: 'PENDING_APPROVAL',
    message:
      typeof parsed.message === 'string' && parsed.message.trim().length > 0
        ? parsed.message
        : 'Human approval required before execution. A pending ticket has been staged.',
    ticketReferenceId,
    toolName: String(ticketObj.toolName || parsed.toolName || toolName),
    targetType: String(ticketObj.targetType || parsed.targetType || ''),
    targetId: String(ticketObj.targetId || parsed.targetId || ''),
    requiresRole,
    expiresAt: String(ticketObj.expiresAt || parsed.expiresAt || ''),
    correlationId:
      typeof ticketObj.correlationId === 'string'
        ? ticketObj.correlationId
        : typeof parsed.correlationId === 'string'
          ? parsed.correlationId
          : undefined,
    ...(parsed.ticket ? { ticket: parsed.ticket } : {}),
  };

  return { envelope, malformedHitl: false };
}
