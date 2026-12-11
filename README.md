# HaemaLink — Intelligent Clinical Blood Bank & Emergency Matching Platform

HaemaLink is a high-reliability, security-hardened clinical blood management platform. It integrates automated blood matching, multi-facility blood bank inventory governance, doctor clinical verification, human-in-the-loop (HITL) administrative controls, and an agentic AI assistant.

---

## 1. System Architecture

```
                       ┌───────────────────────────────┐
                       │   React Frontend (Port 5173)  │
                       │    Vite 8 + React 19 Client   │
                       └───────────────┬───────────────┘
                                       │ POST /api/agent/chat (SSE Stream)
                                       │ Authorization: Bearer <in-memory JWT>
                                       ▼
                       ┌───────────────────────────────┐
                       │  agent-service (Port 8082)    │
                       │  Node.js v26 LTS + TypeScript │
                       │  (AsyncLocalStorage Isolation)│
                       └───────┬───────────────┬───────┘
    Function Declarations &    │               │ Official MCP Client Protocol
      Streaming Text Deltas    │               │ Authorization: Bearer <JWT>
                               ▼               ▼
        ┌────────────────────────────┐   ┌───────────────────────────────┐
        │     Live LLM Providers     │   │   mcp-server (Port 8081)      │
        │ - GeminiLiveProvider (SSE) │   │ Streamable HTTP (/mcp) + Auth │
        │ - OpenAILiveProvider (SSE) │   │ Host/Origin & Session Guard   │
        │ - MockLLMProvider (Offline)│   └───────────────┬───────────────┘
        └────────────────────────────┘                   │ REST API Calls
                                                         │ Authorization: Bearer <JWT>
                                                         ▼
                                         ┌───────────────────────────────┐
                                         │  Spring Boot Backend:8080     │
                                         │  Spring Security 6 + BCrypt   │
                                         │  HitlConfirmationCoordinator  │
                                         └───────────────┬───────────────┘
                                                         │ JDBC / JPA (Flyway V10)
                                                         ▼
                                         ┌───────────────────────────────┐
                                         │     MySQL Database (3306)     │
                                         │      haemalink schema         │
                                         └───────────────────────────────┘
```

---

## 2. Prerequisites & Software Versions

- **Node.js**: `>= 20.0.0 LTS` (Tested on `v26.13.1`)
- **Java**: `21 LTS`
- **Database**: `MySQL 8.0+`
- **Cache / Distributed Locks**: `Redis 5.0+`
- **Maven**: Wrapped (`mvnw.cmd` / `./mvnw`)
- **Package Manager**: `npm` (Windows PowerShell: use `npm.cmd`)

---

## 3. Network Topology & Ports

| Service | Port | Host Binding | Health Endpoint | Description |
|---|---|---|---|---|
| **MySQL** | `3306` | `localhost` | `mysqladmin ping` | Authoritative relational database (`haemalink` schema) |
| **Redis** | `6379` | `127.0.0.1` | `redis-cli ping` | Distributed sliding-window rate limiting & memory cache |
| **Spring Boot Backend** | `8080` | `localhost` | `GET http://localhost:8080/api/health` | Authoritative business logic, auth, and HITL execution |
| **MCP Server** | `8081` | `127.0.0.1` | `GET http://127.0.0.1:8081/mcp/health` | Model Context Protocol tool gateway |
| **Agent Service** | `8082` | `127.0.0.1` | `GET http://127.0.0.1:8082/api/agent/health` | Agentic AI orchestration, SSE streaming, and tool policy |
| **React Frontend** | `5173` | `localhost` | HTTP 200 on `/` | Vite development server with proxy or production SPA |

---

## 4. Startup Sequence & Commands

Always start services in strict dependency order:

### Step 1: Start MySQL & Redis
Ensure MySQL service is running on port 3306 with database `haemalink`.
Start Redis server:
```powershell
redis-server.exe redis.windows.conf
```

### Step 2: Start Spring Boot Backend
```powershell
cd backend
$env:SPRING_DATASOURCE_PASSWORD = "<your-db-password>"
$env:HAEMALINK_JWT_SECRET = "<32-byte-secret-key>"
.\mvnw.cmd spring-boot:run
```

### Step 3: Start MCP Server
```powershell
cd mcp-server
npm.cmd start
```

### Step 4: Start Agent Service
```powershell
cd agent-service
$env:LLM_PROVIDER = "mock" # or "gemini" / "openai"
$env:LLM_API_KEY = "<your-api-key>" # if using live provider
npm.cmd start
```

### Step 5: Start React Frontend
```powershell
cd frontend
npm.cmd run dev
```

---

## 5. Environment Variables & Configuration

### Backend (`backend/`)
- `SPRING_DATASOURCE_URL`: JDBC URL (default: `jdbc:mysql://localhost:3306/haemalink`)
- `SPRING_DATASOURCE_USERNAME`: Database username (default: `root`)
- `SPRING_DATASOURCE_PASSWORD`: Database password
- `HAEMALINK_JWT_SECRET`: Minimum 32-byte secret key for signing access tokens
- `HAEMALINK_BOOTSTRAP_SECRET`: Mandatory secret key for initial Super Admin bootstrap
- `HAEMALINK_CORS_ALLOWED_ORIGINS`: Origin allowlist (default: `http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173`)
- `HAEMALINK_COOKIE_SECURE`: Flag for HttpOnly refresh cookie (default: `true`)

### MCP Server (`mcp-server/`)
- `MCP_PORT`: Port (default: `8081`)
- `MCP_HOST`: Loopback binding (default: `127.0.0.1`)
- `HAEMALINK_BACKEND_URL`: Spring Boot target URL (default: `http://localhost:8080/api`)
- `USE_REDIS`: Mandatory `true` in production (`false` allowed in development/test only)
- `REDIS_URL`: Redis connection string (default: `redis://127.0.0.1:6379`)

### Agent Service (`agent-service/`)
- `AGENT_PORT`: Port (default: `8082`)
- `AGENT_HOST`: Loopback binding (default: `127.0.0.1`)
- `MCP_SERVER_URL`: MCP Gateway URL (default: `http://127.0.0.1:8081/mcp`)
- `REDIS_URL`: Redis connection string (default: `redis://127.0.0.1:6379`)
- `LLM_PROVIDER`: `mock` (offline/CI), `gemini` (Google Generative AI), or `openai`
- `LLM_API_KEY`: API Key for live provider (required if `gemini` or `openai` is set)
- `LLM_MODEL`: Model identifier (e.g. `gemini-1.5-flash` or `gpt-4o-mini`)
- `LLM_TIMEOUT_MS`: Request timeout (default: `30000`)
- `AGENT_MAX_STEPS`: Max reasoning loop steps (default: `5`)
- `AGENT_MAX_TOOL_CALLS`: Max tool invocations per turn (default: `5`)

---

## 6. Security & Invariant Guarantees

1. **Zero Direct MySQL Connections from AI or MCP**: The MCP server and Agent Service contain zero database drivers. All database queries and updates flow through Spring Boot REST APIs.
2. **Authoritative Spring Security RBAC**: The LLM is never an authorization authority. Every tool request is checked by `ToolPolicy` and authoritative Spring Security roles (`ROLE_DONOR`, `ROLE_DOCTOR`, `ROLE_HOSPITAL`, `ROLE_ADMIN`).
3. **In-Memory JWT & Ephemeral Context**: Access tokens are held exclusively in React memory and request-scoped `AsyncLocalStorage` in the agent service. JWTs are never written to disk, never stored in Redis, never stored in browser storage, and never sent to external LLMs.
4. **Human-in-the-Loop (HITL) Absolute Stop**: Sensitive operations return `PENDING_APPROVAL`, halting the agent loop immediately. Staged tickets cannot be confirmed or cancelled by the agent service; human operators must confirm via Spring Boot endpoints with client idempotency keys.
5. **PII and Secret Redaction**: Donor phone and email addresses are masked by default and redacted before entering prompt context, memory, or log statements.

---

## 7. Verification & Test Metrics

HaemaLink is fully verified with a 100% test pass rate across all modules:

- **Frontend**: `npm.cmd test` $\rightarrow$ **26 / 26 PASS** (Production build compiles in ~440ms)
- **Agent Service**: `npm.cmd test` $\rightarrow$ **60 / 60 PASS** (TypeScript `tsc` compiles with 0 errors)
- **MCP Server**: `npm.cmd test` $\rightarrow$ **109 / 109 PASS** across 30 suites
- **Spring Boot Backend**: `.\mvnw.cmd test` $\rightarrow$ **291 / 291 PASS** (against real MySQL)
- **Database Schema**: Strictly frozen at Flyway **V10** (zero schema drift)
- **Total Automated Tests**: **486 / 486 PASS (100% success rate)**
