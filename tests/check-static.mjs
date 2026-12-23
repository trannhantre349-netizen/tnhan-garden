/* TNhan Garden - Kiểm thử tĩnh (thuần Node, không cần npm package)
   Chạy: node tests/check-static.mjs
*/
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let failures = 0;
function report(pass, msg) {
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!pass) failures++;
}

/* 1. node --check trên toàn bộ JS tự viết + service-worker */
const jsFiles = [
  'js/app.js',
  'js/data.js',
  'js/search.js',
  'js/store.js',
  'service-worker.js'
];
for (const rel of jsFiles) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) {
    report(false, `${rel} không tồn tại`);
    continue;
  }
  try {
    execFileSync(process.execPath, ['--check', abs], { stdio: 'pipe' });
    report(true, `node --check ${rel}`);
  } catch (err) {
    report(false, `node --check ${rel}: ${String(err.stderr || err.message).split('\n')[0]}`);
  }
}

/* 2. manifest.webmanifest phải là JSON hợp lệ */
try {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  report(typeof manifest.name === 'string' && manifest.name.length > 0, 'manifest.webmanifest JSON hợp lệ');
} catch (err) {
  report(false, `manifest.webmanifest: ${err.message}`);
}

/* 3. Đối chiếu ASSETS trong service-worker.js */
const swSrc = fs.readFileSync(path.join(ROOT, 'service-worker.js'), 'utf8');
const assetsMatch = swSrc.match(/const\s+ASSETS\s*=\s*\[([\s\S]*?)\];/);
if (!assetsMatch) {
  report(false, 'Không tìm thấy mảng ASSETS trong service-worker.js');
} else {
  const assets = [...assetsMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  report(assets.length > 0, `ASSETS khai báo ${assets.length} mục`);

  for (const asset of assets) {
    const clean = asset.replace(/^\.\//, '');
    const isDir = clean === '';
    const abs = isDir ? path.join(ROOT, 'index.html') : path.join(ROOT, clean);
    report(fs.existsSync(abs), `ASSETS tồn tại: ${asset}`);
    report(!clean.includes('tests') && !clean.includes('README'), `ASSETS không chứa tests//README: ${asset}`);
  }
}

/* 3b. CACHE_NAME phải là bản mới nhất */
const cacheMatch = swSrc.match(/CACHE_NAME\s*=\s*'([^']+)'/);
report(cacheMatch !== null && cacheMatch[1] === 'tnhan-garden-v17',
  `CACHE_NAME = ${cacheMatch ? cacheMatch[1] : '(không tìm thấy)'} (mong đợi tnhan-garden-v17)`);

/* 3c. data/garden-notes.json tồn tại, JSON hợp lệ, đúng schema rỗng */
const repoDataAbs = path.join(ROOT, 'data', 'garden-notes.json');
try {
  const repoData = JSON.parse(fs.readFileSync(repoDataAbs, 'utf8'));
  const ok =
    repoData.app === 'tnhan-garden' &&
    repoData.version === 1 &&
    Array.isArray(repoData.categories) &&
    Array.isArray(repoData.notes) &&
    Array.isArray(repoData.deletedNoteIds);
  report(ok, 'data/garden-notes.json JSON hợp lệ (schema v1)');
} catch (err) {
  report(false, `data/garden-notes.json: ${err.message}`);
}
report(fs.existsSync(path.join(ROOT, 'README.md')), 'README.md tồn tại');
report(swSrc.includes("'./data/garden-notes.json'"), 'service-worker ASSETS chứa ./data/garden-notes.json');

/* 4. Quét CSP / XSS / zero-CDN trên mã nguồn */
const scanFiles = [
  'index.html',
  'css/style.css',
  'js/app.js',
  'js/data.js',
  'js/search.js',
  'js/store.js',
  'service-worker.js'
];

const bannedPatterns = [
  { re: /innerHTML|outerHTML/, label: 'innerHTML/outerHTML' },
  { re: /\beval\s*\(|new\s+Function\s*\(/, label: 'eval/new Function' },
  { re: /\bstyle\s*=\s*["']/, label: 'inline style=""' },
  { re: /\son(click|dblclick|load|error|submit|change|input|keydown|keyup|mouseover|focus|blur)\s*=/i, label: 'inline on*=' }
];
const cdnPattern = /https?:\/\/(cdn\.|unpkg\.com|cdn\.jsdelivr\.net|ajax\.googleapis\.com|cdnjs\.cloudflare\.com|stackpath\..bootstrapcdn\.com)/i;

for (const rel of scanFiles) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) {
    report(false, `Thiếu file quét: ${rel}`);
    continue;
  }
  const lines = fs.readFileSync(abs, 'utf8').split('\n');
  let fileBad = 0;
  lines.forEach((line, idx) => {
    for (const { re, label } of bannedPatterns) {
      if (re.test(line)) {
        report(false, `${rel}:${idx + 1} chứa ${label}`);
        fileBad++;
      }
    }
    if (cdnPattern.test(line)) {
      report(false, `${rel}:${idx + 1} chứa link CDN ngoài`);
      fileBad++;
    }
  });
  if (fileBad === 0) {
    report(true, `Quét sạch: ${rel}`);
  }
}

/* 5. Kiểm tra CSP meta trong index.html */
try {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const hasCsp = /Content-Security-Policy/.test(html) && /default-src\s+'self'/.test(html) && /script-src\s+'self'/.test(html) && /connect-src\s+'self'/.test(html);
  report(hasCsp, 'index.html có CSP chặt (default-src/script-src self)');
} catch (err) {
  report(false, `Đọc index.html: ${err.message}`);
}

console.log(failures === 0 ? '\n=== TẤT CẢ KIỂM TRA TĨNH ĐỀU PASS ===' : `\n=== ${failures} KIỂM TRA THẤT BẠI ===`);
process.exit(failures === 0 ? 0 : 1);
