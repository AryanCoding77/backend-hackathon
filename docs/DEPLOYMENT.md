# Deployment Guide

## Production Deployment with Motia

This guide covers deploying the API Rate Limiter & Abuse Detection System to production.

## Prerequisites

- Motia CLI installed
- Production Motia account
- Domain name (optional)

## Deployment Steps

### 1. Build the Project

```bash
npm run build
```

This compiles TypeScript to JavaScript in the `dist/` directory.

### 2. Configure Environment

Create a `.env` file for production:

```env
NODE_ENV=production
MOTIA_REGION=us-east-1
LOG_LEVEL=info
```

### 3. Deploy to Motia

```bash
motia deploy --production
```

Motia handles:
- Infrastructure provisioning
- Load balancing
- Auto-scaling
- SSL certificates
- Monitoring

### 4. Verify Deployment

```bash
# Check deployment status
motia status

# View logs
motia logs --production --follow

# Test endpoints
curl https://your-app.motia.app/health
```

## Configuration

### Rate Limit Plans

Edit `src/state/schemas.ts` to customize plans:

```typescript
export const RATE_LIMITS = {
  free: {
    maxRequests: 10,
    windowDurationMs: 10000,
  },
  pro: {
    maxRequests: 100,
    windowDurationMs: 10000,
  },
  enterprise: {
    maxRequests: 1000,
    windowDurationMs: 10000,
  },
};
```

### Abuse Detection Thresholds

```typescript
export const ABUSE_THRESHOLDS = {
  maxViolations: 3,
  violationWindowMs: 60000,
  blockDurationMs: 60000,
  abuseScoreThreshold: 10,
};
```

### Background Job Schedules

Edit `src/index.ts`:

```typescript
backgroundJobs: [
  {
    name: 'reset-expired-counters',
    schedule: '*/1 * * * *', // Every minute
  },
  {
    name: 'auto-unblock-users',
    schedule: '*/30 * * * * *', // Every 30 seconds
  },
]
```

## Monitoring

### Health Checks

Motia automatically monitors:
- API response times
- Error rates
- Background job execution
- State operation latency

### Custom Alerts

Configure alerts in Motia dashboard:

```yaml
alerts:
  - name: High Block Rate
    condition: block_rate > 10%
    action: email
    
  - name: Background Job Failure
    condition: job_failure_count > 3
    action: slack
```

### Metrics Dashboard

Access metrics at: `https://dashboard.motia.app/your-app`

Key metrics:
- Requests per second
- Rate limit hit rate
- Abuse detection rate
- Block rate
- Average response time

## Scaling

Motia automatically scales based on:
- Request volume
- CPU usage
- Memory usage

Manual scaling:

```bash
# Scale to specific instance count
motia scale --instances 5

# Auto-scale configuration
motia scale --auto --min 2 --max 10
```

## Backup & Recovery

### State Backup

Motia automatically backs up durable state:
- Continuous backups
- Point-in-time recovery
- Cross-region replication

### Restore from Backup

```bash
motia restore --timestamp 2024-01-15T10:30:00Z
```

## Security

### API Key Management

Store API keys securely:

```bash
# Add secret
motia secrets add API_MASTER_KEY=your-secret-key

# Use in code
const masterKey = process.env.API_MASTER_KEY;
```

### Rate Limit Protection

The system itself is protected by:
- DDoS protection (Motia built-in)
- Request validation
- Abuse detection

### HTTPS

Motia provides automatic HTTPS:
- Free SSL certificates
- Auto-renewal
- TLS 1.3

## Troubleshooting

### High Latency

```bash
# Check state operation times
motia logs --filter event=state_operation --production

# Analyze slow requests
motia analyze --slow-requests
```

### Background Job Failures

```bash
# View failed jobs
motia logs --filter level=ERROR --filter job=*

# Retry failed jobs
motia jobs retry --failed
```

### State Inconsistencies

```bash
# Validate state
motia state validate

# Repair if needed
motia state repair
```

## Cost Optimization

### Reduce Background Job Frequency

If costs are high, reduce job frequency:

```typescript
// From every 30 seconds to every 5 minutes
schedule: '*/5 * * * *'
```

### Optimize State Operations

Batch state operations:

```typescript
// Instead of individual updates
const states = await Promise.all([
  StateManager.getRateLimitState(key1),
  StateManager.getRateLimitState(key2),
]);
```

## Rollback

If deployment fails:

```bash
# Rollback to previous version
motia rollback

# Rollback to specific version
motia rollback --version v1.2.3
```

## CI/CD Integration

### GitHub Actions

```yaml
name: Deploy to Motia

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: actions/setup-node@v2
      - run: npm install
      - run: npm run build
      - run: motia deploy --production
        env:
          MOTIA_TOKEN: ${{ secrets.MOTIA_TOKEN }}
```

## Support

- Documentation: https://docs.motia.dev
- Community: https://community.motia.dev
- Support: support@motia.dev
