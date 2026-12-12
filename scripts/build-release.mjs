import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {build} from 'esbuild';

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, 'dist');
const BUILD_DIR = path.join(ROOT, 'build-sea');
const RELEASE_DIR = path.join(ROOT, 'release');
const NODE_VERSION = process.version; // e.g. v22.23.5
const WIN_ZIP_NAME = `node-${NODE_VERSION}-win-x64.zip`;
const WIN_ZIP_URL = `https://nodejs.org/dist/${NODE_VERSION}/${WIN_ZIP_NAME}`;
const WIN_ZIP_PATH = path.join(BUILD_DIR, WIN_ZIP_NAME);
const WIN_NODE_EXE = path.join(BUILD_DIR, `node-${NODE_VERSION}-win-x64`, 'node.exe');
const FINAL_EXE_PATH = path.join(RELEASE_DIR, 'QuanLyTheLuc-TSQCB.exe');

function walkFiles(dir, baseDir = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, baseDir));
    } else if (entry.isFile()) {
      const rel = '/' + path.relative(baseDir, full).split(path.sep).join('/');
      results.push({key: rel, absPath: full});
    }
  }
  return results;
}

async function main() {
  fs.mkdirSync(BUILD_DIR, {recursive: true});
  fs.mkdirSync(RELEASE_DIR, {recursive: true});

  console.log('[1/6] Building production frontend (vite build)...');
  execFileSync('npx', ['vite', 'build'], {cwd: ROOT, stdio: 'inherit'});

  console.log('[2/6] Indexing dist/ assets for embedding inside .exe...');
  const distFiles = walkFiles(DIST_DIR);
  const manifestPath = path.join(BUILD_DIR, 'asset-manifest.json');
  const assetKeys = distFiles.map((f) => f.key);
  fs.writeFileSync(manifestPath, JSON.stringify(assetKeys), 'utf8');

  const seaAssets = {
    'asset-manifest.json': manifestPath,
  };
  for (const f of distFiles) {
    seaAssets[f.key] = f.absPath;
  }
  console.log(`      Indexed ${distFiles.length} frontend asset files.`);

  console.log('[3/6] Bundling standalone backend into single CJS bundle (esbuild)...');
  const bundlePath = path.join(BUILD_DIR, 'quanluc-standalone.cjs');
  await build({
    entryPoints: [path.join(ROOT, 'server', 'standalone.ts')],
    outfile: bundlePath,
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    minify: true,
    external: ['vite', 'node:sqlite', 'node:sea'],
  });

  console.log('[4/6] Generating Node.js SEA blob (platform-independent, no V8 code cache)...');
  const seaBlobPath = path.join(BUILD_DIR, 'sea-prep.blob');
  const seaConfigPath = path.join(BUILD_DIR, 'sea-config.json');
  fs.writeFileSync(
    seaConfigPath,
    JSON.stringify(
      {
        main: bundlePath,
        output: seaBlobPath,
        disableExperimentalSEAWarning: true,
        useSnapshot: false,
        useCodeCache: false,
        assets: seaAssets,
      },
      null,
      2
    ),
    'utf8'
  );
  execFileSync(process.execPath, ['--experimental-sea-config', seaConfigPath], {
    cwd: ROOT,
    stdio: 'inherit',
  });

  console.log(`[5/6] Downloading official Windows x64 Node runtime (${NODE_VERSION})...`);
  if (!fs.existsSync(WIN_NODE_EXE)) {
    if (!fs.existsSync(WIN_ZIP_PATH)) {
      execFileSync('curl', ['-fL', '--retry', '3', '-o', WIN_ZIP_PATH, WIN_ZIP_URL], {
        cwd: ROOT,
        stdio: 'inherit',
      });
    }
    execFileSync('unzip', ['-o', '-q', WIN_ZIP_PATH, `node-${NODE_VERSION}-win-x64/node.exe`, '-d', BUILD_DIR], {
      cwd: ROOT,
      stdio: 'inherit',
    });
  }

  console.log('[6/6] Injecting SEA payload into release/QuanLyTheLuc-TSQCB.exe via postject...');
  fs.copyFileSync(WIN_NODE_EXE, FINAL_EXE_PATH);
  execFileSync(
    'npx',
    [
      'postject',
      FINAL_EXE_PATH,
      'NODE_SEA_BLOB',
      seaBlobPath,
      '--sentinel-fuse',
      'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2',
      '--overwrite',
    ],
    {cwd: ROOT, stdio: 'inherit'}
  );

  const stat = fs.statSync(FINAL_EXE_PATH);
  const magic = fs.readFileSync(FINAL_EXE_PATH).subarray(0, 2).toString('ascii');
  console.log(`\nSUCCESS! Created ${FINAL_EXE_PATH}`);
  console.log(`Size: ${(stat.size / (1024 * 1024)).toFixed(2)} MB | PE Header: ${magic}`);
}

main().catch((err) => {
  console.error('Release build failed:', err);
  process.exit(1);
});
