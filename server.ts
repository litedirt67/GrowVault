import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createApiRouter } from './src/server/routes/apiRouter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();

  // Enable single-hop proxy IP trust for accurate rate limiting & brute-force checks
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Lightweight security headers (omit X-Frame-Options so iframe preview stays allowed)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Tight JSON body size guard to block payload-bloat DoS
  app.use(express.json({ limit: '64kb' }));

  // Mount rate-limited, encrypted API routes
  app.use('/api', createApiRouter());

  // Malformed JSON error guard
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err) {
      res.status(400).json({ error: 'Format JSON tidak valid.' });
      return;
    }
    next(err);
  });

  const distDir = path.resolve(__dirname, 'dist');
  const shouldServeStatic = isProd && fs.existsSync(path.join(distDir, 'index.html'));

  if (shouldServeStatic) {
    app.use(express.static(distDir, { maxAge: '1h', index: false }));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const http = await import('node:http');
  const { privateServerHub } = await import('./src/server/realtime/privateServer.ts');
  const server = http.createServer(app);
  privateServerHub.attachWebSocket(server);

  server.listen(PORT, HOST, () => {
    console.log(`GrowVault server running on http://localhost:${PORT} (${shouldServeStatic ? 'production' : 'dev'}) [WS /ws ready]`);
    const nets = os.networkInterfaces();
    const lanAddrs: string[] = [];
    for (const ifaces of Object.values(nets)) {
      for (const n of ifaces ?? []) {
        if (n.family === 'IPv4' && !n.internal) {
          lanAddrs.push(n.address);
        }
      }
    }
    if (lanAddrs.length > 0) {
      console.log(`Open World LAN (Wi-Fi/Hotspot): ${lanAddrs.map((ip) => `http://${ip}:${PORT}`).join(', ')}`);
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start GrowVault server:', err);
  process.exit(1);
});
