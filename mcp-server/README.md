# HaemaLink MCP Server (Production Hardening & Verification - Phase 5.2 Stage 3)

Standalone **Model Context Protocol (MCP)** service providing read-only tools for the HaemaLink Blood Dispatch & Transfusion Platform.

---

## 1. Architectural Overview & Security Invariants

The HaemaLink MCP server acts as an intelligent, schema-validated tool gateway between Agentic AI clients and the Spring Boot 4.2.0 backend:

```
React Frontend / AI Client
          │
          │ 1. Streamable HTTP + Authorization: Bearer <userJWT>
          ▼
HaemaLink MCP Server (Port 8081)
          │  - Transport: Official StreamableHTTPServerTransport (/mcp)
          │  - Origin & Host validation (Cross-Origin and DNS rebinding protection)
          │  - Ingress Bearer Token extraction & AsyncLocalStorage request isolation
          │  - Distributed rate limiting (Redis required in prod; in-memory dev fallback)
          │  - Trusted user identity resolution via GET /api/auth/me (max 60s cache TTL)
          │  - ZERO possession of HAEMALINK_JWT_SECRET
          │  - Strict Zod parameter schema validation
          │
          │ 2. HTTP REST + Forwarded Bearer <userJWT> unmodified
          ▼
Spring Boot REST API (Port 8080)
          │  - Authoritative JWT signature & expiration validation
          │  - Spring Security Role-Based Access Control (RBAC)
          │  - Audit log operator attribution via UserPrincipal
          ▼
MySQL Database (haemalink)
```

### Critical Security Boundaries
1. **Zero Secret Possession:** The MCP server **never** possesses `HAEMALINK_JWT_SECRET`. It does not sign, create, or locally verify JWT signatures.
2. **Transparent JWT Forwarding:** The user's original Bearer JWT is forwarded unmodified to Spring Boot.
3. **Backend-Enforced Authorization:** Spring Boot authoritatively enforces all permissions (`ROLE_ADMIN`, `ROLE_HOSPITAL`, `ROLE_DOCTOR`, `ROLE_DONOR`). Cached identities in MCP are used **strictly for rate-limiting bucket indexing**, never for authorization decisions.
4. **Mandatory Redis in Production:** Production environments strictly require Redis (`USE_REDIS=true`). The server fails startup if Redis is unavailable or disabled in production. In-memory rate limiting is restricted to development and testing (`ALLOW_MEMORY_RATE_LIMITER=true`).
5. **Zero Direct DB Access:** The MCP server has no database drivers or credentials; it communicates strictly via validated Spring Boot REST APIs.
6. **No Mutation Tools in Stage 1-3:** Strictly read-only tools are exposed. All mutations, status transitions, biohazard discards, stock adjustments, and clinical approvals are prohibited until Phase 5.3 HITL implementation.
7. **No PII Disclosure:** Public tools strip personal contact details (email, phone, medical notes, patient names, internal IDs).

---

## 2. Environment Variables & Configuration

| Variable | Default Value | Description | Production Requirement |
| :--- | :--- | :--- | :--- |
| `MCP_PORT` / `PORT` | `8081` | Port on which the Streamable HTTP transport listens. | Required |
| `MCP_HOST` / `HOST` | `127.0.0.1` | Network interface to bind to. **Strictly defaults to loopback `127.0.0.1`** to prevent unauthorized network exposure. | Required |
| `MCP_ALLOW_EXTERNAL_BINDING` | `false` | Explicit authorization toggle to permit binding to external or wildcard interfaces (`0.0.0.0`, `::`, or external IP). If set to `false`, binding to a non-loopback IP fails fast with a fatal configuration error. | Required only if binding externally (e.g. containers) |
| `HAEMALINK_BACKEND_URL` / `BACKEND_URL` | `http://localhost:8080/api` | Base URL of the Spring Boot REST backend. | Required |
| `MCP_REQUEST_TIMEOUT_MS` / `BACKEND_TIMEOUT_MS` | `10000` | HTTP request timeout to Spring Boot in milliseconds (504 on timeout). | Required |
| `MCP_MAX_RESPONSE_SIZE_BYTES` / `MAX_RESPONSE_BYTES` | `2097152` | Maximum allowable response payload size from backend (2 MB). | Required |
| `USE_REDIS` | `true` in prod / `false` in dev | Whether to use distributed Redis rate limiting. | **Mandatory `true` in production** |
| `REDIS_URL` | `redis://localhost:6379` | Connection string for the Redis instance / cluster. | Required if `USE_REDIS=true` |
| `ALLOW_MEMORY_RATE_LIMITER` | `false` | Explicit toggle to permit in-memory rate limiting fallback. | **Forbidden in production** (fails fast) |
| `MCP_ALLOWED_ORIGINS` / `ALLOWED_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Comma-delimited list of permitted CORS web origins. | Must match deployment frontend URL(s) |
| `MCP_ALLOWED_HOSTS` / `ALLOWED_HOSTS` | `localhost:8081,127.0.0.1:8081` | Comma-delimited list of permitted HTTP Host headers (DNS rebinding protection). | Must match reverse-proxy host/domain |
| `MCP_IDENTITY_CACHE_TTL_SEC` / `IDENTITY_CACHE_TTL_SECONDS` | `60` | Identity cache TTL for rate-limiting key resolution (max 60 seconds). | Required |
| `MCP_LOG_LEVEL` / `LOG_LEVEL` | `info` | Logging verbosity (`debug`, `info`, `warn`, `error`). Logs auto-redact tokens. | Recommended: `info` |

---

## 3. Redis Rate Limiting & Failure Handling

### Atomic Lua Sliding-Window Execution
Distributed rate limiting in `RedisRateLimiter.ts` executes a single atomic Lua script (`eval`) directly on the Redis server:
```lua
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local clearBefore = now - window
redis.call('zremrangebyscore', key, 0, clearBefore)
local currentRequests = redis.call('zcard', key)
if currentRequests < limit then
    redis.call('zadd', key, now, ARGV[4])
    redis.call('pexpire', key, window)
    return {1, limit - currentRequests - 1, 0}
else
    local oldest = redis.call('zrange', key, 0, 0, 'WITHSCORES')
    local retryAfter = 0
    if #oldest > 0 then
        retryAfter = math.max(0, math.floor(tonumber(oldest[2]) + window - now))
    end
    return {0, 0, retryAfter}
end
```
- **Atomicity:** Zero race conditions or counter over-allocation under high concurrent load (tested with 50 simultaneous parallel requests).
- **Fail-Closed Policy:** If Redis drops offline during operation, `RedisRateLimiter` catches connection errors (`ECONNREFUSED`, `CLUSTERDOWN`, socket timeouts) and safely defaults to `{ allowed: false, remaining: 0, retryAfterMs: 5000 }`.
- **Fail-Fast Production Startup:** If `NODE_ENV=production` and Redis is unreachable or misconfigured, `assertProductionRedisConfig()` terminates the process immediately. Silent in-memory fallback is strictly blocked.
- **Local Development Note:** If running locally on Windows without a Redis daemon installed, set `USE_REDIS=false` and `ALLOW_MEMORY_RATE_LIMITER=true` (or run in `NODE_ENV=development`).

---

## 4. System Startup Order & Local Execution

To run the complete HaemaLink ecosystem locally:

### Step 1: Database (MySQL)
Ensure MySQL is running on `127.0.0.1:3306` with database `haemalink`.

### Step 2: Spring Boot Backend (Port 8080)
Open PowerShell:
```powershell
cd backend
$env:SPRING_DATASOURCE_PASSWORD = "your_mysql_password"
.\mvnw.cmd spring-boot:run
```
Verify: `Invoke-RestMethod http://localhost:8080/api/health` returns `{"status":"HaemaLink backend is running"}`.

### Step 3: Redis-Compatible Server (Port 6379)
For Windows environments, run a real Redis-compatible server safely in user-space without UAC elevation:

#### Option A: Portable Standalone Redis for Windows (Simplest & Safest)
Download and extract portable Redis (`Redis-x64-5.0.14.1`) to local AppData:
```powershell
$destDir = "$env:LOCALAPPDATA\Redis"
New-Item -ItemType Directory -Force -Path $destDir | Out-Null
$zipPath = Join-Path $destDir 'redis.zip'
Invoke-WebRequest -Uri 'https://github.com/tporadowski/redis/releases/download/v5.0.14.1/Redis-x64-5.0.14.1.zip' -OutFile $zipPath
Expand-Archive -Path $zipPath -DestinationPath $destDir -Force

# Start Redis server daemon:
& "$destDir\redis-server.exe" "$destDir\redis.windows.conf"

# Verify connection in another terminal:
& "$destDir\redis-cli.exe" ping
# Output: PONG
```

#### Option B: Memurai Developer Edition
```powershell
winget install Memurai.MemuraiDeveloper --accept-source-agreements --accept-package-agreements
memurai-cli.exe ping
```

#### Option C: Docker Container
```powershell
docker run -d --name haemalink-redis -p 6379:6379 redis:alpine
docker exec -it haemalink-redis redis-cli ping
```

### Step 4: HaemaLink MCP Server (Port 8081)
Open PowerShell:
```powershell
cd mcp-server
npm.cmd install
npm.cmd run build

# Production mode (requires running Redis on 6379):
npm.cmd start

# Development mode (in-memory rate limiter enabled for local dev):
$env:USE_REDIS = "false"
$env:ALLOW_MEMORY_RATE_LIMITER = "true"
npm.cmd run dev
```
Verify: `Invoke-RestMethod http://localhost:8081/mcp/health` returns `{"status":"UP","service":"haemalink-mcp-server"}`.

### Step 5: Frontend (Port 5173)
```powershell
cd frontend
npm.cmd run dev
```

---

## 5. Reverse-Proxy & HTTPS Deployment Guidelines

When deploying the MCP server to production environments:
1. **Network Binding & Loopback Default:**
   - The MCP server strictly defaults to binding on loopback `127.0.0.1:8081` so it is **never directly exposed to external networks or the public internet**.
   - Direct exposure of unencrypted HTTP endpoints introduces critical security risks: plaintext transmission of user JWTs, vulnerability to network sniffing, and lack of client TLS termination.
   - External binding (`0.0.0.0` or external network interfaces) is **prohibited by default** and will immediately abort startup. If external binding is strictly required (for example, inside Docker or Kubernetes containers where the loopback interface cannot receive traffic forwarded from an ingress proxy), set both:
     ```env
     MCP_HOST=0.0.0.0
     MCP_ALLOW_EXTERNAL_BINDING=true
     ```
     When enabled, the server logs a `SECURITY WARNING`. Ensure container network policies or cloud security groups restrict ingress exclusively to the reverse proxy.
2. **Reverse Proxy & TLS Termination:**
   - Terminate TLS/HTTPS at a hardened reverse proxy (e.g., Nginx, Caddy, AWS ALB, Cloudflare).
   - In standard single-host or VM deployments, the reverse proxy listens publicly on port `443` and proxies traffic locally to `http://127.0.0.1:8081/mcp`.
3. **SSE Long-Lived Connection Support:** The official `StreamableHTTPServerTransport` maintains server-sent event (SSE) streams for client sessions. Ensure proxy buffering is disabled and keep-alive timeouts are sufficiently high:
   ```nginx
   location /mcp {
       proxy_pass http://127.0.0.1:8081/mcp;
       proxy_http_version 1.1;
       proxy_set_header Connection "";
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_buffering off;
       proxy_cache off;
       proxy_read_timeout 3600s;
       proxy_send_timeout 3600s;
   }
   ```
4. **DNS Rebinding Protection:** Set `ALLOWED_HOSTS` to the exact public hostname(s) of your application (e.g., `mcp.haemalink.org,api.haemalink.org`). Any requests arriving with spoofed or untrusted `Host` headers are rejected with `403 Forbidden`.
5. **CORS Isolation:** Set `ALLOWED_ORIGINS` to the exact web origin(s) of your user portal (e.g., `https://app.haemalink.org`). Cross-origin requests from unauthorized origins are rejected with `403 Forbidden`.

---

## 6. Secret Management & Log Sanitization

1. **Zero Secret Footprint:**
   - The MCP server has **no access** to `HAEMALINK_JWT_SECRET`, database passwords, or private encryption keys.
   - User tokens are forwarded as received in the `Authorization: Bearer <token>` header.
2. **Deterministic Token Hashing:**
   - Tokens are indexed for rate limiting and session ownership strictly via deterministic SHA-256 hashes (`hashToken()`). Raw tokens are never logged or stored as map keys.
3. **Log Sanitization:**
   - The custom logger in `logger.ts` intercepts all output and automatically redacts:
     - `Authorization: Bearer [REDACTED]`
     - Standalone JWT pattern strings `eyJ...` -> `[REDACTED_JWT]`
     - Passwords and raw refresh token fields in JSON strings: `"[REDACTED_SECRET]"`

---

## 7. Initial Read-Only Tool Catalog

### 7.1 Public Tools (Unauthenticated) & Verified Public Data Contracts

| Tool Name | Exact Backend Route & Method | Parameters | Safe Public Whitelisted Fields | Excluded / Stripped Sensitive Fields |
| :--- | :--- | :--- | :--- | :--- |
| `get_system_health` | `GET /api/health` | None | `status` | Stack traces, server internals |
| `get_public_dashboard_stats` | `GET /api/dashboard/stats` | None | `totalDonors`, `totalRequests`, `totalHospitals`, `eligibleDonors`, `pendingVerificationDonors`, `fulfilledRequests`, `criticalRequests` | Donor/patient identities, database keys |
| `get_approved_hospitals` | `GET /api/hospitals` | None | `hospitalReferenceId`, `hospitalName`, `address`, `city`, `hospitalType`, `bloodBankAvailable`, `status` | `contactPerson`, `phone`, `email`, `id`, `userId`, `regNumber`, `reviewedAt`, `reviewerNotes` |
| `get_public_requests` | `GET /api/requests` | `status?`, `bloodGroup?`, `city?` | `ticketId`, `bloodGroup`, `unitsRequired`, `hospitalName`, `city`, `location`, `requiredDate`, `priority`, `status`, `createdAt` | `patientName`, `contactNumber`, `email`, `phone`, `notes`, `id`, `actorUserId`, `hospitalId` |
| `get_public_inventory_summary` | `GET /api/inventory/public-summary` | None | `totalUnits`, `stockByGroup`, `stockByComponent` | Any individual hospital, donor, or patient record |
| `get_hospital_public_inventory`| `GET /api/inventory/hospitals/{hospitalReferenceId}` | `hospitalReferenceId` | `inventoryReferenceId`, `hospitalReferenceId`, `hospitalName`, `hospitalCity`, `bloodGroup`, `componentType`, `componentDisplayName`, `availableUnits`, `collectionDate`, `expiryDate`, `status`, `statusDescription`, `isExpired`, `isExpiringSoon`, `daysUntilExpiry` | `storageLocation` (physical freezer/shelf details), `operatorName`, `actorUserId`, `donorId`, `patientName` |
| `check_blood_compatibility` | *In-Memory Logic* | `bloodGroup`, `component` | `bloodGroup`, `component`, `canDonateTo`, `canReceiveFrom`, `isUniversalDonor`, `isUniversalRecipient`, `clinicalNotes`, `clinicalDecisionDisclaimer` | User/patient inputs (strictly stateless reference logic) |

### 7.2 Authenticated Read-Only Tools

| Tool Name | Required Authority | Exact Backend Route & Method | Controller Reference |
| :--- | :--- | :--- | :--- |
| `get_donor_profile` | `ROLE_DONOR` | `GET /api/donor/profile` | `DonorPortalController.getProfile(...)` |
| `get_donor_matching_requests` | `ROLE_DONOR` | `GET /api/donor/requests` | `DonorPortalController.getRelevantRequests(...)` |
| `get_hospital_profile` | `ROLE_HOSPITAL` | `GET /api/hospital/profile` | `HospitalPortalController.getProfile(...)` |
| `get_hospital_inventory` | `ROLE_HOSPITAL` | `GET /api/hospital/inventory` | `HospitalPortalController.getInventory(...)` |
| `get_hospital_inventory_summary`| `ROLE_HOSPITAL`| `GET /api/hospital/inventory/summary` | `HospitalPortalController.getSummary(...)` |
| `get_hospital_requests` | `ROLE_HOSPITAL` | `GET /api/hospital/requests` | `HospitalPortalController.getAssignedRequests(...)` |
| `get_hospital_activity` | `ROLE_HOSPITAL` | `GET /api/hospital/activity` | `HospitalPortalController.getActivity(...)` |
| `get_doctor_profile` | `ROLE_DOCTOR` | `GET /api/doctors/profile` | `DoctorController.getDoctorProfile(...)` |
| `get_doctor_verification_queue`| `ROLE_DOCTOR` | `GET /api/doctors/verification-queue` | `DoctorController.getVerificationQueue(...)` |
| `get_admin_dashboard_stats` | `ROLE_ADMIN` | `GET /api/admin/dashboard/stats` | `AdminDashboardController.getStats()` |
| `get_admin_analytics_summary` | `ROLE_ADMIN` | `GET /api/admin/analytics/summary` | `AdminAnalyticsController.getSummary(...)` |
| `get_admin_analytics_donors` | `ROLE_ADMIN` | `GET /api/admin/analytics/donors` | `AdminAnalyticsController.getDonorAnalytics(...)` |
| `get_admin_analytics_requests` | `ROLE_ADMIN` | `GET /api/admin/analytics/requests` | `AdminAnalyticsController.getRequestAnalytics(...)` |
| `get_admin_analytics_hospitals`| `ROLE_ADMIN` | `GET /api/admin/analytics/hospitals` | `AdminAnalyticsController.getHospitalAnalytics(...)` |
| `get_admin_analytics_doctors` | `ROLE_ADMIN` | `GET /api/admin/analytics/doctors` | `AdminAnalyticsController.getDoctorAnalytics(...)` |
| `get_admin_inventory_alerts` | `ROLE_ADMIN` | `GET /api/admin/inventory/alerts/low-stock`<br>`GET /api/admin/inventory/alerts/expiry` | `AdminBloodInventoryController.getLowStockAlerts(...)`<br>`AdminBloodInventoryController.getExpiryAlerts(...)` |
| `get_admin_audit_logs` | `ROLE_ADMIN` | `GET /api/admin/audit-logs`<br>`GET /api/admin/audit-logs/target` | `AdminAuditLogController.getAuditLogs(...)`<br>`AdminAuditLogController.getLogsByTarget(...)` |

---

## 8. Verification & Test Suite

The test suite covers unit, security, concurrency, bounded response, privacy, real Redis integration, and transport behavior using Node's native test runner (`node:test`):

```bash
cd mcp-server
npm.cmd test
```

### Complete Test Results: **99 Tests Passing across 29 Test Suites (100% Pass Rate)**

#### A. Real Redis Integration Tests (`test/real_redis_integration.test.ts` — 7 Tests, Real Redis `127.0.0.1:6379`)
1. **Real Redis PING/PONG Connection:** Connects directly to the live Redis instance on `127.0.0.1:6379` via `RedisRateLimiter.verifyConnection()`, validating `PONG` response.
2. **Real Redis Atomic Sliding-Window Lua Execution:** Executes `REDIS_SLIDING_WINDOW_LUA` in real Redis, enforcing atomic consumption, remaining quota decrements, and calculated `retryAfterMs`.
3. **50 Concurrent Requests at Limit:** Dispatches 50 simultaneous parallel requests against real Redis; verifies that exactly the limit (12) are allowed, 38 are blocked, and `ZCARD` in real Redis matches the limit exactly with zero race conditions.
4. **Sliding-Window Expiry & Pruning:** Verifies that real Redis automatically prunes expired timestamps via `ZREMRANGEBYSCORE` after the time window elapses, allowing fresh requests.
5. **Real Redis Identity Caching:** Stores and retrieves verified user identities via `RedisIdentityCache`, validating JSON serialization and positive Redis TTL expiration.
6. **Fail-Closed on Connection Failure:** Verifies that attempting to connect to an unreachable/offline Redis endpoint fails closed gracefully (`allowed: false`, `remaining: 0`).
7. **Production Configuration Validation:** Verifies that `loadConfig()` succeeds when `NODE_ENV=production` and `USE_REDIS=true` with a live Redis instance.

#### B. Mock & Unit Redis Tests (`test/redis_and_isolation.test.ts` — 7 Tests, In-Memory Mock)
1. **Lua Script Invariant:** Verifies syntax and inclusion of `ZREMRANGEBYSCORE`, `ZCARD`, conditional `ZADD`, and `PEXPIRE`.
2. **In-Memory Lua Simulation:** Evaluates sliding window quota decrements in pure memory mock.
3. **Mock Expiry:** Evaluates timestamp expiry simulation.
4. **Mock Concurrency:** Evaluates 50 parallel requests against mock store.
5. **Simulated Cluster Failure:** Tests fail-closed behavior upon simulated `CLUSTERDOWN` error.
6. **Production Startup Rejection:** Tests that `createRateLimiter` throws when Redis is disabled in production.
7. **Dev/Test In-Memory Toggle:** Verifies in-memory fallback is allowed only with explicit flag.

#### C. Network Binding & Configuration Security Tests (`test/config.test.ts` — 5 Tests)
1. **Loopback Address Recognition:** Correctly distinguishes loopback addresses (`127.0.0.1`, `localhost`, `::1`) from external/wildcard addresses (`0.0.0.0`, `::`, public IPs).
2. **Default Loopback Binding:** Verifies that when no host is specified in the environment, the server strictly defaults to `127.0.0.1`.
3. **External Binding Rejection:** Asserts that configuring `MCP_HOST=0.0.0.0` without `MCP_ALLOW_EXTERNAL_BINDING=true` immediately throws a fatal configuration error.
4. **Explicit External Binding Authorization:** Verifies that configuring `MCP_ALLOW_EXTERNAL_BINDING=true` permits external interfaces when explicitly intended (e.g., containerized ingress).
5. **Permitted Loopback Configurations:** Validates explicit loopback host declarations succeed without requiring external override flags.

#### D. Stage 3 Production Hardening Suite (`test/stage3_production_hardening.test.ts` — 12 Tests)
1. **Live Redis Connection & Verification:** Detects live Redis instance and executes live rate limit / cache checks.
2. **Streamable HTTP Session Lifecycle:** Full end-to-end `POST` initialize, `GET` SSE stream, and `DELETE` session termination.
3. **Cross-User Session Anti-Hijacking:** Enforces session ownership binding; blocks cross-user session access and anonymous access with `403 Forbidden`.
4. **DNS Rebinding & Origin Protection:** Rejects untrusted `Host` and `Origin` headers with `403 Forbidden`.
5. **Auth Forwarding & RBAC Propagation:** Verifies unaltered JWT forwarding, 401/403 propagation, and non-reliance on identity cache for authorization.
6. **Public Data Privacy Regression:** Verifies strict removal of all patient PII, phone, email, notes, internal IDs, and reviewer notes across all 7 public tools.
7. **Authenticated Tools Empty States & Bounded Responses:** Verifies DTO contracts, empty list handling, 504 timeouts, and 502 payload size limits.

#### E. Core Unit, Auth, Security, and Tool Suites (68 Tests)
- `test/auth.test.ts` (7 tests): JWT forwarding, Bearer extraction, deterministic hashing, `/api/auth/me` introspection.
- `test/ratelimit.test.ts` (4 tests): In-memory limiter sliding window and key isolation, backend timeouts (504), service offline (503).
- `test/security.test.ts` (4 tests): Log sanitization of JWTs, passwords, refresh tokens, and Bearer headers.
- `test/stage2_tools.test.ts` (25 tests): Integration verification of all 24 read-only tools against backend endpoints.
- `test/tools.test.ts` (6 tests): Tool catalog registry, blood compatibility engine, Zod input validation schemas.
- `test/transport.test.ts` (7 tests): Default `127.0.0.1` loopback socket binding, health probe `/mcp/health`, CORS Origin headers, untrusted Origin/Host blocking, session ownership.
- `test/redis_and_isolation.test.ts` (1 test): AsyncLocalStorage request isolation across 50 parallel asynchronous execution contexts.
