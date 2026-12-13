import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type {Request, Response} from 'express';

declare const __QUANLUC_BUILD_ID__: string | undefined;

const APP_BUILD_ID =
  typeof __QUANLUC_BUILD_ID__ === 'string'
    ? __QUANLUC_BUILD_ID__
    : process.env.QUANLUC_BUILD_ID || 'v1.0.0-local';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const STANDALONE_NETWORK_ONLY_SW = `// TSQCB Standalone Cache-Killer Service Worker (${APP_BUILD_ID})
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    } catch (_) {}
    await self.clients.claim();
    try {
      await self.registration.unregister();
    } catch (_) {}
    try {
      const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windowClients) {
        try {
          await client.navigate(client.url);
        } catch (_) {}
      }
    } catch (_) {}
  })());
});
self.addEventListener('fetch', () => {
  // Always bypass SW cache on local .exe server so updated builds load immediately
});
`;

function setNoCacheHeaders(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

function resolveWritableDataDir(): string {
  const exeDir = path.dirname(process.execPath);
  const portableDir = path.join(exeDir, 'data');
  try {
    if (!fs.existsSync(portableDir)) {
      fs.mkdirSync(portableDir, {recursive: true});
    }
    const probe = path.join(portableDir, '.write-probe');
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    return portableDir;
  } catch {
    const base = process.env.LOCALAPPDATA || os.homedir();
    const fallbackDir = path.join(base, 'QuanLyTheLuc-TSQCB', 'data');
    if (!fs.existsSync(fallbackDir)) {
      fs.mkdirSync(fallbackDir, {recursive: true});
    }
    return fallbackDir;
  }
}

function openDesktopWindow(port: number, dataDir: string): void {
  const safePort = Number.isInteger(port) && port > 0 && port < 65536 ? port : 3000;
  // Use 127.0.0.1 + dedicated isolated browser profile so legacy Edge/Chrome SW caches never shadow new .exe builds
  const targetUrl = `http://127.0.0.1:${safePort}/?v=${encodeURIComponent(APP_BUILD_ID)}`;

  if (process.platform === 'win32') {
    const candidates = [
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    ];

    const browserProfileDir = path.join(dataDir, 'browser-profile');
    try {
      if (!fs.existsSync(browserProfileDir)) {
        fs.mkdirSync(browserProfileDir, {recursive: true});
      }
    } catch {
      // Fall back to default profile if directory creation fails
    }

    for (const browserPath of candidates) {
      if (fs.existsSync(browserPath)) {
        const args = [
          `--app=${targetUrl}`,
          '--window-size=1360,860',
          '--no-first-run',
          '--no-default-browser-check',
        ];
        if (fs.existsSync(browserProfileDir)) {
          args.push(`--user-data-dir=${browserProfileDir}`);
        }
        const child = spawn(browserPath, args, {
          detached: true,
          stdio: 'ignore',
          shell: false,
        });
        child.unref();
        return;
      }
    }

    // Fallback to default Windows browser
    const fallback = spawn('cmd.exe', ['/c', 'start', '', targetUrl], {
      detached: true,
      stdio: 'ignore',
      shell: false,
    });
    fallback.unref();
    return;
  }

  if (process.platform === 'darwin') {
    const child = spawn('open', [targetUrl], {detached: true, stdio: 'ignore', shell: false});
    child.unref();
  }
}

interface ExistingInstanceInfo {
  running: boolean;
  buildId: string | null;
}

function checkExistingInstance(port: number): Promise<ExistingInstanceInfo> {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/api/auth/status`, {timeout: 1500}, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        resolve({running: false, buildId: null});
        return;
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body) as {buildId?: string};
          resolve({running: true, buildId: typeof parsed.buildId === 'string' ? parsed.buildId : null});
        } catch {
          resolve({running: true, buildId: null});
        }
      });
    });
    req.on('error', () => resolve({running: false, buildId: null}));
    req.on('timeout', () => {
      req.destroy();
      resolve({running: false, buildId: null});
    });
  });
}

function requestGracefulUpgradeShutdown(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: '/api/system/shutdown-for-upgrade',
        method: 'POST',
        timeout: 1500,
      },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
    req.end();
  });
}

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => resolve(false));
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, '0.0.0.0');
  });
}

async function findAvailablePort(startPort: number, maxAttempts = 20): Promise<number> {
  for (let offset = 0; offset < maxAttempts; offset++) {
    const candidate = startPort + offset;
    if (await isPortAvailable(candidate)) {
      return candidate;
    }
  }
  return startPort;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function loadSeaModule(): Promise<{isSea: () => boolean; getRawAsset: (key: string) => ArrayBuffer} | null> {
  // Prefer synchronous require('node:sea') inside Node.js CJS Single Executable Applications
  try {
    if (typeof require === 'function') {
      const mod = require('node:sea') as {isSea?: () => boolean; getRawAsset?: (key: string) => ArrayBuffer};
      if (mod && typeof mod.isSea === 'function' && typeof mod.getRawAsset === 'function') {
        return mod as {isSea: () => boolean; getRawAsset: (key: string) => ArrayBuffer};
      }
    }
  } catch {
    // Fall through to dynamic import
  }

  try {
    const mod = (await import('node:sea')) as unknown as {
      isSea?: () => boolean;
      getRawAsset?: (key: string) => ArrayBuffer;
    };
    if (mod && typeof mod.isSea === 'function' && typeof mod.getRawAsset === 'function') {
      return mod as {isSea: () => boolean; getRawAsset: (key: string) => ArrayBuffer};
    }
  } catch {
    return null;
  }
  return null;
}

async function bootStandalone(): Promise<void> {
  const dataDir = resolveWritableDataDir();
  const desiredPort = Number(process.env.PORT || 3000);
  let activePort = desiredPort;
  let replacedOldBuildPort: number | null = null;

  // Check if an instance is already running BEFORE importing server.ts so PORT & LAN URLs stay accurate
  const existing = await checkExistingInstance(desiredPort);
  if (existing.running) {
    if (existing.buildId === APP_BUILD_ID) {
      console.log('==============================================================');
      console.log('  TRUONG SI QUAN CONG BINH - QUAN LY THE LUC QUAN NHAN');
      console.log(`  Phan mem (${APP_BUILD_ID}) dang chay san tai http://127.0.0.1:${desiredPort}`);
      console.log('  Dang mo cua so ung dung...');
      console.log('==============================================================');
      openDesktopWindow(desiredPort, dataDir);
      setTimeout(() => process.exit(0), 1500);
      return;
    }

    // Different (older) version is occupying desiredPort — ask it to yield cleanly first
    console.log('==============================================================');
    console.log(`  Phat hien phien ban khac (${existing.buildId || 'ban cu'}) dang chay tren cong ${desiredPort}.`);
    const shutdownAccepted = await requestGracefulUpgradeShutdown(desiredPort);
    if (shutdownAccepted) {
      for (let i = 0; i < 15; i++) {
        await delay(150);
        if (await isPortAvailable(desiredPort)) break;
      }
    }

    if (!(await isPortAvailable(desiredPort))) {
      // Legacy .exe without upgrade handoff is still running: pick next free port so new version opens immediately!
      activePort = await findAvailablePort(desiredPort + 1, 20);
      replacedOldBuildPort = desiredPort;
      console.log(`  Cong ${desiredPort} van dang bi ban cu giu -> Tu dong chay phien ban moi tren cong ${activePort}!`);
      console.log(`  (Khuyen nghi dong cua so ban cu tren cong ${desiredPort} de tranh nham lan)`);
    }
    console.log('==============================================================');
  }

  process.env.QUANLUC_STANDALONE = '1';
  process.env.QUANLUC_DATA_DIR = dataDir;
  process.env.QUANLUC_BUILD_ID = APP_BUILD_ID;
  process.env.PORT = String(activePort);
  process.env.NODE_ENV = 'production';

  const {app, server, PORT, getLocalLanUrls} = await import('../server.ts');

  // Allow future newer .exe builds on the same machine to cleanly request port handoff
  app.post('/api/system/shutdown-for-upgrade', (req: Request, res: Response) => {
    const remote = req.socket.remoteAddress || '';
    const isLocal = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
    if (!isLocal) {
      res.status(403).json({error: 'Forbidden'});
      return;
    }
    res.json({ok: true, buildId: APP_BUILD_ID});
    setTimeout(() => {
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 500).unref();
    }, 100);
  });

  // Load SEA embedded frontend assets (or fall back to ./dist on disk when running unpackaged)
  const seaModule = await loadSeaModule();
  const assetCache = new Map<string, Buffer>();
  const useSeaAssets = Boolean(seaModule && seaModule.isSea());

  if (useSeaAssets && seaModule) {
    const manifestBuf = Buffer.from(seaModule.getRawAsset('asset-manifest.json'));
    const assetKeys = JSON.parse(manifestBuf.toString('utf8')) as string[];
    for (const key of assetKeys) {
      assetCache.set(key, Buffer.from(seaModule.getRawAsset(key)));
    }
    console.log(`[SEA] Da nap ${assetCache.size} tep giao dien nhung (Build: ${APP_BUILD_ID})`);

    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({error: 'Không tìm thấy endpoint.'});
        return;
      }

      // Always serve cache-clearing network-only Service Worker in standalone .exe mode
      if (req.path === '/sw.js' || req.path === '/dev-sw.js') {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        setNoCacheHeaders(res);
        res.send(STANDALONE_NETWORK_ONLY_SW);
        return;
      }

      const reqPath = req.path === '/' ? '/index.html' : req.path;
      const direct = assetCache.get(reqPath);
      if (direct) {
        const ext = path.extname(reqPath).toLowerCase();
        res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
        if (
          reqPath === '/index.html' ||
          reqPath === '/manifest.webmanifest' ||
          reqPath === '/registerSW.js'
        ) {
          setNoCacheHeaders(res);
          if (reqPath === '/index.html') {
            res.setHeader('Clear-Site-Data', '"cache"');
          }
        } else if (reqPath.startsWith('/assets/index-')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
        res.send(direct);
        return;
      }
      const indexHtml = assetCache.get('/index.html');
      if (indexHtml) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        setNoCacheHeaders(res);
        res.setHeader('Clear-Site-Data', '"cache"');
        res.send(indexHtml);
        return;
      }
      res.status(404).send('Not Found');
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.get(['/sw.js', '/dev-sw.js'], (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      setNoCacheHeaders(res);
      res.send(STANDALONE_NETWORK_ONLY_SW);
    });
    app.use((await import('express')).default.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      setNoCacheHeaders(res);
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Cong ${PORT} dang duoc ung dung khac su dung. Vui long thu lai voi PORT khac.`);
      process.exit(1);
    }
    console.error('Loi khoi chay may chu:', err);
    process.exit(1);
  });

  server.listen(PORT, '0.0.0.0', () => {
    const lanUrls = getLocalLanUrls();
    console.log('==============================================================');
    console.log('  TRUONG SI QUAN CONG BINH');
    console.log('  KY LUAT - CHINH QUY - TINH NHUE - HIEN DAI');
    console.log(`  PHAN MEM QUAN LY THE LUC QUAN NHAN NOI BO (${APP_BUILD_ID})`);
    console.log('--------------------------------------------------------------');
    console.log(`  May chu cuc bo : http://127.0.0.1:${PORT}`);
    console.log(`  Chia se LAN    : ${lanUrls.join(' | ')}`);
    console.log(`  Du lieu SQLite : ${path.join(dataDir, 'quanluc.db')}`);
    if (replacedOldBuildPort !== null) {
      console.log(`  LUU Y NANG CAP : Ban cu dang giu cong ${replacedOldBuildPort}, ban moi chay cong ${PORT}.`);
    }
    console.log('--------------------------------------------------------------');
    console.log('  LUU Y: Giu cua so nay mo khi cac may trong mang LAN dang su dung.');
    console.log('         Dong cua so nay de tat may chu an toan.');
    console.log('==============================================================');
    openDesktopWindow(PORT, dataDir);
  });
}

bootStandalone().catch((err) => {
  console.error('Khong the khoi dong ung dung:', err);
  process.exit(1);
});
