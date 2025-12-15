# Testing Guide

## Testing the Rate Limiter System

This guide covers how to test the system locally and in production.

## Local Testing

### 1. Start the Development Server

```bash
npm run dev
```

The server will start on `http://localhost:3000`.

### 2. Test Basic Rate Limiting

Use the provided HTTP examples:

```bash
# Install REST Client extension in VS Code
# Open examples/api-examples.http
# Click "Send Request" above each example
```

Or use curl:

```bash
# Test normal request
curl -X POST http://localhost:3000/check \
  -H "Content-Type: application/json" \
  -d '{"apiKey":"sk_test_key_123","clientId":"user_1"}'

# Expected: {"allowed":true,"rateLimitInfo":{...}}
```

### 3. Test Rate Limit Enforcement

Make 11 rapid requests:

```bash
for i in {1..11}; do
  curl -X POST http://localhost:3000/check \
    -H "Content-Type: application/json" \
    -d '{"apiKey":"sk_test_key_123","clientId":"user_1"}'
  echo ""
done
```

Expected behavior:
- Requests 1-10: `{"allowed":true}`
- Request 11: `{"allowed":false,"reason":"Rate limit exceeded"}`

### 4. Test Abuse Detection

Make 15+ rapid requests to trigger violations:

```bash
for i in {1..15}; do
  curl -X POST http://localhost:3000/check \
    -H "Content-Type: application/json" \
    -d '{"apiKey":"sk_test_key_123","clientId":"user_1"}'
  sleep 0.1
done
```

After 3 violations, the user should be blocked:
```json
{
  "allowed": false,
  "reason": "User is temporarily blocked",
  "retryAfter": 60
}
```

### 5. Test Auto-Unblock

Wait 60 seconds, then retry:

```bash
sleep 60

curl -X POST http://localhost:3000/check \
  -H "Content-Type: application/json" \
  -d '{"apiKey":"sk_test_key_123","clientId":"user_1"}'
```

Expected: User is unblocked and request is allowed.

### 6. Test Status Endpoint

```bash
curl http://localhost:3000/status/sk_test_key_123
```

Expected response with current state:
```json
{
  "apiKey": "sk_test_key_123",
  "isActive": true,
  "isBlocked": false,
  "rateLimit": {...},
  "abuse": {...},
  "metadata": {...}
}
```

### 7. Test Usage Endpoint

```bash
curl http://localhost:3000/usage/sk_test_key_123
```

Expected response with usage statistics.

## Automated Testing

### Unit Tests

Create `src/__tests__/stateManager.test.ts`:

```typescript
import { StateManager } from '../state/stateManager';
import { RATE_LIMITS } from '../state/schemas';

describe('StateManager', () => {
  describe('getRateLimitState', () => {
    it('should initialize state for new API key', async () => {
      const state = await StateManager.getRateLimitState('sk_test', 'free');
      
      expect(state.apiKey).toBe('sk_test');
      expect(state.requestCount).toBe(0);
      expect(state.maxRequests).toBe(RATE_LIMITS.free.maxRequests);
    });
  });

  describe('updateRateLimitState', () => {
    it('should increment counter within window', async () => {
      const state = await StateManager.getRateLimitState('sk_test', 'free');
      const updated = await StateManager.updateRateLimitState(state);
      
      expect(updated.requestCount).toBe(1);
    });

    it('should reset counter after window expires', async () => {
      const state = await StateManager.getRateLimitState('sk_test', 'free');
      state.requestCount = 5;
      state.windowStartTime = Date.now() - 11000; // 11 seconds ago
      
      const updated = await StateManager.updateRateLimitState(state);
      
      expect(updated.requestCount).toBe(1);
      expect(updated.windowStartTime).toBeGreaterThan(state.windowStartTime);
    });
  });

  describe('isRateLimitExceeded', () => {
    it('should return true when limit exceeded', () => {
      const state = {
        apiKey: 'sk_test',
        requestCount: 11,
        maxRequests: 10,
        windowStartTime: Date.now(),
        windowDurationMs: 10000,
      };
      
      expect(StateManager.isRateLimitExceeded(state)).toBe(true);
    });

    it('should return false when under limit', () => {
      const state = {
        apiKey: 'sk_test',
        requestCount: 5,
        maxRequests: 10,
        windowStartTime: Date.now(),
        windowDurationMs: 10000,
      };
      
      expect(StateManager.isRateLimitExceeded(state)).toBe(false);
    });
  });

  describe('recordViolation', () => {
    it('should increment violation count', async () => {
      const state = await StateManager.getAbuseState('sk_test');
      const updated = await StateManager.recordViolation(state);
      
      expect(updated.violationCount).toBe(1);
      expect(updated.abuseScore).toBeGreaterThan(0);
    });

    it('should block user after max violations', async () => {
      const state = await StateManager.getAbuseState('sk_test');
      state.violationCount = 2;
      
      const updated = await StateManager.recordViolation(state);
      
      expect(updated.isBlocked).toBe(true);
      expect(updated.blockExpiry).toBeGreaterThan(Date.now());
    });
  });
});
```

Run tests:
```bash
npm test
```

### Integration Tests

Create `src/__tests__/integration.test.ts`:

```typescript
import { handleCheckRequest } from '../api/checkEndpoint';

describe('Rate Limiter Integration', () => {
  const apiKey = 'sk_integration_test';

  it('should allow requests under limit', async () => {
    const response = await handleCheckRequest({
      body: { apiKey, clientId: 'user_1' },
    });
    
    expect(response.allowed).toBe(true);
    expect(response.rateLimitInfo?.remaining).toBeLessThan(10);
  });

  it('should block requests over limit', async () => {
    // Make 11 requests
    for (let i = 0; i < 11; i++) {
      await handleCheckRequest({
        body: { apiKey, clientId: 'user_1' },
      });
    }
    
    const response = await handleCheckRequest({
      body: { apiKey, clientId: 'user_1' },
    });
    
    expect(response.allowed).toBe(false);
    expect(response.reason).toContain('Rate limit exceeded');
  });

  it('should detect abuse and block user', async () => {
    // Trigger 3 violations
    for (let i = 0; i < 3; i++) {
      // Exceed rate limit
      for (let j = 0; j < 12; j++) {
        await handleCheckRequest({
          body: { apiKey, clientId: 'user_1' },
        });
      }
      
      // Wait a bit
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    const response = await handleCheckRequest({
      body: { apiKey, clientId: 'user_1' },
    });
    
    expect(response.allowed).toBe(false);
    expect(response.reason).toContain('blocked');
  });
});
```

### Load Testing

Use Apache Bench or k6:

```bash
# Install k6
brew install k6  # macOS
# or download from https://k6.io

# Create load test script
cat > load-test.js << 'EOF'
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 10 },  // Ramp up to 10 users
    { duration: '1m', target: 10 },   // Stay at 10 users
    { duration: '30s', target: 0 },   // Ramp down
  ],
};

export default function () {
  const payload = JSON.stringify({
    apiKey: 'sk_load_test',
    clientId: 'user_1',
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
    },
  };

  const res = http.post('http://localhost:3000/check', payload, params);

  check(res, {
    'status is 200': (r) => r.status === 200,
    'response has allowed field': (r) => r.json('allowed') !== undefined,
  });
}
EOF

# Run load test
k6 run load-test.js
```

## Monitoring During Tests

### Watch Logs

```bash
# In a separate terminal
motia logs --follow
```

### Monitor Metrics

```bash
# Check request rate
motia metrics --metric requests_per_second

# Check block rate
motia metrics --metric block_rate

# Check average response time
motia metrics --metric avg_response_time
```

## Test Scenarios

### Scenario 1: Normal Usage
- 5 requests per 10 seconds
- All requests should be allowed
- No violations or blocks

### Scenario 2: Burst Traffic
- 20 requests in 1 second
- First 10 allowed, rest blocked
- 1 violation recorded
- No block (under threshold)

### Scenario 3: Sustained Abuse
- 15 requests per second for 30 seconds
- Multiple violations
- User blocked after 3 violations
- Auto-unblock after 60 seconds

### Scenario 4: Multiple Users
- 10 different API keys
- Each makes 5 requests
- All should be allowed
- No interference between users

### Scenario 5: Different Plans
- Free plan: 10 req/10s
- Pro plan: 100 req/10s
- Enterprise: 1000 req/10s
- Each should enforce correct limits

## Debugging Failed Tests

### Check State

```bash
# View current state for API key
curl http://localhost:3000/status/sk_test_key_123
```

### Check Logs

```bash
# View recent errors
motia logs --filter level=ERROR --last 1h

# View specific API key activity
motia logs --filter apiKey=sk_test_key_123
```

### Reset State

```bash
# In development, restart the server to reset state
npm run dev
```

## CI/CD Testing

### GitHub Actions

```yaml
name: Test

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: actions/setup-node@v2
        with:
          node-version: '18'
      - run: npm install
      - run: npm test
      - run: npm run build
```

## Production Testing

### Smoke Tests

After deployment:

```bash
# Test health endpoint
curl https://your-app.motia.app/health

# Test basic functionality
curl -X POST https://your-app.motia.app/check \
  -H "Content-Type: application/json" \
  -d '{"apiKey":"sk_prod_test","clientId":"smoke_test"}'
```

### Canary Testing

Deploy to a subset of users first:

```bash
# Deploy to 10% of traffic
motia deploy --canary 10

# Monitor for 10 minutes
motia logs --follow --deployment canary

# If successful, promote to 100%
motia deploy --promote
```

## Test Checklist

- [ ] Basic rate limiting works
- [ ] Rate limit resets after window
- [ ] Abuse detection triggers correctly
- [ ] Users are blocked after violations
- [ ] Auto-unblock works after cooldown
- [ ] Different plans have different limits
- [ ] Multiple users don't interfere
- [ ] Invalid API keys are rejected
- [ ] Status endpoint returns correct data
- [ ] Usage endpoint returns correct data
- [ ] Background jobs execute on schedule
- [ ] Logs are structured and complete
- [ ] System survives restart (durable state)
- [ ] Load testing passes
- [ ] Error handling works correctly
