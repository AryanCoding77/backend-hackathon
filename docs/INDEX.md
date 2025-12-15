# Documentation Index

Complete guide to the API Rate Limiter & Abuse Detection System.

## 🚀 Getting Started

Start here if you're new to the project:

1. **[README.md](../README.md)** - Project overview and features
2. **[QUICKSTART.md](QUICKSTART.md)** - Get running in 5 minutes
3. **[examples/api-examples.http](../examples/api-examples.http)** - Try the API

## 📚 Core Documentation

### Architecture & Design
- **[ARCHITECTURE.md](ARCHITECTURE.md)** - Complete system design
  - System overview
  - How Motia replaces traditional stack
  - API endpoint specifications
  - State management schemas
  - Rate limiting algorithm
  - Abuse detection logic
  - Background jobs
  - Observability
  - Request lifecycle
  - Production considerations

### Understanding Motia
- **[MOTIA_CONCEPTS.md](MOTIA_CONCEPTS.md)** - Deep dive into Motia
  - The single primitive: Steps
  - Durable state explained
  - Observability system
  - Background jobs
  - Error handling and retries
  - Step composition
  - Traditional vs Motia comparison

### Visual Guides
- **[DIAGRAMS.md](DIAGRAMS.md)** - System diagrams
  - System architecture
  - Request flow
  - State transitions
  - Background jobs flow
  - Data flow
  - Deployment architecture
  - Traditional vs Motia comparison

## 🔧 Development

### Testing
- **[TESTING.md](TESTING.md)** - Complete testing guide
  - Local testing
  - Unit tests
  - Integration tests
  - Load testing
  - Test scenarios
  - Debugging
  - CI/CD integration

### Deployment
- **[DEPLOYMENT.md](DEPLOYMENT.md)** - Production deployment
  - Prerequisites
  - Deployment steps
  - Configuration
  - Monitoring
  - Scaling
  - Backup & recovery
  - Security
  - Troubleshooting
  - Cost optimization

## 📊 Analysis

### Comparison
- **[COMPARISON.md](COMPARISON.md)** - Traditional vs Motia
  - Architecture comparison
  - Code comparison
  - Feature comparison
  - Performance comparison
  - Cost comparison
  - Reliability comparison
  - Developer experience

## 📖 Reference

### API Documentation

#### POST /check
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

See [ARCHITECTURE.md](ARCHITECTURE.md#api-endpoints) for complete specs.

#### GET /status/:apiKey
Get current status and metrics for an API key.

#### GET /usage/:apiKey
Get detailed usage statistics and analytics.

### State Schemas

#### RateLimitState
```typescript
{
  apiKey: string;
  requestCount: number;
  windowStartTime: number;
  windowDurationMs: number;
  maxRequests: number;
}
```

#### AbuseDetectionState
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

See [ARCHITECTURE.md](ARCHITECTURE.md#state-management) for complete schemas.

### Configuration

#### Rate Limits
```typescript
RATE_LIMITS = {
  free: { maxRequests: 10, windowDurationMs: 10000 },
  pro: { maxRequests: 100, windowDurationMs: 10000 },
  enterprise: { maxRequests: 1000, windowDurationMs: 10000 },
}
```

#### Abuse Thresholds
```typescript
ABUSE_THRESHOLDS = {
  maxViolations: 3,
  violationWindowMs: 60000,
  blockDurationMs: 60000,
  abuseScoreThreshold: 10,
}
```

See `src/state/schemas.ts` for implementation.

## 🎯 Use Cases

### For Developers
- Learn modern backend architecture
- Understand Motia's approach
- See production patterns in action
- Reference for your own projects

### For Hackathons
- Complete, working system
- Well-documented code
- Production-ready quality
- Innovative architecture

### For Production
- Deploy as-is or customize
- Scale automatically
- Monitor with built-in tools
- Maintain easily

## 🗺️ Learning Path

### Beginner
1. Read [README.md](../README.md)
2. Follow [QUICKSTART.md](QUICKSTART.md)
3. Try [api-examples.http](../examples/api-examples.http)
4. Explore `src/api/` code

### Intermediate
1. Read [ARCHITECTURE.md](ARCHITECTURE.md)
2. Study [MOTIA_CONCEPTS.md](MOTIA_CONCEPTS.md)
3. Review [DIAGRAMS.md](DIAGRAMS.md)
4. Explore `src/state/` and `src/background/`

### Advanced
1. Read [COMPARISON.md](COMPARISON.md)
2. Study [TESTING.md](TESTING.md)
3. Review [DEPLOYMENT.md](DEPLOYMENT.md)
4. Customize and extend the system

## 📝 Code Organization

### Source Files

```
src/
├── api/
│   ├── checkEndpoint.ts      # Main rate limit check
│   ├── statusEndpoint.ts     # Status endpoint
│   └── usageEndpoint.ts      # Usage statistics
├── background/
│   ├── counterReset.ts       # Reset expired counters
│   └── autoUnblock.ts        # Auto-unblock users
├── state/
│   ├── schemas.ts            # State definitions
│   └── stateManager.ts       # State operations
├── utils/
│   ├── logger.ts             # Structured logging
│   └── validators.ts         # Request validation
└── index.ts                  # Main entry point
```

### Documentation Files

```
docs/
├── INDEX.md              # This file
├── ARCHITECTURE.md       # System design
├── MOTIA_CONCEPTS.md     # Motia deep dive
├── DIAGRAMS.md           # Visual guides
├── COMPARISON.md         # Traditional vs Motia
├── TESTING.md            # Testing guide
├── DEPLOYMENT.md         # Deployment guide
└── QUICKSTART.md         # Quick start
```

## 🔍 Quick Reference

### Common Tasks

| Task | Command |
|------|---------|
| Start dev server | `npm run dev` |
| Build for production | `npm run build` |
| Run tests | `npm test` |
| Deploy | `motia deploy --production` |
| View logs | `motia logs --follow` |
| Check status | `curl http://localhost:3000/status/:apiKey` |

### Key Concepts

| Concept | Description | Reference |
|---------|-------------|-----------|
| Steps | Motia's single primitive | [MOTIA_CONCEPTS.md](MOTIA_CONCEPTS.md#the-single-primitive-steps) |
| Durable State | Persistent, atomic state | [MOTIA_CONCEPTS.md](MOTIA_CONCEPTS.md#durable-state) |
| Rate Limiting | Time-window algorithm | [ARCHITECTURE.md](ARCHITECTURE.md#rate-limiting-logic) |
| Abuse Detection | Violation tracking | [ARCHITECTURE.md](ARCHITECTURE.md#abuse-detection) |
| Background Jobs | Scheduled Steps | [ARCHITECTURE.md](ARCHITECTURE.md#background-jobs) |

### Important Files

| File | Purpose |
|------|---------|
| `src/api/checkEndpoint.ts` | Main rate limit logic |
| `src/state/stateManager.ts` | State operations |
| `src/state/schemas.ts` | Configuration |
| `src/background/autoUnblock.ts` | Auto-recovery |
| `src/utils/logger.ts` | Observability |

## 🆘 Getting Help

### Documentation
- Start with [QUICKSTART.md](QUICKSTART.md)
- Check [ARCHITECTURE.md](ARCHITECTURE.md) for design
- See [TESTING.md](TESTING.md) for debugging

### Examples
- [api-examples.http](../examples/api-examples.http) - API usage
- [DIAGRAMS.md](DIAGRAMS.md) - Visual guides
- [COMPARISON.md](COMPARISON.md) - Code examples

### Troubleshooting
- [TESTING.md](TESTING.md#debugging-failed-tests)
- [DEPLOYMENT.md](DEPLOYMENT.md#troubleshooting)
- Check logs: `motia logs --follow`

## 📈 Next Steps

After reading the documentation:

1. **Experiment** - Modify rate limits and thresholds
2. **Extend** - Add new endpoints or features
3. **Deploy** - Put it in production
4. **Share** - Use for hackathons or portfolio

## 🎓 Additional Resources

### Motia Documentation
- Official docs: https://docs.motia.dev
- Community: https://community.motia.dev
- Examples: https://github.com/motia/examples

### Related Topics
- Rate limiting algorithms
- Abuse detection patterns
- SaaS architecture
- Durable execution
- Observability best practices

---

**Last Updated**: December 2024  
**Version**: 1.0.0  
**Status**: Production Ready
