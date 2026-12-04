#!/usr/bin/env node
/**
 * AI Vanguard — Local Development Server Wrapper for v2.0 Autonomous Cloud API
 *
 * Wraps `api/ops.js` directly so `npm run ops:server` (:4310) runs the exact same
 * autonomous multi-agent, receptionist, payment, and Telegram logic as Vercel Cloud,
 * backed locally by `server/data/store.json` (or Upstash Redis if configured in `.env`).
 */

import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import opsHandler from '../api/ops.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!process.env.UPSTASH_REDIS_REST_URL && !process.env.SUPABASE_URL) {
  process.env.USE_LOCAL_DISK_STORE = '1';
  process.env.LOCAL_STORE_PATH = path.join(__dirname, 'data', 'store.json');
}

const PORT = Number(process.env.MONITOR_PORT || 4310);
const HOST = process.env.MONITOR_HOST || '0.0.0.0';

const server = http.createServer((req, res) => {
  opsHandler(req, res).catch((err) => {
    console.error('[monitor-api] Fatal request error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: false, error: err?.message || 'Internal Server Error' }));
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(
    `[AI Vanguard Cloud Engine v2.0] Listening on http://localhost:${PORT}/api (Storage: ${
      process.env.UPSTASH_REDIS_REST_URL ? 'Upstash Redis' : 'Local Disk store.json'
    })`
  );
});
