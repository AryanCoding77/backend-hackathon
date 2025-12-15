/**
 * Motia Runtime Entry Point
 * 
 * This file starts the Motia runtime simulator.
 * In production, the Motia CLI would handle this.
 * 
 * For hackathon demonstration, we simulate the runtime
 * to show how the Motia application executes.
 */

import { MotiaRuntime } from './motia/simulator';
import app from './index';

// Start Motia Runtime
const runtime = new MotiaRuntime(app);
runtime.start(3000);

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('\n[Motia] Shutting down...');
  runtime.stop();
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('\n[Motia] Shutting down...');
  runtime.stop();
  process.exit(0);
});
