import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { hashToken, runWithAuthContext } from '../auth/context.js';
import { logger } from '../utils/logger.js';

export async function runStdioTransport(createMcpServer: () => McpServer): Promise<void> {
  const mcpServer = createMcpServer();
  const transport = new StdioServerTransport();

  // In production CLI environments, credentials should be loaded from OS-backed credential stores
  // (Windows Credential Manager, macOS Keychain, Linux Secret Service).
  // HAEMALINK_AUTH_TOKEN is supported strictly for local development and headless automated testing.
  const rawToken = process.env.HAEMALINK_AUTH_TOKEN ? process.env.HAEMALINK_AUTH_TOKEN.trim() : null;
  const tokenHash = rawToken ? hashToken(rawToken) : null;

  if (rawToken) {
    logger.info(
      '[DEV ONLY] Starting MCP stdio transport in authenticated mode via HAEMALINK_AUTH_TOKEN. ' +
      'In production, prefer OS-backed secure credential storage.'
    );
  } else {
    logger.info(
      'Starting MCP stdio transport in guest unauthenticated mode. ' +
      'Only public read-only tools are accessible. Authenticated tools will return 401.'
    );
  }

  runWithAuthContext(
    {
      rawToken,
      tokenHash,
      clientIp: '127.0.0.1',
    },
    async () => {
      await mcpServer.connect(transport);
    }
  );
}
