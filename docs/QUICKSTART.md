# Quick Start Guide

Get the Rate Limiter system running in 5 minutes.

## Prerequisites

- Node.js 18+ installed
- Motia CLI installed (`npm install -g @motia/cli`)
- Basic understanding of REST APIs

## Step 1: Install Dependencies

```bash
npm install
```

## Step 2: Start Development Server

```bash
npm run dev
```

You should see:
```
[INFO] application_starting { name: 'rate-limiter-saas', version: '1.0.0' }
[INFO] application_ready { routes: [...], backgroundJobs: [...] }
Server running on http://localhost:3000
```

## Step 3: Make Your First Request

Open a new terminal and test the API:

```bash
curl -X POST http://localhost:3000/check \
  -H "Content-Type: application/json" \
  -d '{
    "apiKey": "sk_quickstart_demo_key_123",
    "clientId": "user_1"
  }'
```

Expected response:
```json
{
  "allowed": true,
  "rateLimitInfo": {
    "limit": 10,
    "remaining": 9,
    "resetAt": 1702567890000
  }
}
```

## Step 4: Test Rate Limiting

Make 11 rapid requests:

```bash
for i in {1..11}; do
  curl -X POST http://localhost:3000/check \
    -H "Content-Type: application/json" \
    -d '{"apiKey":"sk_quickstart_demo_key_123","clientId":"user_1"}'
  echo ""
done
```

The 11th request should be blocked:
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

## Step 5: Check Status

```bash
curl http://localhost:3000/status/sk_quickstart_demo_key_123
```

You'll see:
- Current rate limit status
- Abuse detection metrics
- Total request count
- Block status (if applicable)

## Step 6: Watch Logs

In another terminal, stream logs:

```bash
motia logs --follow
```

You'll see structured logs for every operation:
```json
{"timestamp":1702567885000,"level":"INFO","event":"rate_limit_check_started","apiKey":"sk_quickstart_demo_key_123"}
{"timestamp":1702567885012,"level":"INFO","event":"rate_limit_check_allowed","apiKey":"sk_quickstart_demo_key_123","remaining":9}
```

## Step 7: Trigger Abuse Detection

Make many rapid requests to trigger violations:

```bash
for i in {1..20}; do
  curl -X POST http://localhost:3000/check \
    -H "Content-Type: application/json" \
    -d '{"apiKey":"sk_abuse_test_key","clientId":"user_1"}'
  sleep 0.1
done
```

After 3 violations, the user will be blocked for 60 seconds.

## Step 8: Test Auto-Recovery

Wait 60 seconds, then check status:

```bash
sleep 60
curl http://localhost:3000/status/sk_abuse_test_key
```

The user should be automatically unblocked.

## Next Steps

### Customize Rate Limits

Edit `src/state/schemas.ts`:

```typescript
export const RATE_LIMITS = {
  free: {
    maxRequests: 20,        // Change from 10 to 20
    windowDurationMs: 10000,
  },
  // ...
};
```

### Customize Abuse Thresholds

```typescript
export const ABUSE_THRESHOLDS = {
  maxViolations: 5,           // Change from 3 to 5
  blockDurationMs: 120000,    // Change from 60s to 120s
  // ...
};
```

### Add Custom Logging

```typescript
// In any endpoint
Logger.info('custom_event', {
  apiKey,
  customData: 'your data here',
});
```

### Test Different Plans

```typescript
// Modify getApiKeyMetadata in stateManager.ts
return {
  apiKey,
  plan: 'pro',  // Change to 'pro' or 'enterprise'
  // ...
};
```

## Common Issues

### Port Already in Use

```bash
# Kill process on port 3000
lsof -ti:3000 | xargs kill -9

# Or use a different port
PORT=3001 npm run dev
```

### Motia CLI Not Found

```bash
# Install globally
npm install -g @motia/cli

# Or use npx
npx motia dev
```

### State Not Persisting

In development mode, state is in-memory. For persistent state:

```bash
# Use production mode
npm run build
npm start
```

## Understanding the Code

### Request Flow

1. **Request arrives** → `src/index.ts` routes to handler
2. **Validation** → `src/utils/validators.ts` checks API key
3. **State check** → `src/state/stateManager.ts` gets current state
4. **Decision** → Rate limit and abuse checks
5. **Update** → State is updated atomically
6. **Response** → Allow or block decision returned
7. **Logging** → Structured log emitted

### Key Files

- `src/api/checkEndpoint.ts` - Main rate limit logic
- `src/state/stateManager.ts` - State operations
- `src/state/schemas.ts` - Configuration
- `src/background/` - Background jobs
- `src/utils/logger.ts` - Observability

## Testing

Run the test suite:

```bash
npm test
```

Load testing:

```bash
# Install k6
brew install k6

# Run load test
k6 run examples/load-test.js
```

## Deployment

Deploy to production:

```bash
npm run build
motia deploy --production
```

See [DEPLOYMENT.md](DEPLOYMENT.md) for details.

## Getting Help

- **Documentation**: See `docs/` folder
- **Examples**: See `examples/api-examples.http`
- **Architecture**: See `docs/ARCHITECTURE.md`
- **Motia Concepts**: See `docs/MOTIA_CONCEPTS.md`

## What's Next?

1. Read [ARCHITECTURE.md](ARCHITECTURE.md) to understand the system design
2. Read [MOTIA_CONCEPTS.md](MOTIA_CONCEPTS.md) to learn how Motia works
3. Explore the code in `src/` to see implementation details
4. Try the examples in `examples/api-examples.http`
5. Deploy to production with `motia deploy`

Happy coding! 🚀
