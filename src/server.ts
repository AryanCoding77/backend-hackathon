/**
 * Express Server Implementation
 * This demonstrates the Motia concepts using Express as the runtime
 */

import express, { Request, Response } from 'express';
import { handleCheckRequest } from './api/checkEndpoint';
import { handleStatusRequest } from './api/statusEndpoint';
import { handleUsageRequest } from './api/usageEndpoint';
import { resetExpiredCounters } from './background/counterReset';
import { autoUnblockExpiredUsers } from './background/autoUnblock';
import { Logger } from './utils/logger';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Request logging middleware
app.use((req, res, next) => {
  Logger.info('incoming_request', {
    method: req.method,
    path: req.path,
    timestamp: Date.now(),
  });
  next();
});

// API Routes
app.post('/check', async (req: Request, res: Response) => {
  try {
    const response = await handleCheckRequest(req);
    res.json(response);
  } catch (error: any) {
    Logger.error('check_endpoint_error', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

app.get('/status/:apiKey', async (req: Request, res: Response) => {
  try {
    const response = await handleStatusRequest(req);
    res.json(response);
  } catch (error: any) {
    Logger.error('status_endpoint_error', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

app.get('/usage/:apiKey', async (req: Request, res: Response) => {
  try {
    const response = await handleUsageRequest(req);
    res.json(response);
  } catch (error: any) {
    Logger.error('usage_endpoint_error', { error: error.message });
    res.status(500).json({ error: error.message });
  }
});

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'healthy', timestamp: Date.now() });
});

// Background Jobs (simulating Motia's scheduled steps)
// In production Motia, these would be handled by the runtime
setInterval(() => {
  resetExpiredCounters({
    intervalMs: 60000,
    batchSize: 100,
  }).catch((error) => {
    Logger.error('counter_reset_job_error', { error: error.message });
  });
}, 60000); // Every 1 minute

setInterval(() => {
  autoUnblockExpiredUsers({
    checkIntervalMs: 30000,
  }).catch((error) => {
    Logger.error('auto_unblock_job_error', { error: error.message });
  });
}, 30000); // Every 30 seconds

// Start server
app.listen(PORT, () => {
  Logger.info('application_starting', {
    name: 'rate-limiter-saas',
    version: '1.0.0',
    port: PORT,
  });

  Logger.info('application_ready', {
    routes: ['POST /check', 'GET /status/:apiKey', 'GET /usage/:apiKey', 'GET /health'],
    backgroundJobs: ['reset-expired-counters', 'auto-unblock-users'],
  });

  console.log(`\n🚀 Server running on http://localhost:${PORT}`);
  console.log(`\n📚 Try these endpoints:`);
  console.log(`   POST http://localhost:${PORT}/check`);
  console.log(`   GET  http://localhost:${PORT}/status/sk_test_key`);
  console.log(`   GET  http://localhost:${PORT}/usage/sk_test_key`);
  console.log(`   GET  http://localhost:${PORT}/health`);
  console.log(`\n📖 See examples/api-examples.http for request examples\n`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  Logger.info('application_shutting_down', {});
  process.exit(0);
});
