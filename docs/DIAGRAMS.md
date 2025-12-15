# System Diagrams

Visual representations of the Rate Limiter & Abuse Detection System.

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENT APPLICATIONS                      │
│  (External websites/apps using API keys to check rate limits)   │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             │ HTTPS
                             │
┌────────────────────────────▼────────────────────────────────────┐
│                        MOTIA RUNTIME                            │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │                    API LAYER (Steps)                    │  │
│  │                                                         │  │
│  │  POST /check          GET /status/:key                 │  │
│  │  ┌──────────┐         ┌──────────┐                     │  │
│  │  │ Validate │────────▶│  Check   │                     │  │
│  │  │ API Key  │         │  State   │                     │  │
│  │  └────┬─────┘         └────┬─────┘                     │  │
│  │       │                    │                            │  │
│  │       │  GET /usage/:key   │                            │  │
│  │       │  ┌──────────┐      │                            │  │
│  │       └─▶│  Usage   │◀─────┘                            │  │
│  │          │  Stats   │                                   │  │
│  │          └──────────┘                                   │  │
│  └─────────────────────┬───────────────────────────────────┘  │
│                        │                                       │
│  ┌─────────────────────▼───────────────────────────────────┐  │
│  │              STATE MANAGEMENT LAYER                     │  │
│  │                                                         │  │
│  │  ┌──────────────┐  ┌──────────────┐  ┌─────────────┐  │  │
│  │  │ Rate Limit   │  │    Abuse     │  │  API Key    │  │  │
│  │  │    State     │  │  Detection   │  │  Metadata   │  │  │
│  │  │              │  │    State     │  │             │  │  │
│  │  │ • count      │  │ • violations │  │ • plan      │  │  │
│  │  │ • window     │  │ • score      │  │ • active    │  │  │
│  │  │ • limit      │  │ • blocked    │  │ • requests  │  │  │
│  │  └──────────────┘  └──────────────┘  └─────────────┘  │  │
│  └─────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │           BACKGROUND JOBS LAYER (Scheduled Steps)       │  │
│  │                                                         │  │
│  │  ┌──────────────────┐      ┌──────────────────┐       │  │
│  │  │ Counter Reset    │      │  Auto-Unblock    │       │  │
│  │  │  (Every 1 min)   │      │  (Every 30 sec)  │       │  │
│  │  │                  │      │                  │       │  │
│  │  │ • Clean expired  │      │ • Check expiry   │       │  │
│  │  │   windows        │      │ • Unblock users  │       │  │
│  │  └──────────────────┘      └──────────────────┘       │  │
│  └─────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │              OBSERVABILITY LAYER                        │  │
│  │                                                         │  │
│  │  • Structured Logs (JSON)                              │  │
│  │  • Real-time Streaming                                 │  │
│  │  • Execution Tracing                                   │  │
│  │  • Performance Metrics                                 │  │
│  └─────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │                  DURABLE STATE STORAGE                  │  │
│  │         (Replaces Redis + PostgreSQL + Queues)          │  │
│  │                                                         │  │
│  │  • Atomic operations                                   │  │
│  │  • ACID guarantees                                     │  │
│  │  • Automatic persistence                               │  │
│  │  • Crash recovery                                      │  │
│  └─────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

## Request Flow Diagram

```
┌──────────┐
│  Client  │
└────┬─────┘
     │
     │ POST /check { apiKey: "sk_abc..." }
     │
     ▼
┌─────────────────────────────────────────────────────────┐
│ Step 1: Validate Request                                │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ • Check API key format                              │ │
│ │ • Validate request body                             │ │
│ │ • Log: rate_limit_check_started                     │ │
│ └─────────────────────────────────────────────────────┘ │
└────────────────────────┬────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│ Step 2: Get API Key Metadata                            │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ • Fetch from durable state                          │ │
│ │ • Check if active                                   │ │
│ │ • Get plan (free/pro/enterprise)                    │ │
│ └─────────────────────────────────────────────────────┘ │
└────────────────────────┬────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│ Step 3: Check Abuse State                               │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ • Get abuse detection state                         │ │
│ │ • Check if user is blocked                          │ │
│ │ • If blocked → return error response                │ │
│ └─────────────────────────────────────────────────────┘ │
└────────────────────────┬────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│ Step 4: Check Rate Limit                                │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ • Get current rate limit state                      │ │
│ │ • Check if window expired                           │ │
│ │   - If yes: reset counter                           │ │
│ │   - If no: increment counter                        │ │
│ └─────────────────────────────────────────────────────┘ │
└────────────────────────┬────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│ Step 5: Make Decision                                   │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ Is count > limit?                                   │ │
│ │                                                     │ │
│ │ YES ──────────────────┐    NO ─────────────────┐   │ │
│ │                       │                        │   │ │
│ │              ┌────────▼────────┐    ┌─────────▼──┐│ │
│ │              │ Record Violation│    │   Allow    ││ │
│ │              │ Update abuse    │    │  Request   ││ │
│ │              │ score           │    └─────────┬──┘│ │
│ │              │                 │              │   │ │
│ │              │ Violations >= 3?│              │   │ │
│ │              │                 │              │   │ │
│ │              │ YES ──┐   NO ─┐ │              │   │ │
│ │              │       │       │ │              │   │ │
│ │              │  ┌────▼───┐ ┌─▼─▼──┐           │   │ │
│ │              │  │ Block  │ │Block │           │   │ │
│ │              │  │ User   │ │Resp. │           │   │ │
│ │              │  └────────┘ └──────┘           │   │ │
│ └─────────────────────────────────────────────────────┘ │
└────────────────────────┬────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│ Step 6: Update State                                    │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ • Update rate limit state (atomic)                  │ │
│ │ • Update API key metadata                           │ │
│ │ • Update abuse state (if violation)                 │ │
│ │ • All updates are durable                           │ │
│ └─────────────────────────────────────────────────────┘ │
└────────────────────────┬────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│ Step 7: Log & Return Response                           │
│ ┌─────────────────────────────────────────────────────┐ │
│ │ • Log: rate_limit_check_allowed or exceeded         │ │
│ │ • Return JSON response                              │ │
│ │ • Include rate limit info                           │ │
│ └─────────────────────────────────────────────────────┘ │
└────────────────────────┬────────────────────────────────┘
                         │
                         ▼
                    ┌──────────┐
                    │  Client  │
                    │ Response │
                    └──────────┘
```

## State Transition Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    NORMAL STATE                             │
│                                                             │
│  • isBlocked: false                                         │
│  • violationCount: 0                                        │
│  • abuseScore: 0                                            │
│  • requestCount: 0-10                                       │
└──────────────┬──────────────────────────────────────────────┘
               │
               │ Request within limit
               │ ────────────────────▶ Allow
               │
               │ Request exceeds limit
               ▼
┌─────────────────────────────────────────────────────────────┐
│                 RATE LIMITED STATE                          │
│                                                             │
│  • requestCount: > 10                                       │
│  • violationCount: +1                                       │
│  • abuseScore: +1                                           │
│  • Response: "Rate limit exceeded"                          │
└──────────────┬──────────────────────────────────────────────┘
               │
               │ Wait for window reset (10 seconds)
               │ ────────────────────▶ Back to NORMAL
               │
               │ Repeated violations (3+ in 60 seconds)
               ▼
┌─────────────────────────────────────────────────────────────┐
│                   BLOCKED STATE                             │
│                                                             │
│  • isBlocked: true                                          │
│  • blockExpiry: now + 60 seconds                            │
│  • blockReason: "Excessive violations"                      │
│  • All requests rejected                                    │
└──────────────┬──────────────────────────────────────────────┘
               │
               │ Background job checks every 30 seconds
               │
               │ blockExpiry <= now
               ▼
┌─────────────────────────────────────────────────────────────┐
│                 AUTO-UNBLOCKED STATE                        │
│                                                             │
│  • isBlocked: false                                         │
│  • blockExpiry: null                                        │
│  • violationCount: reset to 0                               │
│  • abuseScore: preserved (historical)                       │
│  • Back to accepting requests                               │
└──────────────┬──────────────────────────────────────────────┘
               │
               │ Return to normal operation
               ▼
         [NORMAL STATE]
```

## Background Jobs Flow

```
┌─────────────────────────────────────────────────────────────┐
│              COUNTER RESET JOB (Every 1 minute)             │
└─────────────────────────────────────────────────────────────┘
                         │
                         ▼
         ┌───────────────────────────────┐
         │ Get all active API keys       │
         └───────────────┬───────────────┘
                         │
                         ▼
         ┌───────────────────────────────┐
         │ For each API key:             │
         │                               │
         │ 1. Get rate limit state       │
         │ 2. Check if window expired    │
         │ 3. If expired: reset counter  │
         │ 4. Log reset event            │
         └───────────────┬───────────────┘
                         │
                         ▼
         ┌───────────────────────────────┐
         │ Schedule next run (+1 minute) │
         └───────────────────────────────┘


┌─────────────────────────────────────────────────────────────┐
│           AUTO-UNBLOCK JOB (Every 30 seconds)               │
└─────────────────────────────────────────────────────────────┘
                         │
                         ▼
         ┌───────────────────────────────┐
         │ Get all blocked users         │
         └───────────────┬───────────────┘
                         │
                         ▼
         ┌───────────────────────────────┐
         │ For each blocked user:        │
         │                               │
         │ 1. Get abuse state            │
         │ 2. Check if block expired     │
         │ 3. If expired: unblock user   │
         │ 4. Log unblock event          │
         └───────────────┬───────────────┘
                         │
                         ▼
         ┌───────────────────────────────┐
         │ Schedule next run (+30 sec)   │
         └───────────────────────────────┘
```

## Data Flow Diagram

```
┌──────────────────────────────────────────────────────────────┐
│                        CLIENT REQUEST                         │
└────────────────────────┬─────────────────────────────────────┘
                         │
                         │ { apiKey, clientId }
                         │
                         ▼
┌──────────────────────────────────────────────────────────────┐
│                     VALIDATION LAYER                          │
│                                                               │
│  Input: { apiKey: string, clientId?: string }                │
│  Output: { apiKey: validated_string }                        │
│  Errors: ValidationError (400/401)                           │
└────────────────────────┬─────────────────────────────────────┘
                         │
                         │ validated_apiKey
                         │
                         ▼
┌──────────────────────────────────────────────────────────────┐
│                      STATE LAYER                              │
│                                                               │
│  ┌────────────────┐  ┌────────────────┐  ┌────────────────┐ │
│  │ API Key        │  │ Rate Limit     │  │ Abuse          │ │
│  │ Metadata       │  │ State          │  │ Detection      │ │
│  │                │  │                │  │ State          │ │
│  │ Read ────────┐ │  │ Read ────────┐ │  │ Read ────────┐ │ │
│  │              │ │  │              │ │  │              │ │ │
│  │ Write ◀──────┘ │  │ Write ◀──────┘ │  │ Write ◀──────┘ │ │
│  └────────────────┘  └────────────────┘  └────────────────┘ │
│                                                               │
│  All operations are:                                         │
│  • Atomic (all-or-nothing)                                   │
│  • Durable (survive crashes)                                 │
│  • Consistent (no race conditions)                           │
└────────────────────────┬─────────────────────────────────────┘
                         │
                         │ state_data
                         │
                         ▼
┌──────────────────────────────────────────────────────────────┐
│                    DECISION LAYER                             │
│                                                               │
│  Input: { metadata, rateLimitState, abuseState }             │
│                                                               │
│  Logic:                                                       │
│  1. Is user blocked? → Reject                                │
│  2. Is rate limit exceeded? → Reject + Record violation      │
│  3. Should block user? → Block + Reject                      │
│  4. Otherwise → Allow                                         │
│                                                               │
│  Output: { allowed: boolean, reason?: string, ... }          │
└────────────────────────┬─────────────────────────────────────┘
                         │
                         │ decision
                         │
                         ▼
┌──────────────────────────────────────────────────────────────┐
│                   OBSERVABILITY LAYER                         │
│                                                               │
│  Structured Log:                                             │
│  {                                                           │
│    timestamp: 1702567885000,                                 │
│    level: "INFO",                                            │
│    event: "rate_limit_check_completed",                      │
│    apiKey: "sk_...",                                         │
│    allowed: true,                                            │
│    duration: 12                                              │
│  }                                                           │
└────────────────────────┬─────────────────────────────────────┘
                         │
                         │ response
                         │
                         ▼
┌──────────────────────────────────────────────────────────────┐
│                      CLIENT RESPONSE                          │
│                                                               │
│  { allowed: true, rateLimitInfo: { ... } }                   │
└──────────────────────────────────────────────────────────────┘
```

## Deployment Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      INTERNET                               │
└────────────────────────┬────────────────────────────────────┘
                         │
                         │ HTTPS (TLS 1.3)
                         │
┌────────────────────────▼────────────────────────────────────┐
│                  MOTIA EDGE NETWORK                         │
│                                                             │
│  • DDoS Protection                                          │
│  • SSL Termination                                          │
│  • Load Balancing                                           │
│  • CDN (static assets)                                      │
└────────────────────────┬────────────────────────────────────┘
                         │
         ┌───────────────┼───────────────┐
         │               │               │
         ▼               ▼               ▼
┌────────────────┐ ┌────────────────┐ ┌────────────────┐
│ Motia Runtime  │ │ Motia Runtime  │ │ Motia Runtime  │
│   Instance 1   │ │   Instance 2   │ │   Instance 3   │
│                │ │                │ │                │
│ • API Steps    │ │ • API Steps    │ │ • API Steps    │
│ • Background   │ │ • Background   │ │ • Background   │
│ • State        │ │ • State        │ │ • State        │
└────────┬───────┘ └────────┬───────┘ └────────┬───────┘
         │                  │                  │
         └──────────────────┼──────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│              DISTRIBUTED DURABLE STATE                      │
│                                                             │
│  • Replicated across instances                             │
│  • Automatic failover                                      │
│  • Consistent hashing for partitioning                     │
│  • Cross-region replication (optional)                     │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                   OBSERVABILITY STACK                       │
│                                                             │
│  • Log aggregation                                         │
│  • Metrics collection                                      │
│  • Distributed tracing                                     │
│  • Alerting                                                │
└─────────────────────────────────────────────────────────────┘
```

## Comparison: Traditional vs Motia

```
TRADITIONAL STACK                    MOTIA STACK
─────────────────                    ───────────

┌──────────────┐                     ┌──────────────┐
│   Client     │                     │   Client     │
└──────┬───────┘                     └──────┬───────┘
       │                                    │
       ▼                                    ▼
┌──────────────┐                     ┌──────────────┐
│ Load Balancer│                     │    Motia     │
└──────┬───────┘                     │   Runtime    │
       │                             │              │
   ┌───┴───┐                         │ • HTTP       │
   │       │                         │ • State      │
   ▼       ▼                         │ • Jobs       │
┌─────┐ ┌─────┐                      │ • Logs       │
│Node │ │Node │                      └──────────────┘
│ App │ │ App │
└──┬──┘ └──┬──┘
   │       │
   └───┬───┘
       │
   ┌───┴────┬────────┐
   │        │        │
   ▼        ▼        ▼
┌─────┐ ┌──────┐ ┌──────┐
│Redis│ │Postgres│ │Queue│
└─────┘ └──────┘ └──────┘
   │        │        │
   └────────┼────────┘
            │
            ▼
      ┌──────────┐
      │ Workers  │
      └──────────┘
            │
            ▼
      ┌──────────┐
      │   Cron   │
      └──────────┘

7+ Components              1 Component
High Complexity            Low Complexity
Manual Coordination        Automatic
$300+/month               $50/month
```

These diagrams illustrate how Motia simplifies the entire backend architecture while providing production-grade reliability and performance.
