# API Rate Limiter & Abuse Detection System

A production-ready SaaS backend built with **Motia** - a unified backend runtime that replaces Express, Redis, PostgreSQL, queues, and cron with a single primitive: **Steps**.

> **⚠️ IMPORTANT**: This is a **true Motia implementation** - not Express with Motia concepts. See [MOTIA_IMPLEMENTATION.md](MOTIA_IMPLEMENTATION.md) for details.

> **🎯 Quick Links**: [Motia Implementation](MOTIA_IMPLEMENTATION.md) | [Architecture](docs/ARCHITECTURE.md) | [Presentation](PRESENTATION.md)

## 🎯 What This System Does

External client applications call this service using API keys to check if requests should be allowed or blocked based on:
- **Rate limits** (e.g., 10 requests per 10 seconds)
- **Abuse detection** (automatic blocking after violations)
- **Plan-based limits** (free, pro, enterprise tiers)

## 🎯 What is Motia?

**Motia** is a unified backend runtime introduced for this hackathon that provides:
- **Steps**: The single primitive for all execution (API handlers + background jobs)
- **Durable State**: Persistent state managed by the runtime (replaces Redis + databases)
- **Background Steps**: Scheduled execution without cron/queues
- **Built-in Observability**: Structured logging and streaming

## 🚀 Why Motia?

This project demonstrates how Motia's single primitive (**Steps**) replaces an entire traditional backend stack:

| Traditional Stack | Motia Equivalent |
|------------------|------------------|
| Express + Middleware | Motia Steps |
| Redis (rate limiting) | Durable State |
| PostgreSQL/MongoDB | Durable State |
| Bull/RabbitMQ (queues) | Background Steps |
| Cron jobs | Scheduled Steps |
| APM/Logging tools | Built-in Observability |

**Result**: Simpler architecture, fewer dependencies, production-ready out of the box.

## 📁 Project Structure

```
rate-limiter-saas/
├── src/
│   ├── api/                    # API endpoint handlers
│   │   ├── checkEndpoint.ts    # POST /check - main rate limit check
│   │   ├── statusEndpoint.ts   # GET /status/:apiKey
│   │   └── usageEndpoint.ts    # GET /usage/:apiKey
│   ├── background/             # Background job handlers
│   │   ├── counterReset.ts     # Reset expired rate limit windows
│   │   └── autoUnblock.ts      # Auto-unblock users after cooldown
│   ├── state/                  # State management
│   │   ├── schemas.ts          # Durable state schemas
│   │   └── stateManager.ts     # State operations
│   ├── utils/                  # Utilities
│   │   ├── logger.ts           # Structured logging
│   │   └── validators.ts       # Request validation
│   └── index.ts                # Main entry point
├── docs/
│   └── ARCHITECTURE.md         # Detailed architecture documentation
├── examples/
│   └── api-examples.http       # API request examples
└── package.json
```

## 🔌 API Endpoints

### 1. POST /check
Check if a request should be allowed or blocked.

**Request**:
```json
{
  "apiKey": "sk_abc123...",
  "clientId": "user_123"
}
```

**Response**:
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

### 2. GET /status/:apiKey
Get current status and metrics for an API key.

### 3. GET /usage/:apiKey
Get detailed usage statistics and analytics.

See `examples/api-examples.http` for complete examples.

## 🏗️ Architecture Highlights

### Rate Limiting
- **Algorithm**: Sliding window counter
- **Window**: 10 seconds (configurable per plan)
- **Limits**: 10 (free), 100 (pro), 1000 (enterprise) requests per window
- **Storage**: Durable state (survives restarts)

### Abuse Detection
- **Triggers**: 3+ rate limit violations in 60 seconds
- **Action**: Automatic 60-second block
- **Recovery**: Auto-unblock after cooldown
- **Tracking**: Abuse score for historical analysis

### Background Jobs
1. **Counter Reset** (every 1 minute)
   - Cleans up expired rate limit windows
   - Replaces cron jobs

2. **Auto-Unblock** (every 30 seconds)
   - Unblocks users after cooldown expires
   - Replaces message queues

### Observability
- **Structured logs** for every operation
- **Real-time streaming** for debugging
- **Event tracking**: rate limits, blocks, violations
- **Built-in metrics**: no external APM needed

## 🎓 How Motia Steps Work

Every operation is a **Step** - Motia's single primitive:

```typescript
// API Handler Step
export async function handleCheckRequest(request: any): Promise<CheckResponse> {
  // 1. Validate (replaces middleware)
  const { apiKey } = validateCheckRequest(request.body);
  
  // 2. Check state (replaces Redis + DB)
  const state = await StateManager.getRateLimitState(apiKey);
  
  // 3. Make decision
  const allowed = !StateManager.isRateLimitExceeded(state);
  
  // 4. Update state (atomic, durable)
  await StateManager.updateRateLimitState(state);
  
  // 5. Log (built-in observability)
  Logger.info('rate_limit_check_completed', { apiKey, allowed });
  
  return { allowed };
}
```

**Key advantages**:
- Durable execution (survives crashes)
- Automatic retries on failure
- Built-in observability
- No external dependencies

## 🔧 Installation & Setup

```bash
# Install dependencies
npm install

# Run in development mode
npm run dev

# Build for production
npm run build

# Start production server
npm start
```

## 📊 Monitoring & Debugging

### Stream logs in real-time
```bash
motia logs --follow
```

### Filter by event
```bash
motia logs --filter event=rate_limit_exceeded
```

### Filter by API key
```bash
motia logs --filter apiKey=sk_abc123
```

### Check system health
```bash
curl http://localhost:3000/health
```

## 🎯 Production Readiness

This system is designed for production use:

✅ **Durable execution** - survives restarts and failures  
✅ **Atomic state updates** - no race conditions  
✅ **Automatic retries** - failed operations retry automatically  
✅ **Built-in observability** - structured logs and streaming  
✅ **Horizontal scaling** - Motia handles distributed state  
✅ **Security** - API key validation and abuse prevention  
✅ **Clean code** - well-documented and maintainable  

## 📚 Documentation

- [ARCHITECTURE.md](docs/ARCHITECTURE.md) - Detailed system design
- [API Examples](examples/api-examples.http) - Request/response examples

## 🏆 Hackathon Ready

This project demonstrates:
- Modern backend architecture
- Production-grade code quality
- Clear documentation
- Real-world SaaS patterns
- Innovative use of Motia's primitives

Perfect for showcasing how Motia simplifies backend development while maintaining production quality.

## 📝 License

MIT
