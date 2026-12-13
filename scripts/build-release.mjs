import {execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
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

/**
 * Strip Windows Authenticode digital signature from a PE32+ executable before
 * modifying resources via postject. Equivalent to `signtool remove /s`.
 * Leaving DataDir[4] (Security Directory) intact causes postject's rewritten
 * .rsrc section to overlap the certificate table offset, triggering Windows
 * ERROR_FILE_CORRUPT ("The file or directory is corrupted and unreadable").
 */
function stripPeAuthenticodeSignature(exePath) {
  let buf = fs.readFileSync(exePath);
  if (buf.subarray(0, 2).toString('ascii') !== 'MZ') {
    throw new Error('Invalid DOS header (missing MZ)');
  }
  const peOff = buf.readUInt32LE(0x3c);
  if (buf.subarray(peOff, peOff + 4).toString('ascii') !== 'PE\0\0') {
    throw new Error('Invalid PE signature');
  }
  const numSections = buf.readUInt16LE(peOff + 6);
  const optSize = buf.readUInt16LE(peOff + 20);
  const optOff = peOff + 24;
  const magic = buf.readUInt16LE(optOff);
  if (magic !== 0x20b) {
    throw new Error(`Expected PE32+ (0x20b), got 0x${magic.toString(16)}`);
  }

  // Find end of last section raw data
  const secTableOff = optOff + optSize;
  let maxSectionEnd = 0;
  for (let i = 0; i < numSections; i++) {
    const off = secTableOff + i * 40;
    const rawSize = buf.readUInt32LE(off + 16);
    const rawPtr = buf.readUInt32LE(off + 20);
    if (rawPtr + rawSize > maxSectionEnd) {
      maxSectionEnd = rawPtr + rawSize;
    }
  }

  // PE32+ DataDirectory[4] (IMAGE_DIRECTORY_ENTRY_SECURITY) is at optOff + 112 + 4*8 = optOff + 144
  const secDirOff = optOff + 144;
  const certOff = buf.readUInt32LE(secDirOff);
  const certSize = buf.readUInt32LE(secDirOff + 4);

  if (certOff > 0 || certSize > 0) {
    console.log(
      `      Stripping Authenticode signature (offset=0x${certOff.toString(16)}, size=${certSize} bytes)...`
    );
    buf.writeUInt32LE(0, secDirOff);
    buf.writeUInt32LE(0, secDirOff + 4);
    buf.writeUInt32LE(0, optOff + 64); // Clear old CheckSum
    if (certOff >= maxSectionEnd && certOff < buf.length) {
      buf = buf.subarray(0, certOff);
    }
    fs.writeFileSync(exePath, buf);
  }
}

/**
 * Compute standard Microsoft PE CheckSum (equivalent to CheckSumMappedFile)
 * and verify PE32+ structural integrity after postject injection.
 */
function finalizeAndVerifyPe(exePath) {
  const buf = fs.readFileSync(exePath);
  const peOff = buf.readUInt32LE(0x3c);
  const optOff = peOff + 24;
  const numSections = buf.readUInt16LE(peOff + 6);
  const optSize = buf.readUInt16LE(peOff + 20);
  const secAlign = buf.readUInt32LE(optOff + 32);
  const sizeOfImage = buf.readUInt32LE(optOff + 56);
  const checksumOff = optOff + 64;
  const secDirOff = optOff + 144;

  // Ensure Security Directory is zeroed
  buf.writeUInt32LE(0, secDirOff);
  buf.writeUInt32LE(0, secDirOff + 4);

  // Verify section layout and SizeOfImage
  const secTableOff = optOff + optSize;
  let maxVirtualEnd = 0;
  let maxRawEnd = 0;
  for (let i = 0; i < numSections; i++) {
    const off = secTableOff + i * 40;
    const name = buf.subarray(off, off + 8).toString('latin1').replace(/\0+$/, '');
    const vSize = buf.readUInt32LE(off + 8);
    const vAddr = buf.readUInt32LE(off + 12);
    const rawSize = buf.readUInt32LE(off + 16);
    const rawPtr = buf.readUInt32LE(off + 20);
    if (vAddr + vSize > maxVirtualEnd) maxVirtualEnd = vAddr + vSize;
    if (rawPtr + rawSize > maxRawEnd) maxRawEnd = rawPtr + rawSize;
    console.log(
      `      Section ${i}: ${name.padEnd(8)} VAddr=0x${vAddr.toString(16)} RawPtr=0x${rawPtr.toString(16)} RawSize=0x${rawSize.toString(16)}`
    );
  }

  const alignedImageEnd = Math.ceil(maxVirtualEnd / secAlign) * secAlign;
  if (sizeOfImage < alignedImageEnd) {
    console.log(
      `      Adjusting SizeOfImage from 0x${sizeOfImage.toString(16)} to 0x${alignedImageEnd.toString(16)}`
    );
    buf.writeUInt32LE(alignedImageEnd, optOff + 56);
  }

  if (maxRawEnd > buf.length) {
    throw new Error(`PE section extends past EOF (maxRawEnd=${maxRawEnd}, fileLen=${buf.length})`);
  }

  // Verify SEA sentinel fuse was flipped to :1
  const flippedFuse = Buffer.from('NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2:1', 'ascii');
  if (buf.indexOf(flippedFuse) === -1) {
    throw new Error('SEA sentinel fuse was not flipped to :1 by postject!');
  }

  // Compute and write valid PE32+ CheckSum
  buf.writeUInt32LE(0, checksumOff);
  let sum = 0;
  for (let i = 0; i < buf.length; i += 2) {
    if (i === checksumOff || i === checksumOff + 2) continue;
    const word = buf[i] | ((i + 1 < buf.length ? buf[i + 1] : 0) << 8);
    sum += word;
    sum = (sum & 0xffff) + (sum >>> 16);
  }
  sum = (sum & 0xffff) + (sum >>> 16);
  const finalChecksum = (sum + buf.length) >>> 0;
  buf.writeUInt32LE(finalChecksum, checksumOff);

  fs.writeFileSync(exePath, buf);

  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  console.log(`      PE32+ CheckSum updated: 0x${finalChecksum.toString(16)}`);
  console.log(`      Security Dir: 0x0 (clean unsigned executable)`);
  console.log(`      SHA-256: ${sha256}`);
  return {size: buf.length, sha256};
}

async function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const buildStamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  const buildId = `v${pkg.version || '1.0.0'}-${buildStamp}`;

  fs.rmSync(DIST_DIR, {recursive: true, force: true});
  fs.rmSync(BUILD_DIR, {recursive: true, force: true});
  fs.mkdirSync(BUILD_DIR, {recursive: true});
  fs.mkdirSync(RELEASE_DIR, {recursive: true});

  console.log(`[1/7] Building fresh production frontend (vite build) — ${buildId}...`);
  execFileSync('npx', ['vite', 'build'], {cwd: ROOT, stdio: 'inherit'});

  console.log('[2/7] Indexing dist/ assets for embedding inside .exe...');
  const distFiles = walkFiles(DIST_DIR).filter(
    (f) => f.key !== '/sw.js' && f.key !== '/registerSW.js' && !/^\/workbox-.*\.js$/i.test(f.key)
  );
  const manifestPath = path.join(BUILD_DIR, 'asset-manifest.json');
  const assetKeys = distFiles.map((f) => f.key);
  fs.writeFileSync(manifestPath, JSON.stringify(assetKeys), 'utf8');

  const seaAssets = {
    'asset-manifest.json': manifestPath,
  };
  for (const f of distFiles) {
    seaAssets[f.key] = f.absPath;
  }
  console.log(`      Indexed ${distFiles.length} frontend asset files (SW cache scripts excluded).`);

  console.log('[3/7] Bundling standalone backend into single CJS bundle (esbuild)...');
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
    define: {
      __QUANLUC_BUILD_ID__: JSON.stringify(buildId),
    },
  });

  console.log('[4/7] Generating Node.js SEA blob (platform-independent, no V8 code cache)...');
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

  console.log(`[5/7] Downloading official Windows x64 Node runtime (${NODE_VERSION})...`);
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

  console.log('[6/7] Stripping Authenticode signature & injecting SEA payload via postject...');
  fs.copyFileSync(WIN_NODE_EXE, FINAL_EXE_PATH);
  stripPeAuthenticodeSignature(FINAL_EXE_PATH);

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

  console.log('[7/7] Finalizing PE32+ CheckSum & verifying executable integrity...');
  const {size, sha256} = finalizeAndVerifyPe(FINAL_EXE_PATH);

  // Verify the embedded SEA payload contains this exact buildId, latest frontend bundle, and current UI features
  const exeBuf = fs.readFileSync(FINAL_EXE_PATH);
  const indexHtmlContent = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
  const mainJsMatch = indexHtmlContent.match(/\/assets\/index-[^"]+\.js/);
  if (!exeBuf.includes(Buffer.from(buildId, 'utf8'))) {
    throw new Error(`Embedded payload missing buildId ${buildId}`);
  }
  if (mainJsMatch && !exeBuf.includes(Buffer.from(mainJsMatch[0], 'utf8'))) {
    throw new Error(`Embedded payload missing latest bundle ${mainJsMatch[0]}`);
  }
  const requiredUiMarkers = [
    'TRƯỜNG SĨ QUAN CÔNG BINH',
    'Nắng gắt',
    'Trạm 1 môn',
    'Khóa biên bản',
    'Bản đồ nhiệt điểm yếu',
    'Quét bằng Camera iPhone',
    'Bảng xếp hạng thi đua đơn vị',
    'So sánh 2 đợt kiểm tra & Top tiến bộ',
    'Tóm tắt báo cáo giao ban tự động',
  ];
  for (const marker of requiredUiMarkers) {
    if (!exeBuf.includes(Buffer.from(marker, 'utf8'))) {
      throw new Error(`Embedded payload missing expected latest UI marker: ${marker}`);
    }
  }
  console.log(`      Verified embedded Build ID: ${buildId}`);
  if (mainJsMatch) {
    console.log(`      Verified embedded Frontend Bundle: ${mainJsMatch[0]}`);
  }

  // Write release metadata so the web app download panel always displays the exact latest build
  const releaseMeta = {
    version: pkg.version || '1.0.0',
    buildId,
    builtAt: new Date().toISOString(),
    frontendBundle: mainJsMatch ? mainJsMatch[0] : '',
    exeFileName: 'QuanLyTheLuc-TSQCB.exe',
    downloadExeFileName: `QuanLyTheLuc-TSQCB-${buildId}.exe`,
    sizeBytes: size,
    sha256,
  };
  fs.writeFileSync(
    path.join(RELEASE_DIR, 'release-meta.json'),
    JSON.stringify(releaseMeta, null, 2),
    'utf8'
  );

  // Clean up temporary build artifacts to keep workspace lean
  fs.rmSync(BUILD_DIR, {recursive: true, force: true});

  console.log(`\nSUCCESS! Created valid Windows PE32+ executable: ${FINAL_EXE_PATH}`);
  console.log(`Size: ${(size / (1024 * 1024)).toFixed(2)} MB`);
}

main().catch((err) => {
  console.error('Release build failed:', err);
  process.exit(1);
});
