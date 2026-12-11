# HaemaLink Agent Service (Phase 6.5)

The `agent-service/` module provides the agentic orchestration layer for HaemaLink, operating as an autonomous assistant gateway between the React frontend and the HaemaLink MCP server.

```
React Frontend (Port 5173)
       │
       ▼  POST /api/agent/chat (SSE Stream, Authorization: Bearer <JWT>)
agent-service (Port 8082, Node.js + TypeScript)
       │
       ▼  JSON-RPC Streamable HTTP Transport (Authorization: Bearer <JWT>)
haemalink-mcp-server (Port 8081, Node.js + TypeScript)
       │
       ▼  REST API (Authorization: Bearer <JWT>)
Spring Boot Backend (Port 8080, Java 21)
       │
       ▼  JDBC / JPA (Flyway V10 Schema)
MySQL Database (Port 3306)
```

---

## Key Principles & Security Invariants

1. **Zero Direct MySQL Connections**: The agent service possesses zero database drivers (`mysql`, `mysql2`, `pg`, `prisma`, `typeorm`). All data access and mutations flow strictly through MCP tools.
2. **Authoritative Spring Security RBAC**: The Spring Boot backend remains the sole authority for authentication and permissions. User Bearer JWTs are treated as ephemeral request-scoped authentication context and forwarded unmodified to MCP.
3. **Zero JWT Persistence**: JWTs are never written to disk, never stored in Redis, never stored in conversation memory, never logged, and never included in LLM prompts.
4. **Controlled Bounded Orchestration Loop**: The agentic runtime executes a controlled loop up to `MAX_AGENT_STEPS = 5` and `MAX_TOOL_CALLS = 5` per turn. It supports multi-step reasoning (`user -> tool -> result -> tool -> result -> final answer`).
5. **Human-in-the-Loop (HITL) Circuit Breaker**: The agent service CAN stage operations by invoking MCP sensitive tools (receiving `PENDING_APPROVAL` envelopes), and CAN emit `hitl_pending` SSE events to the frontend. It CANNOT confirm tickets. Crucially, upon receiving a `PENDING_APPROVAL` response, the runtime enforces an **absolute stop condition**, immediately terminating the agentic loop and blocking any subsequent tool executions.
6. **Tool Policy & Argument Validation**: Role-based access control (`GUEST`, `ROLE_DONOR`, `ROLE_DOCTOR`, `ROLE_HOSPITAL`, `ROLE_ADMIN`) is evaluated before any tool call is dispatched (`TOOL_NOT_ALLOWED`). Arguments are validated against tool input schemas (`TOOL_ARGUMENT_VALIDATION_FAILED`).
7. **Repeated Tool Call Protection**: Consecutive identical tool calls with matching arguments are detected and halted (`REPEATED_TOOL_CALL`) to prevent infinite recursion.
8. **Result Truncation & Injection Resistance**: Tool results are sanitized and bounded (`MAX_TOOL_RESULT_LENGTH = 8000`). Prompt instructions are enclosed in rigid boundary tags (`<system_policy>`, `<user_input>`, `<tool_result>`), treating external tool results as untrusted data.
9. **PII and Secret Redaction**: All inputs, memory turns, and logs pass through automated sanitization pipelines redacting emails (`[PROTECTED_EMAIL]`), phone numbers (`[PROTECTED_PHONE]`), JWTs (`[REDACTED_JWT]`), and credentials.
10. **Isolated Request Context**: Request context (token, conversation ID, turn ID, correlation ID) is isolated using Node.js `AsyncLocalStorage`. Concurrent requests cannot leak tokens or state across async boundaries.

---

## API Endpoints

### 1. `POST /api/agent/chat`
* **Headers**:
  * `Authorization: Bearer <user-jwt>` (Optional for guests; mandatory for authenticated clinical queries)
  * `Content-Type: application/json`
  * `Accept: text/event-stream`
* **Body**:
  ```json
  {
    "message": "What is the current availability for O- whole blood?",
    "conversation_id": "conv-uuid-1234"
  }
  ```
* **Response**: Server-Sent Events (`text/event-stream`)
  * `message_start`: `{ "conversationId": "...", "turnId": "..." }`
  * `assistant_delta`: `{ "delta": "..." }`
  * `tool_start`: `{ "toolName": "...", "args": { ... } }`
  * `tool_result`: `{ "toolName": "...", "result": "...", "isError": false }`
  * `hitl_pending`: `{ "ticketReferenceId": "TKT-...", "toolName": "...", "targetType": "...", "targetId": "...", "requiresRole": "...", "expiresAt": "...", "message": "..." }`
  * `message_complete`: `{ "conversationId": "...", "turnId": "...", "finishReason": "stop" }`
  * `error`: `{ "code": "...", "message": "...", "retryable": false }`

### 2. `GET /health` or `GET /api/agent/health`
Returns `200 OK` with `{ "status": "UP", "service": "haemalink-agent-service", "version": "1.0.0" }`.

---

## Safety Limits & Guardrails

* **Reasoning Steps Limit**: Maximum **5 steps per turn** (`AGENT_MAX_STEPS`). Emits `AGENT_STEP_LIMIT` if exceeded.
* **Tool Call Limit**: Maximum **5 tool calls per turn** (`AGENT_MAX_TOOL_CALLS`). Emits `TOOL_LIMIT_EXCEEDED` if exceeded.
* **Tool Result Bound**: Maximum **8,000 characters** (`AGENT_MAX_TOOL_RESULT_LENGTH`). Truncated with safety notice.
* **Input Token Bound**: Maximum **16,000 tokens** (~64,000 characters). Oversized inputs reject with `INPUT_TOO_LARGE`.
* **Output Token Bound**: Maximum **2,048 generation tokens**.
* **Hard Request Timeout**: **30 seconds** timeout.
* **Rate Limiting**:
  * Authenticated: **15 requests / minute**.
  * Guest / Anonymous: **5 requests / minute**.
* **Conversation Memory**:
  * Maximum **10 turns** (20 messages).
  * **30-minute idle TTL** in Redis (or in-memory fallback).
  * Pre-storage redaction applied to all messages.

---

## LLM Providers & Configuration (Phase 6.5)

The agent service supports multiple LLM providers via the unified `ILlmProvider` interface and the strict factory `createLlmProvider(config)`:

1. **`mock`** (Default for testing & local development):
   - Fully deterministic simulated responses and tool execution flows.
   - Requires zero external credentials or network connectivity.
   - Used in automated unit, regression, and CI test suites.
2. **`gemini`** (Primary live provider — Google Gemini REST API):
   - Direct SSE streaming from `https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse`.
   - Passes API key strictly in the `x-goog-api-key` header (never in URL parameters).
   - Translates MCP tool definitions to Gemini `function_declarations` and handles structured `functionCall` turns.
3. **`openai`** (Generic OpenAI-compatible provider):
   - Direct SSE streaming from `/chat/completions` (default `https://api.openai.com/v1`).
   - Standard `Authorization: Bearer <API_KEY>` header.
   - Formats tools as OpenAI standard `tools: [{ type: "function", function: ... }]`.

### Fail-Fast Configuration & Credentials Isolation

- **Fail-Fast on Missing Credentials**: Selecting `gemini` or `openai` without configuring an API key (`LLM_API_KEY` / `GEMINI_API_KEY`) throws an immediate fatal error (`LLM_PROVIDER_ERROR`) upon initialization. The system **never silently falls back** to `mock` in production.
- **Strict Secret Protection**:
  - API keys are read strictly from process environment variables and never logged or serialized.
  - User Bearer JWTs are **never** forwarded to the LLM provider.
  - Passwords and sensitive PII are stripped prior to prompt compilation.
- **Provider Error & Timeout Mapping**:
  - External provider 401/403 responses map to typed `AUTHENTICATION_FAILED`.
  - Rate limiting (429) maps to typed `LLM_RATE_LIMITED` with `retryable: true`.
  - Upstream 5xx errors map to `LLM_PROVIDER_ERROR`.
  - Requests are bounded by a configurable `LLM_TIMEOUT_MS` (default 30,000ms), mapping to typed `LLM_TIMEOUT` via `AbortController`.

---

## Commands

From `agent-service/` directory (use `npm.cmd` on Windows):

* `npm.cmd install` — Install dependencies.
* `npm.cmd run build` — Compile TypeScript to `dist/`.
* `npm.cmd start` — Start HTTP server on `127.0.0.1:8082`.
* `npm.cmd run dev` — Start development mode with hot-reloading (`tsx watch`).
* `npm.cmd test` — Run automated test suite with Node's native test runner (`node:test`).

---

## Phase 6.3, 6.4 & 6.5 Status & Test Coverage

### Implemented in Phase 6.3:
* **Controlled Agentic Loop**: Multi-step tool execution loop (`user -> tool -> result -> tool -> result -> final answer`).
* **Tool Policy & Pre-Execution Authorization**: Enforces role access (`GUEST`, `ROLE_DONOR`, `ROLE_DOCTOR`, `ROLE_HOSPITAL`, `ROLE_ADMIN`) and schema argument validation.
* **Absolute HITL Stop Condition**: Terminates reasoning loop immediately upon receiving `PENDING_APPROVAL` and blocks subsequent autonomous mutations.
* **Loop Safety Guards**: Max 5 steps, max 5 tool calls, repeated identical tool call detection, oversized result bounding.
* **Security & Prompt Injection Defenses**: Strict XML/tag delimitation, untrusted tool output sanitization, concurrent request context isolation.

### Implemented in Phase 6.4:
* **React Frontend Integration**: Dedicated `AIAssistantPage.jsx` connected to `POST /api/agent/chat` using real-time SSE stream processing via `agentApi.js`.
* **In-Memory JWT Propagation**: User Bearer tokens forwarded from React memory (`getAccessToken()`) without localStorage/sessionStorage persistence.
* **Progressive Streaming & Activity Display**: Real-time token streaming (`assistant_delta`), sanitized clinical activity status indicators (`tool_start`), and completed tool result chips (`tool_result`).
* **Interactive HITL Approval Card**: `AgentHitlCard.jsx` renders live countdown and confirmation controls. Confirmations execute strictly through the Spring Boot backend (`POST /api/hitl/tickets/{id}/confirm`) with client idempotency keys. Zero agent confirmation endpoints or self-approvals.
* **Stream Control & Cancellation**: Clean `AbortController` cancellation ("Stop" button), persistent `conversation_id` session handling, and "New Chat" resets.

### Implemented in Phase 6.5:
* **Live LLM Provider Implementations**: Production-grade `GeminiLiveProvider` (direct REST SSE stream via `x-goog-api-key`) and `OpenAILiveProvider` (direct REST SSE stream via Bearer auth).
* **Deterministic Mock Provider Preservation**: Preserved `MockLLMProvider` for deterministic testing and local development without external credentials.
* **Unified Provider Abstraction & Factory**: Enhanced `createLlmProvider(config)` with fail-fast validation against missing credentials or unrecognized providers (zero silent fallbacks).
* **Secret & JWT Isolation**: Complete isolation of user JWTs, database access, and API keys from prompt payloads, memory turns, and log statements.
* **Typed Error Propagation**: Mapped upstream HTTP 401/403, 429, 5xx, and AbortController timeouts to typed `AgentError` codes (`LLM_TIMEOUT`, `LLM_RATE_LIMITED`, `AUTHENTICATION_FAILED`, `LLM_PROVIDER_ERROR`).
* **Automated Verification Suite**: 50 automated tests across 13 suites in `agent-service` passing with 100% success rate.

### Verified in Phase 7:
* **End-to-End Topology & Readiness**: Verified full system runtime: React (5173) -> Agent Service (8082) -> Live LLM -> ToolPolicy -> MCP (8081) -> Spring Boot (8080) -> MySQL (3306), with Redis (6379) and HITL.
* **Production Acceptance Tests**: Added comprehensive end-to-end integration suite (`phase7EndToEnd.test.ts`), covering live LLM invocation, public tool calls, authenticated tool calls, RBAC boundary enforcement, HITL stop conditions, idempotency, secret leakage immunity, and memory isolation.
* **Automated Verification Suite**: **60 / 60 tests PASS** across 14 suites in `agent-service` (100% success rate). TypeScript build compiles with 0 errors.
