# API Rate Limiter & Abuse Detection System
## Production Architecture Documentation

---

## Table of Contents
1. [System Overview](#system-overview)
2. [How Motia Replaces Traditional Stack](#how-motia-replaces-traditional-stack)
3. [API Endpoints](#api-endpoints)
4. [State Management](#state-management)
5. [Rate Limiting Logic](#rate-limiting-logic)
6. [Abuse Detection](#abuse-detection)
7. [Background Jobs](#background-jobs)
8. [Observability](#observability)
9. [Request Lifecycle](#request-lifecycle)
10. [Production Considerations](#production-considerations)

---

## System Overview

This is a production-ready SaaS backend that provides API rate limiting and abuse detection as a service. External client applications call this system using API keys to check if requests should be allowed or blocked.

### Key Features
- **API-key based authentication** (SaaS model)
- **Time-window rate limiting** (10 requests per 10 seconds)
- **Abuse detection** (automatic blocking after violations)
- **Auto-recovery** (automatic unblocking after cooldown)
- **Real-time observability** (structured logging and streaming)
- **Durable execution** (survives restarts and failures)

---

## How Motia Replaces Traditional Stack

### Traditional Backend Stack
```
┌─────────────────────────────────────────┐
│  Express/Fastify (HTTP server)          │
├─────────────────────────────────────────┤
│  Middleware (auth, validation, logging) │
├─────────────────────────────────────────┤
│  Redis (rate limiting, caching)         │
├─────────────────────────────────────────┤
│  PostgreSQL/MongoDB (persistent state)  │
├─────────────────────────────────────────┤
│  Bull/RabbitMQ (message queues)         │
├─────────────────────────────────────────┤
│  Cron jobs (scheduled tasks)            │
├─────────────────────────────────────────┤
│  APM tools (observability)              │
└─────────────────────────────────────────┘
```

### Motia Stack
```
┌─────────────────────────────────────────┐
│                                         │
│            Motia Runtime                │
│         (Single Primitive: Steps)       │
│                                         │
└─────────────────────────────────────────┘
```

### What Motia Replaces

| Traditional Component | Motia Equivalent | How |
|----------------------|------------------|-----|
| Express middleware | Motia Steps | Each API handler is a step with built-in validation |
| Redis rate limiter | Durable State | State persists across restarts, no external cache needed |
| Database queries | Durable State | Atomic state operations with ACID guarantees |
| Message queues | Background Steps | Async execution with automatic retries |
| Cron jobs | Scheduled Steps | Built-in scheduler with durable execution |
| APM/logging | Built-in Observability | Structured logs streamed in real-time |

---

## API Endpoints

### 1. POST /check
**Purpose**: Check if a request should be allowed or blocked

**Request**:
```json
{
  "apiKey": "sk_abc123...",
  "clientId": "user_123",
  "metadata": {
    "ip": "192.168.1.1",
    "userAgent": "Mozilla/5.0..."
  }
}
```

**Response (Allowed)**:
```json
{
  "allowed": true,
  "rateLimitInfo": {
    "limit": 10,
    "remaining": 7,
    "resetAt": 1702567890000
  }
}
```

**Response (Rate Limited)**:
```json
{
  "allowed": false,
  "reason": "Rate limit exceeded",
  "rateLimitInfo": {
    "limit": 10,
    "remaining": 0,
    "resetAt": 1702567890000
  },
  "retryAfter": 8
}
```

**Response (Blocked)**:
```json
{
  "allowed": false,
  "reason": "User is temporarily blocked",
  "retryAfter": 45
}
```

### 2. GET /status/:apiKey
**Purpose**: Get current status and metrics for an API key

**Response**:
```json
{
  "apiKey": "sk_abc123...",
  "isActive": true,
  "isBlocked": false,
  "rateLimit": {
    "limit": 10,
    "current": 3,
    "remaining": 7,
    "resetAt": 1702567890000
  },
  "abuse": {
    "violationCount": 1,
    "abuseScore": 2,
    "lastViolationTime": 1702567800000
  },
  "metadata": {
    "plan": "free",
    "totalRequests": 1523,
    "lastRequestTime": 1702567885000
  }
}
```

### 3. GET /usage/:apiKey
**Purpose**: Get detailed usage statistics and analytics

**Response**:
```json
{
  "apiKey": "sk_abc123...",
  "plan": "free",
  "totalRequests": 1523,
  "allowedRequests": 1450,
  "blockedRequests": 73,
  "lastRequestTime": 1702567885000,
  "currentPeriod": {
    "requestCount": 3,
    "limit": 10,
    "remaining": 7,
    "windowStart": 1702567880000,
    "windowEnd": 1702567890000
  },
  "abuseMetrics": {
    "totalViolations": 5,
    "currentAbuseScore": 8,
    "timesBlocked": 2
  }
}
```

---

## State Management

### Durable State Schema

#### 1. RateLimitState
```typescript
{
  apiKey: string;
  requestCount: number;
  windowStartTime: number;
  windowDurationMs: number;
  maxRequests: number;
}
```

**Why Durable**: Rate limit counters must survive restarts. If the service crashes and restarts, users shouldn't get a fresh rate limit window.

#### 2. AbuseDetectionState
```typescript
{
  apiKey: string;
  violationCount: number;
  lastViolationTime: number;
  abuseScore: number;
  isBlocked: boolean;
  blockExpiry: number | null;
  blockReason: string | null;
}
```

**Why Durable**: Abuse detection must persist across restarts to prevent attackers from bypassing blocks by forcing restarts.

#### 3. ApiKeyMetadata
```typescript
{
  apiKey: string;
  createdAt: number;
  plan: 'free' | 'pro' | 'enterprise';
  isActive: boolean;
  totalRequests: number;
  lastRequestTime: number;
}
```

**Why Durable**: Billing and analytics depend on accurate request counts that survive failures.

---

## Rate Limiting Logic

### Algorithm: Sliding Window Counter

```
Time Window: 10 seconds
Max Requests: 10

Timeline:
0s ──────────> 10s ──────────> 20s
│              │               │
│ Window 1     │ Window 2      │
│ (10 req max) │ (10 req max)  │
```

### Implementation Flow

1. **Get current state**
   ```typescript
   const state = await StateManager.getRateLimitState(apiKey, plan);
   ```

2. **Check if window expired**
   ```typescript
   const now = Date.now();
   const windowElapsed = now - state.windowStartTime;
   
   if (windowElapsed >= state.windowDurationMs) {
     // Reset window
     state.requestCount = 1;
     state.windowStartTime = now;
   } else {
     // Increment counter
     state.requestCount += 1;
   }
   ```

3. **Check limit**
   ```typescript
   if (state.requestCount > state.maxRequests) {
     return { allowed: false, reason: 'Rate limit exceeded' };
   }
   ```

4. **Persist state**
   - Motia automatically persists state changes
   - Changes are atomic and durable

---

## Abuse Detection

### Detection Strategy

Abuse is detected through multiple signals:

1. **Violation Count**: Number of rate limit violations in a time window
2. **Abuse Score**: Cumulative score that increases with each violation
3. **Time-based Analysis**: Violations within 60 seconds are counted together

### Blocking Logic

```typescript
// Thresholds
const MAX_VIOLATIONS = 3;
const VIOLATION_WINDOW_MS = 60000; // 60 seconds
const ABUSE_SCORE_THRESHOLD = 10;
const BLOCK_DURATION_MS = 60000; // 60 seconds

// Check if should block
if (violationCount >= MAX_VIOLATIONS || abuseScore >= ABUSE_SCORE_THRESHOLD) {
  blockUser(apiKey, BLOCK_DURATION_MS);
}
```

### Auto-Recovery

Blocked users are automatically unblocked after the cooldown period:

```typescript
// Background job checks every 30 seconds
if (now >= blockExpiry) {
  await StateManager.unblockUser(abuseState);
}
```

---

## Background Jobs

### 1. Counter Reset Job
**Purpose**: Clean up expired rate limit windows
**Schedule**: Every 1 minute
**Replaces**: Cron job + Redis TTL

```typescript
// Traditional approach
// 0 * * * * /usr/bin/node /app/scripts/reset-counters.js

// Motia approach
{
  name: 'reset-expired-counters',
  handler: resetExpiredCounters,
  schedule: '*/1 * * * *',
}
```

### 2. Auto-Unblock Job
**Purpose**: Unblock users after cooldown expires
**Schedule**: Every 30 seconds
**Replaces**: Message queue + delayed jobs

```typescript
// Traditional approach
// Bull.add('unblock-user', { apiKey }, { delay: 60000 });

// Motia approach
{
  name: 'auto-unblock-users',
  handler: autoUnblockExpiredUsers,
  schedule: '*/30 * * * * *',
}
```

### Advantages of Motia Background Steps

1. **Durable Execution**: Jobs survive restarts
2. **Automatic Retries**: Failed jobs retry automatically
3. **No External Dependencies**: No Redis or RabbitMQ needed
4. **Built-in Observability**: All job executions are logged
5. **Guaranteed Execution**: Jobs won't be lost or duplicated

---

## Observability

### Structured Logging

Every operation emits structured logs:

```json
{
  "timestamp": 1702567885000,
  "level": "INFO",
  "event": "rate_limit_check_allowed",
  "apiKey": "sk_abc123...",
  "requestCount": 3,
  "remaining": 7,
  "duration": 12
}
```

### Key Events Logged

| Event | Level | When |
|-------|-------|------|
| `rate_limit_check_started` | INFO | Request received |
| `rate_limit_check_allowed` | INFO | Request allowed |
| `rate_limit_exceeded` | WARN | Rate limit hit |
| `blocked_user_request_rejected` | WARN | Blocked user tried to access |
| `user_blocked_for_abuse` | WARN | User blocked for abuse |
| `user_auto_unblocked` | INFO | User unblocked after cooldown |
| `counter_reset_job_started` | INFO | Background job started |
| `rate_limit_check_failed` | ERROR | Internal error |

### Streaming Logs

Motia provides real-time log streaming:

```bash
# Stream all logs
motia logs --follow

# Filter by event
motia logs --filter event=rate_limit_exceeded

# Filter by API key
motia logs --filter apiKey=sk_abc123
```

### Debugging Workflow

1. **Check current status**
   ```bash
   curl http://localhost:3000/status/sk_abc123
   ```

2. **Stream logs for specific API key**
   ```bash
   motia logs --filter apiKey=sk_abc123 --follow
   ```

3. **Analyze abuse patterns**
   ```bash
   motia logs --filter event=user_blocked_for_abuse --last 1h
   ```

---

## Request Lifecycle

### Complete Flow Diagram

```
┌─────────────────────────────────────────────────────────┐
│ 1. Client Request                                       │
│    POST /check { apiKey: "sk_abc123..." }              │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│ 2. Motia Step: handleCheckRequest                      │
│    - Validate API key format                           │
│    - Log: rate_limit_check_started                     │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│ 3. Get API Key Metadata (Durable State)                │
│    - Check if API key is active                        │
│    - Get plan (free/pro/enterprise)                    │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│ 4. Check Abuse State (Durable State)                   │
│    - Is user blocked?                                  │
│    - If yes: return blocked response                   │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│ 5. Check Rate Limit (Durable State)                    │
│    - Get current window state                          │
│    - Check if window expired → reset                   │
│    - Increment request counter                         │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│ 6. Rate Limit Decision                                 │
│    ┌─────────────────┐      ┌─────────────────┐       │
│    │ Exceeded?       │ YES  │ Record Violation│       │
│    │ count > limit   ├─────>│ Update abuse    │       │
│    └────────┬────────┘      │ score           │       │
│             │ NO             └─────────────────┘       │
│             ▼                                          │
│    ┌─────────────────┐                                │
│    │ Allow Request   │                                │
│    └─────────────────┘                                │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│ 7. Update Metadata (Durable State)                     │
│    - Increment total request count                     │
│    - Update last request time                          │
└────────────────────┬────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────┐
│ 8. Return Response                                      │
│    { allowed: true/false, rateLimitInfo: {...} }       │
│    Log: rate_limit_check_allowed or rate_limit_exceeded│
└─────────────────────────────────────────────────────────┘
```

### State Transitions

```
Normal Flow:
Request → Check → Allow → Update State → Response

Rate Limited:
Request → Check → Exceeded → Record Violation → Block Response

Abuse Detected:
Request → Check → Exceeded → Violation Count >= 3 → Block User → Block Response

Blocked User:
Request → Check Abuse State → Blocked → Block Response

Auto-Recovery:
Background Job → Check Block Expiry → Expired → Unblock User
```

---

## Production Considerations

### Scalability

1. **Horizontal Scaling**
   - Motia handles distributed state automatically
   - No need for Redis Cluster or database sharding
   - State is partitioned by API key

2. **Performance**
   - All state operations are in-memory fast
   - Durable persistence happens asynchronously
   - No network calls to external databases

### Reliability

1. **Fault Tolerance**
   - Durable execution survives crashes
   - Automatic retries for failed operations
   - No data loss on restart

2. **Consistency**
   - All state updates are atomic
   - No race conditions
   - ACID guarantees

### Security

1. **API Key Validation**
   - Format validation
   - Active status check
   - Plan-based rate limits

2. **Abuse Prevention**
   - Automatic blocking
   - Cooldown periods
   - Abuse score tracking

### Monitoring

1. **Health Checks**
   ```bash
   GET /health
   ```

2. **Metrics**
   - Request rate
   - Block rate
   - Abuse detection rate
   - Background job execution time

3. **Alerts**
   - High abuse detection rate
   - Background job failures
   - API key deactivations

---

## Conclusion

This system demonstrates how Motia's single primitive (Steps) replaces an entire traditional backend stack:

- **No Express**: Motia handles HTTP
- **No Redis**: Durable state replaces caching
- **No Databases**: Durable state replaces persistent storage
- **No Queues**: Background steps replace async processing
- **No Cron**: Scheduled steps replace cron jobs
- **No APM**: Built-in observability replaces external tools

The result is a simpler, more reliable, and easier to maintain system that's production-ready out of the box.
