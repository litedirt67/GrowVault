export interface DownloadBundleInput {
  target: string;
  originUrl: string;
  serverCode?: string;
  serverName?: string;
  motd?: string;
  gemMultiplier?: number;
  speedMultiplier?: number;
  maxPlayers?: number;
  freeBuild?: boolean;
  botCount?: number;
}

export function buildDownloadableAsset(input: DownloadBundleInput): {
  filename: string;
  contentType: string;
  body: string;
} | null {
  const safeOrigin = input.originUrl.replace(/["'`\r\n]/g, '').slice(0, 200) || 'http://localhost:3000';
  const safeCode = (input.serverCode || 'OFFICIAL').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'OFFICIAL';
  const safeName = (input.serverName || 'My GrowVault Private Server').replace(/["'`\r\n]/g, '').slice(0, 48);
  const safeMotd = (input.motd || 'Selamat datang di Private Server GrowVault!').replace(/["'`\r\n]/g, '').slice(0, 140);
  const gemRate = Number.isFinite(input.gemMultiplier) ? Math.max(0.5, Math.min(10, Number(input.gemMultiplier))) : 2;
  const speedRate = Number.isFinite(input.speedMultiplier) ? Math.max(0.75, Math.min(2.2, Number(input.speedMultiplier))) : 1.1;
  const maxPlayers = Number.isFinite(input.maxPlayers) ? Math.max(2, Math.min(50, Math.round(Number(input.maxPlayers)))) : 20;
  const freeBuild = input.freeBuild !== false;
  const botCount = Number.isFinite(input.botCount) ? Math.max(0, Math.min(8, Math.round(Number(input.botCount)))) : 3;

  switch (input.target) {
    case 'windows-launcher': {
      const targetUrl = `${safeOrigin}/?server=${encodeURIComponent(safeCode)}&autostart=1`;
      return {
        filename: `GrowVault-App-${safeCode}.bat`,
        contentType: 'application/octet-stream',
        body: [
          '@echo off',
          'title GrowVault Desktop App Launcher',
          'echo ===========================================',
          'echo   GrowVault Desktop App Launcher (Windows)',
          `echo   Private Server: ${safeCode}`,
          'echo ===========================================',
          `set "APP_URL=${targetUrl}"`,
          'where msedge >nul 2>nul && (start "" msedge --app="%APP_URL%" --window-size=1280,760 & exit /b)',
          'where chrome >nul 2>nul && (start "" chrome --app="%APP_URL%" --window-size=1280,760 & exit /b)',
          'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%APP_URL%" --window-size=1280,760 & exit /b)',
          'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app="%APP_URL%" --window-size=1280,760 & exit /b)',
          'echo Membuka GrowVault di browser default...',
          'start "" "%APP_URL%"',
          '',
        ].join('\r\n'),
      };
    }

    case 'unix-launcher': {
      const targetUrl = `${safeOrigin}/?server=${encodeURIComponent(safeCode)}&autostart=1`;
      return {
        filename: `GrowVault-App-${safeCode}.sh`,
        contentType: 'application/x-sh',
        body: [
          '#!/usr/bin/env bash',
          '# GrowVault Native App Mode Launcher (macOS / Linux / Termux)',
          `APP_URL="${targetUrl}"`,
          'echo "============================================"',
          'echo "  GrowVault App Launcher (macOS/Linux/Termux)"',
          `echo "  Server Code: ${safeCode}"`,
          'echo "============================================"',
          'if command -v termux-wake-lock >/dev/null 2>&1; then',
          '  termux-wake-lock || true',
          'fi',
          'if command -v termux-open-url >/dev/null 2>&1; then',
          '  termux-open-url "$APP_URL"',
          'elif [ "$(uname)" = "Darwin" ]; then',
          '  if [ -d "/Applications/Google Chrome.app" ]; then',
          '    open -na "Google Chrome" --args --app="$APP_URL" --window-size=1280,760',
          '  else',
          '    open "$APP_URL"',
          '  fi',
          'elif command -v google-chrome >/dev/null 2>&1; then',
          '  exec google-chrome --app="$APP_URL" --window-size=1280,760',
          'elif command -v chromium >/dev/null 2>&1; then',
          '  exec chromium --app="$APP_URL" --window-size=1280,760',
          'else',
          '  xdg-open "$APP_URL" || echo "Buka manual: $APP_URL"',
          'fi',
          '',
        ].join('\n'),
      };
    }

    case 'server-config': {
      const configJson = JSON.stringify(
        {
          code: safeCode,
          name: safeName,
          port: 3000,
          host: '0.0.0.0',
          settings: {
            motd: safeMotd,
            gemMultiplier: gemRate,
            speedMultiplier: speedRate,
            gravityScale: 1,
            freeBuild,
            startingGems: 1000,
            botCount,
            maxPlayers,
            defaultWorld: 'START',
          },
          clientUrl: safeOrigin,
        },
        null,
        2
      );
      return {
        filename: `growvault-server-config-${safeCode}.json`,
        contentType: 'application/json; charset=utf-8',
        body: configJson,
      };
    }

    case 'private-server': {
      // Zero-dependency standalone Node.js Private Server (HTTP + RFC6455 WebSocket + LAN discovery)
      const script = `#!/usr/bin/env node
/**
 * GrowVault Standalone Private Server (Zero Dependencies!)
 * Run: node growvault-private-server.mjs
 * Requirements: Node.js 18+ (no npm install needed)
 */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';

const PORT = Number(process.env.PORT || 3001);
const HOST = '0.0.0.0';
const CONFIG_PATH = './growvault-server-config.json';

let config = {
  code: ${JSON.stringify(safeCode)},
  name: ${JSON.stringify(safeName)},
  motd: ${JSON.stringify(safeMotd)},
  gemMultiplier: ${gemRate},
  speedMultiplier: ${speedRate},
  maxPlayers: ${maxPlayers},
  freeBuild: ${freeBuild},
  botCount: ${botCount},
};

if (fs.existsSync(CONFIG_PATH)) {
  try {
    config = { ...config, ...JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) };
  } catch {}
}

const players = new Map();
const worldTiles = new Map();

function broadcast(payload, excludeId) {
  const frame = encodeWsFrame(JSON.stringify(payload));
  for (const [id, p] of players.entries()) {
    if (id !== excludeId && !p.socket.destroyed) {
      p.socket.write(frame);
    }
  }
}

function encodeWsFrame(text) {
  const buf = Buffer.from(text, 'utf8');
  if (buf.length < 126) {
    return Buffer.concat([Buffer.from([0x81, buf.length]), buf]);
  }
  const header = Buffer.alloc(4);
  header[0] = 0x81;
  header[1] = 126;
  header.writeUInt16BE(buf.length, 2);
  return Buffer.concat([header, buf]);
}

function decodeWsFrames(buffer) {
  const messages = [];
  let offset = 0;
  while (offset + 2 <= buffer.length) {
    const opcode = buffer[offset] & 0x0f;
    const masked = (buffer[offset + 1] & 0x80) !== 0;
    let len = buffer[offset + 1] & 0x7f;
    offset += 2;
    if (len === 126) {
      if (offset + 2 > buffer.length) break;
      len = buffer.readUInt16BE(offset);
      offset += 2;
    } else if (len === 127) {
      break;
    }
    const mask = masked ? buffer.subarray(offset, offset + 4) : null;
    if (masked) offset += 4;
    if (offset + len > buffer.length) break;
    const payload = Buffer.from(buffer.subarray(offset, offset + len));
    offset += len;
    if (mask) {
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
    }
    if (opcode === 0x01) messages.push(payload.toString('utf8'));
    if (opcode === 0x08) messages.push('__CLOSE__');
  }
  return messages;
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.url === '/api/health') {
    res.end(JSON.stringify({ ok: true, server: config.name, code: config.code, online: players.size }));
    return;
  }
  if (req.url === '/api/status') {
    res.end(JSON.stringify({
      ...config,
      online: players.size,
      players: Array.from(players.values()).map((p) => ({ id: p.id, name: p.name, world: p.world })),
      savedTiles: worldTiles.size,
    }));
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(\`<!doctype html><body style="font-family:sans-serif;background:#071924;color:#e8f9ff;padding:32px">
    <h1>GrowVault Private Server: \${config.name}</h1>
    <p>Code: <b>\${config.code}</b> | Online: <b>\${players.size}/\${config.maxPlayers}</b> | Gems x\${config.gemMultiplier}</p>
    <p>MOTD: \${config.motd}</p>
    <p>WebSocket Endpoint: <code>ws://localhost:\${PORT}/ws</code></p>
  </body>\`);
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\\r\\n' +
    'Upgrade: websocket\\r\\n' +
    'Connection: Upgrade\\r\\n' +
    'Sec-WebSocket-Accept: ' + accept + '\\r\\n\\r\\n'
  );
  const id = 'p_' + crypto.randomBytes(4).toString('hex');
  const peer = { id, socket, name: 'Player', world: 'START', x: 0, y: 0 };
  players.set(id, peer);

  socket.on('data', (chunk) => {
    for (const raw of decodeWsFrames(chunk)) {
      if (raw === '__CLOSE__') { socket.end(); return; }
      try {
        const msg = JSON.parse(raw);
        if (msg.type === 'join') {
          peer.name = String(msg.name || 'Player').slice(0, 24);
          peer.world = String(msg.worldName || 'START').toUpperCase().slice(0, 20);
          broadcast({ type: 'player:join', player: { id, name: peer.name, x: msg.x || 0, y: msg.y || 0 } }, id);
        } else if (msg.type === 'move') {
          peer.x = Number(msg.x) || 0;
          peer.y = Number(msg.y) || 0;
          broadcast({ type: 'player:move', id, x: peer.x, y: peer.y, facing: msg.facing || 1, name: peer.name }, id);
        } else if (msg.type === 'tile:update') {
          const k = \`\${peer.world}:\${msg.tx},\${msg.ty}\`;
          worldTiles.set(k, { fg: msg.fg, bg: msg.bg });
          broadcast({ type: 'tile:update', tx: msg.tx, ty: msg.ty, fg: msg.fg, bg: msg.bg, by: peer.name }, id);
        } else if (msg.type === 'chat') {
          broadcast({ type: 'chat', id, sender: peer.name, text: String(msg.text || '').slice(0, 160), timestamp: Date.now() });
        }
      } catch {}
    }
  });

  socket.on('close', () => {
    players.delete(id);
    broadcast({ type: 'player:leave', id, name: peer.name });
  });
});

server.listen(PORT, HOST, () => {
  console.log('===============================================');
  console.log('  GrowVault Standalone Private Server Running!');
  console.log(\`  Name  : \${config.name} (\${config.code})\`);
  console.log(\`  Local : http://localhost:\${PORT}\`);
  for (const ifaces of Object.values(os.networkInterfaces())) {
    for (const n of ifaces || []) {
      if (n.family === 'IPv4' && !n.internal) {
        console.log(\`  LAN   : http://\${n.address}:\${PORT}\`);
      }
    }
  }
  console.log('===============================================');
});
`;
      return {
        filename: 'growvault-private-server.mjs',
        contentType: 'application/javascript; charset=utf-8',
        body: script,
      };
    }

    case 'readme': {
      return {
        filename: 'GrowVault-Private-Server-Guide.md',
        contentType: 'text/markdown; charset=utf-8',
        body: [
          `# GrowVault App & Private Server Guide (${safeCode})`,
          '',
          '## 1. Install Sebagai Aplikasi Standalone (Web App / PWA)',
          '- **Chrome / Edge Desktop**: Klik tombol **Install App** di GrowVault atau ikon (+) di address bar.',
          '- **Android (Chrome)**: Ketuk menu titik tiga -> **Install app** / **Tambahkan ke Layar Utama**.',
          '- **iPhone / iPad (Safari)**: Ketuk **Share** -> **Add to Home Screen**.',
          '- **Windows Launcher (.bat)**: Jalankan `GrowVault-App-' + safeCode + '.bat` untuk membuka jendela aplikasi frameless.',
          '- **macOS / Linux / Termux (.sh)**: Jalankan `bash GrowVault-App-' + safeCode + '.sh`.',
          '',
          '## 2. Host Private Server Sendiri (Tanpa npm install)',
          '1. Pastikan Node.js 18+ sudah terpasang.',
          '2. Unduh `growvault-private-server.mjs` dari halaman **App & Server**.',
          '3. Jalankan perintah: `node growvault-private-server.mjs`',
          '4. Bagikan alamat LAN (`http://IP-LOKAL:3001`) atau link Cloudflare Tunnel kepada teman.',
          '',
          '## 3. Private Server Cloud Langsung di Web',
          `- Link Invite: ${safeOrigin}/?server=${encodeURIComponent(safeCode)}&autostart=1`,
          `- MOTD: ${safeMotd}`,
          `- Rates: Gems x${gemRate} · Speed x${speedRate} · Max Players ${maxPlayers} · Bots ${botCount}`,
          '',
        ].join('\n'),
      };
    }

    default:
      return null;
  }
}
