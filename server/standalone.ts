import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type {Request, Response} from 'express';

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

function openDesktopWindow(port: number): void {
  const safePort = Number.isInteger(port) && port > 0 && port < 65536 ? port : 3000;
  const targetUrl = `http://localhost:${safePort}`;

  if (process.platform === 'win32') {
    const candidates = [
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    ];

    for (const browserPath of candidates) {
      if (fs.existsSync(browserPath)) {
        const child = spawn(browserPath, [`--app=${targetUrl}`, '--window-size=1360,860'], {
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

function checkExistingInstance(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/api/auth/status`, {timeout: 1500}, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function bootStandalone(): Promise<void> {
  const dataDir = resolveWritableDataDir();
  process.env.QUANLUC_STANDALONE = '1';
  process.env.QUANLUC_DATA_DIR = dataDir;
  process.env.NODE_ENV = 'production';

  const {app, server, PORT, getLocalLanUrls} = await import('../server.ts');

  // Load SEA embedded frontend assets (or fall back to ./dist on disk)
  let seaModule: {isSea: () => boolean; getRawAsset: (key: string) => ArrayBuffer} | null = null;
  try {
    seaModule = (await import('node:sea')) as unknown as {
      isSea: () => boolean;
      getRawAsset: (key: string) => ArrayBuffer;
    };
  } catch {
    seaModule = null;
  }

  const assetCache = new Map<string, Buffer>();
  const useSeaAssets = Boolean(seaModule && seaModule.isSea());

  if (useSeaAssets && seaModule) {
    const manifestBuf = Buffer.from(seaModule.getRawAsset('asset-manifest.json'));
    const assetKeys = JSON.parse(manifestBuf.toString('utf8')) as string[];
    for (const key of assetKeys) {
      assetCache.set(key, Buffer.from(seaModule.getRawAsset(key)));
    }

    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({error: 'Không tìm thấy endpoint.'});
        return;
      }
      const reqPath = req.path === '/' ? '/index.html' : req.path;
      const direct = assetCache.get(reqPath);
      if (direct) {
        const ext = path.extname(reqPath).toLowerCase();
        res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
        res.send(direct);
        return;
      }
      const indexHtml = assetCache.get('/index.html');
      if (indexHtml) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(indexHtml);
        return;
      }
      res.status(404).send('Not Found');
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use((await import('express')).default.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Check if already running on default port
  if (await checkExistingInstance(PORT)) {
    console.log('==============================================================');
    console.log('  TRUONG SI QUAN CONG BINH - QUAN LY THE LUC QUAN NHAN');
    console.log('  Phan mem dang chay san tai http://localhost:' + PORT);
    console.log('  Dang mo cua so ung dung...');
    console.log('==============================================================');
    openDesktopWindow(PORT);
    setTimeout(() => process.exit(0), 1500);
    return;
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
    console.log('  PHAN MEM QUAN LY THE LUC QUAN NHAN NOI BO (v1.0.0)');
    console.log('--------------------------------------------------------------');
    console.log(`  May chu cuc bo : http://localhost:${PORT}`);
    console.log(`  Chia se LAN    : ${lanUrls.join(' | ')}`);
    console.log(`  Du lieu SQLite : ${path.join(dataDir, 'quanluc.db')}`);
    console.log('--------------------------------------------------------------');
    console.log('  LUU Y: Giu cua so nay mo khi cac may trong mang LAN dang su dung.');
    console.log('         Dong cua so nay de tat may chu an toan.');
    console.log('==============================================================');
    openDesktopWindow(PORT);
  });
}

bootStandalone().catch((err) => {
  console.error('Khong the khoi dong ung dung:', err);
  process.exit(1);
});
