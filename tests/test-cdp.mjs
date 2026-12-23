/* TNhan Garden - Kiểm thử CDP headless (Chrome/Edge qua HTTP server tạm)
   Chạy: node tests/test-cdp.mjs
   Yêu cầu: Node >= 22 (global WebSocket), Chrome hoặc Edge trên máy.
*/
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Thư mục tạm unique theo PID để tránh đụng profile/port của lần chạy trước
const TMP_DIR = path.join(os.tmpdir(), `tnhan-garden-test-${process.pid}`);
const PROFILE_DIR = path.join(TMP_DIR, 'profile');
// Dọn luôn thư mục tạm cố định của các phiên bản test cũ
try { fs.rmSync(path.join(os.tmpdir(), 'tnhan-garden-test'), { recursive: true, force: true }); } catch (_) { /* ignore */ }
const EXPECTED_CACHE = 'tnhan-garden-v17';
const VIEWPORT = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true };

let failures = 0;
function report(pass, msg) {
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!pass) failures++;
}

/* ---------- Dọn dẹp ---------- */
let server = null;
let chromeProc = null;
let cdp = null;

async function cleanup() {
  try { if (cdp) cdp.ws.close(); } catch (_) { /* ignore */ }
  try {
    if (chromeProc && chromeProc.pid) {
      if (process.platform === 'win32') {
        // Kill cả cây tiến trình Chrome (tránh chrome con mồ côi giữ profile/port)
        execFileSync('taskkill', ['/PID', String(chromeProc.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        chromeProc.kill('SIGKILL');
      }
    }
  } catch (_) { /* ignore */ }
  try { if (server) await new Promise((r) => server.close(r)); } catch (_) { /* ignore */ }
  // Đợi chrome nhả file lock rồi mới xóa
  await new Promise((r) => setTimeout(r, 500));
  try { fs.rmSync(TMP_DIR, { recursive: true, force: true }); } catch (_) { /* ignore */ }
}

process.on('uncaughtException', async (err) => {
  console.error('UNCAUGHT:', err);
  await cleanup();
  process.exit(2);
});
setTimeout(async () => {
  console.error('TIMEOUT 90s - ép dọn dẹp');
  await cleanup();
  process.exit(2);
}, 90000).unref();

/* ---------- HTTP server tĩnh ---------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.md': 'text/markdown; charset=utf-8'
};

server = http.createServer((req, res) => {
  try {
    let urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (urlPath === '/') urlPath = '/index.html';
    const abs = path.resolve(ROOT, '.' + urlPath);
    if (!abs.startsWith(ROOT + path.sep) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(abs).pipe(res);
  } catch (err) {
    res.writeHead(500);
    res.end(String(err));
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const httpPort = server.address().port;
const BASE_URL = `http://127.0.0.1:${httpPort}/index.html`;
console.log(`Static server: ${BASE_URL}`);

/* ---------- Tìm Chrome / Edge ---------- */
const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].filter(Boolean);

const chromeBin = chromeCandidates.find((p) => fs.existsSync(p));
if (!chromeBin) {
  console.log('FAIL  Không tìm thấy Chrome/Edge trên máy');
  await cleanup();
  process.exit(1);
}
console.log(`Browser: ${chromeBin}`);

fs.mkdirSync(PROFILE_DIR, { recursive: true });
chromeProc = spawn(chromeBin, [
  '--headless=new',
  '--remote-debugging-port=0',
  `--user-data-dir=${PROFILE_DIR}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-background-networking',
  '--disable-sync',
  '--disable-extensions',
  '--mute-audio',
  'about:blank'
], { stdio: ['ignore', 'ignore', 'pipe'] });

/* Đọc DevToolsActivePort để lấy cổng CDP */
const portFile = path.join(PROFILE_DIR, 'DevToolsActivePort');
let cdpPort = null;
for (let i = 0; i < 100 && !cdpPort; i++) {
  await new Promise((r) => setTimeout(r, 150));
  try {
    if (fs.existsSync(portFile)) {
      cdpPort = parseInt(fs.readFileSync(portFile, 'utf8').split('\n')[0].trim(), 10);
    }
  } catch (_) { /* ignore */ }
}
if (!cdpPort) {
  console.log('FAIL  Không đọc được DevToolsActivePort');
  await cleanup();
  process.exit(1);
}
console.log(`CDP port: ${cdpPort}`);

/* ---------- CDP client tối giản ---------- */
class CDPClient {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.handlers = new Map();
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(JSON.stringify(msg.error)));
        else res(msg.result);
      } else if (msg.method) {
        (this.handlers.get(msg.method) || []).forEach((fn) => fn(msg.params));
      }
    };
  }

  static connect(wsUrl) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      const timer = setTimeout(() => reject(new Error('WebSocket CDP timeout')), 10000);
      ws.onopen = () => {
        clearTimeout(timer);
        resolve(new CDPClient(ws));
      };
      ws.onerror = (e) => {
        clearTimeout(timer);
        reject(new Error('WebSocket CDP error'));
      };
    });
  }

  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => this.pending.set(id, { res, rej }));
  }

  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
}

/* Tìm page target */
let targets = null;
for (let i = 0; i < 50 && !targets; i++) {
  await new Promise((r) => setTimeout(r, 200));
  try {
    const list = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
    const page = list.find((t) => t.type === 'page');
    if (page) targets = page;
  } catch (_) { /* ignore */ }
}
if (!targets) {
  console.log('FAIL  Không tìm thấy page target');
  await cleanup();
  process.exit(1);
}

cdp = await CDPClient.connect(targets.webSocketDebuggerUrl);
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Log.enable');
await cdp.send('Network.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', VIEWPORT);

/* Thu thập lỗi console / network / exception */
const consoleErrors = [];
cdp.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error') {
    const text = (p.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
    consoleErrors.push(`console.error: ${text}`);
  }
});
cdp.on('Runtime.exceptionThrown', (p) => {
  const d = p.exceptionDetails || {};
  consoleErrors.push(`exception: ${d.text || ''} ${d.exception?.description || ''}`);
});
cdp.on('Log.entryAdded', (p) => {
  if (p.entry && p.entry.level === 'error') {
    consoleErrors.push(`log.error: ${p.entry.text} ${p.entry.url || ''}`);
  }
});
cdp.on('Network.responseReceived', (p) => {
  if (p.response && p.response.status >= 400) {
    consoleErrors.push(`HTTP ${p.response.status}: ${p.response.url}`);
  }
});
cdp.on('Network.loadingFailed', (p) => {
  const errText = p.errorText || '';
  // Bỏ qua lỗi do request bị hủy (abort) thông thường
  if (errText && !errText.includes('ERR_ABORTED')) {
    consoleErrors.push(`network fail: ${errText} ${p.requestId || ''}`);
  }
});

/* Điều hướng tới app */
await cdp.send('Page.navigate', { url: BASE_URL });

/* Chờ tải xong */
for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 250));
  try {
    const state = await ev('document.readyState');
    if (state === 'complete') break;
  } catch (_) { /* page chưa sẵn sàng */ }
}
async function ev(expression) {
  const res = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true
  });
  if (res.exceptionDetails) {
    throw new Error(`Eval lỗi: ${JSON.stringify(res.exceptionDetails).slice(0, 300)}`);
  }
  return res.result ? res.result.value : undefined;
}

/* Chờ Service Worker + cache */
let cacheKeys = [];
for (let i = 0; i < 30; i++) {
  await new Promise((r) => setTimeout(r, 300));
  try {
    cacheKeys = await ev('caches.keys()');
    if (Array.isArray(cacheKeys) && cacheKeys.includes(EXPECTED_CACHE)) break;
  } catch (_) { /* ignore */ }
}

/* ---------- Các bài kiểm tra ---------- */

// 1. Chế độ Khách mặc định: ẩn mọi nút ghi
const guestHidden = await ev(`(() => {
  const ids = ['btn-header-add', 'btn-header-categories', 'btn-header-backup'];
  const hiddenCount = ids.filter((id) => {
    const el = document.getElementById(id);
    return el && el.classList.contains('hidden');
  }).length;
  const cardActions = document.querySelectorAll('.note-card .btn-card-action').length;
  const pinBtns = document.querySelectorAll('.note-card .btn-pin').length;
  return { hiddenCount, cardActions, pinBtns, total: ids.length };
})()`);
report(guestHidden.hiddenCount === guestHidden.total, 'Khách: 3 nút header ghi (+/Chủ đề/Sao lưu) đều ẩn');
report(guestHidden.cardActions === 0, 'Khách: không có nút Sửa/Xóa/Nhân bản trên thẻ');
report(guestHidden.pinBtns === 0, 'Khách: không có nút Ghim trên thẻ');

// Nút auth vẫn hiện cho Khách
const authVisible = await ev(`(() => {
  const el = document.getElementById('btn-header-auth');
  return el && !el.classList.contains('hidden') && el.textContent.includes('Đăng nhập');
})()`);
report(authVisible === true, 'Khách: nút Đăng nhập vẫn hiển thị');

// 2. Tìm kiếm Ctrl+K không dấu
const searchMayIn = await ev(`(() => {
  window.GardenSearch.open();
  const input = document.getElementById('search-input');
  input.value = 'may in';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return document.querySelectorAll('.search-result-item').length;
})()`);
report(searchMayIn > 0, `Tìm kiếm không dấu 'may in' -> ${searchMayIn} kết quả`);

const searchXoaRac = await ev(`(() => {
  const input = document.getElementById('search-input');
  input.value = 'xoa rac';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return document.querySelectorAll('.search-result-item').length;
})()`);
report(searchXoaRac > 0, `Tìm kiếm không dấu 'xoa rac' -> ${searchXoaRac} kết quả`);
await ev('window.GardenSearch.close()');

// 2b. Bấm Sao chép -> ghi nhận usage -> filter "Hay dùng"
const copyUsage = await ev(`(async () => {
  const btn = document.querySelector('.note-card .btn-copy');
  if (!btn) return { ok: false, reason: 'no copy btn' };
  btn.click();
  await new Promise((r) => setTimeout(r, 80));
  const raw = localStorage.getItem('tnhan_garden_v1_usage');
  const map = raw ? JSON.parse(raw) : {};
  const used = Object.values(map).some((u) => u.useCount > 0);
  const hayPill = [...document.querySelectorAll('.filter-pill')]
    .find((p) => p.textContent.includes('Hay dùng'));
  if (!hayPill) return { ok: false, reason: 'no hay-dung pill', used };
  hayPill.click();
  await new Promise((r) => setTimeout(r, 80));
  const count = document.querySelectorAll('.note-card').length;
  const status = document.getElementById('status-info').textContent;
  const allPill = [...document.querySelectorAll('.filter-pill')]
    .find((p) => p.textContent.trim().startsWith('Tất cả'));
  if (allPill) allPill.click();
  return { ok: true, used, count, status };
})()`);
report(copyUsage.ok === true && copyUsage.used === true,
  `Bấm Sao chép ghi nhận usage (localStorage): ${copyUsage.used}`);
report(copyUsage.count > 0 && String(copyUsage.status).includes('Hay dùng'),
  `Filter "Hay dùng" -> ${copyUsage.count} thẻ | ${copyUsage.status || copyUsage.reason}`);

// 3. Lọc theo #tag
const tagResult = await ev(`(() => {
  const pill = document.querySelector('.note-card .tag-pill');
  if (!pill) return { ok: false, reason: 'no tag pill' };
  const tagText = pill.textContent;
  pill.click();
  return { ok: true, tagText, status: document.getElementById('status-info').textContent };
})()`);
report(tagResult.ok === true && tagResult.status.includes('Đang lọc tag'), `Lọc #tag hoạt động: ${tagResult.status || tagResult.reason}`);

// Chip xóa lọc tag
const clearTag = await ev(`(() => {
  const clear = document.querySelector('.status-clear-tag');
  if (!clear) return false;
  clear.click();
  return !document.getElementById('status-info').textContent.includes('Đang lọc tag');
})()`);
report(clearTag === true, 'Chip × xóa lọc tag hoạt động');

// 4. Sắp xếp
const sortWorks = await ev(`(() => {
  const sel = document.getElementById('sort-select');
  if (!sel) return { ok: false };
  sel.value = 'title';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  // Lấy cặp {title, pinned} — thẻ ghim phải lên đầu, phần còn lại sort A–Z
  const items = Array.from(document.querySelectorAll('.note-card')).map((card) => ({
    pinned: card.classList.contains('pinned'),
    title: (card.querySelector('.card-title') || {}).textContent || ''
  }));
  const firstUnpinned = items.findIndex((it) => !it.pinned);
  const pinnedOk = firstUnpinned === -1 || items.slice(firstUnpinned).every((it) => !it.pinned);
  const normalTitles = items.filter((it) => !it.pinned).map((it) => it.title);
  const sortedTitles = [...normalTitles].sort((a, b) => a.localeCompare(b, 'vi'));
  const isSorted = JSON.stringify(normalTitles) === JSON.stringify(sortedTitles);
  const pinnedCount = items.filter((it) => it.pinned).length;
  sel.value = 'oldest';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  const countAfter = document.querySelectorAll('.note-card').length;
  sel.value = 'newest';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  return { ok: true, isSorted, pinnedOk, pinnedCount, countAfter };
})()`);
report(sortWorks.ok === true && sortWorks.isSorted === true && sortWorks.pinnedOk === true,
  `Sắp xếp A–Z đúng (ghim trước: ${sortWorks.pinnedCount} thẻ)`);
report(sortWorks.countAfter > 0, `Đổi sort không làm mất thẻ (còn ${sortWorks.countAfter} thẻ)`);

// 5. Không tràn ngang 390px
const overflow = await ev(`(() => ({
  innerWidth: window.innerWidth,
  docScroll: document.documentElement.scrollWidth,
  bodyScroll: document.body.scrollWidth
}))()`);
report(overflow.innerWidth === 390, `innerWidth = ${overflow.innerWidth} (mong đợi 390)`);
report(overflow.docScroll <= 390 && overflow.bodyScroll <= 390,
  `Không tràn ngang: doc=${overflow.docScroll}, body=${overflow.bodyScroll}`);

// 6. Cache Service Worker v7
report(Array.isArray(cacheKeys) && cacheKeys.includes(EXPECTED_CACHE),
  `caches.keys() chứa '${EXPECTED_CACHE}': ${JSON.stringify(cacheKeys)}`);

// 6b. (Store-level, bật cờ admin trong bộ nhớ test) syncNewDefaultTips + biến động {{...}}
const adminTests = await ev(`(async () => {
  const out = {};
  window.GardenStore.setAdminMode(true);

  // --- syncNewDefaultTips: chỉ thêm thẻ thiếu, giữ ghi chú riêng ---
  window.GardenStore.addNote({ title: '__CUSTOM_KEEP__', category: 'Đời sống', content: 'ghi chú riêng của user' });
  const victim = window.GardenStore.getAll().find((n) => n.id === 'tip-excel-xlookup');
  if (victim) window.GardenStore.deleteNote(victim.id);
  const added1 = window.GardenStore.syncNewDefaultTips();
  const added2 = window.GardenStore.syncNewDefaultTips();
  const all = window.GardenStore.getAll();
  out.sync = {
    added1,
    added2,
    customKept: all.some((n) => n.title === '__CUSTOM_KEEP__'),
    defaultRestored: all.some((n) => n.id === 'tip-excel-xlookup'),
    total: all.length
  };

  // --- Biến động {{IP}} / {{PORT}} ---
  let copiedText = null;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText = (t) => { copiedText = t; return Promise.resolve(); };
  }
  const ph = window.GardenStore.addNote({
    title: '__TEST_PH__',
    category: 'Đời sống',
    code: 'ping {{IP}} -p {{PORT}}'
  });
  await new Promise((r) => setTimeout(r, 150));
  const card = document.getElementById('note-' + ph.id);
  if (!card) {
    out.ph = { ok: false, reason: 'card không render' };
  } else {
    const inputs = card.querySelectorAll('.code-var-input');
    if (inputs.length !== 2) {
      out.ph = { ok: false, reason: 'inputs=' + inputs.length };
    } else {
      inputs[0].value = '192.168.1.50';
      inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
      inputs[1].value = '9100';
      inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
      const codeText = card.querySelector('.code-wrapper code').textContent;
      card.querySelector('.btn-copy').click();
      await new Promise((r) => setTimeout(r, 80));
      out.ph = { ok: true, codeText, copiedText };
    }
  }
  window.GardenStore.deleteNote(ph.id);
  window.GardenStore.setAdminMode(false);
  return out;
})()`);

report(adminTests.sync && adminTests.sync.added1 === 1 && adminTests.sync.added2 === 0,
  `syncNewDefaultTips: thêm ${adminTests.sync ? adminTests.sync.added1 : '?'} thẻ, lần 2 = ${adminTests.sync ? adminTests.sync.added2 : '?'}`);
report(adminTests.sync && adminTests.sync.customKept === true && adminTests.sync.defaultRestored === true,
  'syncNewDefaultTips: giữ ghi chú riêng + khôi phục thẻ mẫu bị xóa');
const phOk = adminTests.ph && adminTests.ph.ok === true &&
  String(adminTests.ph.codeText).includes('192.168.1.50') &&
  String(adminTests.ph.codeText).includes('9100') &&
  (adminTests.ph.copiedText === null || String(adminTests.ph.copiedText).includes('192.168.1.50'));
report(phOk === true, `Biến {{IP}}/{{PORT}} thay thế đúng (code: "${adminTests.ph && adminTests.ph.codeText}")`);

// 6c. (v9) Markdown nhẹ + Checklist + Reader Mode
await ev(`(() => {
  window.GardenStore.setAdminMode(true);
  const n = window.GardenStore.addNote({
    title: '__TEST_MD__',
    category: 'Đời sống',
    content: 'Dong **chu dam** va \`code_inline\` <img src=x onerror=alert(1)>\\n- [ ] viec mot\\n- [x] viec hai\\n- bullet thuong',
    code: '',
    tags: ['test'],
    pinned: false
  });
  window.__testMdId = n.id;
  window.GardenStore.setAdminMode(false);
})()`);
await new Promise((r) => setTimeout(r, 200));

const mdResult = await ev(`(() => {
  const card = document.getElementById('note-' + window.__testMdId);
  if (!card) return { ok: false, reason: 'card không render' };
  const content = card.querySelector('.card-content');
  return {
    ok: true,
    strongCount: content.querySelectorAll('strong').length,
    inlineCode: content.querySelectorAll('code.inline-code').length,
    checkItems: content.querySelectorAll('.check-item input[type="checkbox"]').length,
    bullets: content.querySelectorAll('.md-list > li').length,
    scriptTags: content.querySelectorAll('script').length,
    imgTags: content.querySelectorAll('img').length,
    hasOnerrorText: content.textContent.includes('onerror=alert')
  };
})()`);
report(mdResult.ok === true && mdResult.strongCount === 1 && mdResult.inlineCode === 1,
  `Markdown **đậm** + \`code\` render đúng (strong=${mdResult.strongCount}, code=${mdResult.inlineCode})`);
report(mdResult.checkItems === 2 && mdResult.bullets >= 3,
  `Checklist 2 ô + bullet list render (check=${mdResult.checkItems}, li=${mdResult.bullets})`);
report(mdResult.scriptTags === 0 && mdResult.imgTags === 0 && mdResult.hasOnerrorText === true,
  'Markdown an toàn: <img onerror> bị escape thành text, không tạo element');

// Checklist: tích 1 ô -> localStorage -> nút Đặt lại -> xóa state
const checkFlow = await ev(`(() => {
  const card = document.getElementById('note-' + window.__testMdId);
  const content = card.querySelector('.card-content');
  const cb = content.querySelector('.check-item input[type="checkbox"]');
  cb.click(); // tick ô đầu
  const stored = JSON.parse(localStorage.getItem('tnhan_garden_v1_checks') || '{}');
  const hasKey = Object.keys(stored).some((k) => k.startsWith(window.__testMdId + ':'));
  const resetBtn = content.querySelector('.check-reset');
  const resetExists = !!resetBtn;
  if (resetBtn) resetBtn.click();
  const storedAfter = JSON.parse(localStorage.getItem('tnhan_garden_v1_checks') || '{}');
  const keysLeft = Object.keys(storedAfter).filter((k) => k.startsWith(window.__testMdId + ':')).length;
  const cbAfter = card.querySelector('.check-item input[type="checkbox"]');
  return { hasKey, resetExists, keysLeft, unchecked: cbAfter && !cbAfter.checked };
})()`);
report(checkFlow.hasKey === true, 'Checklist lưu trạng thái vào localStorage (key noteId:lineIdx)');
report(checkFlow.resetExists === true && checkFlow.keysLeft === 0 && checkFlow.unchecked === true,
  'Nút "Đặt lại" xóa state checklist và bỏ tích');

// Reader Mode: mở bằng nút Đọc, kiểm nội dung, đóng bằng Esc (CDP phím thật)
const readerOpen = await ev(`(() => {
  const card = document.getElementById('note-' + window.__testMdId);
  const readBtn = card.querySelector('.btn-read');
  if (!readBtn) return { ok: false, reason: 'no btn-read' };
  readBtn.click();
  const d = document.getElementById('reader-dialog');
  return {
    ok: true,
    isOpen: d.open === true,
    hasTitle: (document.querySelector('#reader-body .reader-title') || {}).textContent === '__TEST_MD__',
    hasMeta: !!document.querySelector('#reader-body .reader-meta'),
    hasCheckbox: !!document.querySelector('#reader-body .check-item input[type="checkbox"]')
  };
})()`);
report(readerOpen.ok === true && readerOpen.isOpen === true && readerOpen.hasTitle === true && readerOpen.hasMeta === true,
  'Reader Mode mở đúng: tiêu đề + meta + nội dung');
report(readerOpen.hasCheckbox === true, 'Reader Mode render checklist tương tác');

// Đóng Reader bằng phím Esc thật qua CDP
await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await new Promise((r) => setTimeout(r, 300));
const readerClosed = await ev(`!document.getElementById('reader-dialog').open`);
report(readerClosed === true, 'Reader Mode đóng bằng phím Esc');

// Dọn note test
await ev(`window.GardenStore.setAdminMode(true); window.GardenStore.deleteNote(window.__testMdId); window.GardenStore.setAdminMode(false);`);

// 6d. (v10) Quick Launch Bar + URL sanitize + Bulk Actions
const ql = await ev(`(() => {
  const links = [...document.querySelectorAll('.quick-launch a.ql-pill')];
  const pill = links[0];
  const cs = pill ? getComputedStyle(pill) : null;
  const sub = pill ? getComputedStyle(pill.querySelector('.ql-sub')) : null;
  return {
    count: links.length,
    hrefs: links.map((a) => a.getAttribute('href')),
    bulkToggleHidden: document.getElementById('btn-bulk-toggle').classList.contains('hidden'),
    bulkBarHidden: document.getElementById('bulk-bar').classList.contains('hidden'),
    // Tương phản pill ở theme hiện tại: nền phải trùng --bg-surface của note-card
    pillBg: cs ? cs.backgroundColor : '',
    pillColor: cs ? cs.color : '',
    cardBg: (() => { const c = document.querySelector('.note-card'); return c ? getComputedStyle(c).backgroundColor : ''; })()
  };
})()`);
report(ql.count === 4 && ql.hrefs.every((h) => h.includes('trannhantre349-netizen.github.io/tnhan-')),
  `Quick Launch Bar đủ 4 link TNhan (${ql.count})`);
// Pill phải dùng cùng --bg-surface với note-card và chữ khác nền (không trắng/trắng)
report(ql.pillBg !== '' && ql.pillBg === ql.cardBg && ql.pillColor !== ql.pillBg,
  `Quick Launch theme hiện tại tương phản đúng (pillBg=${ql.pillBg}, cardBg=${ql.cardBg}, color=${ql.pillColor})`);

// Đổi sang theme còn lại rồi kiểm tra tương phản tương tự, sau đó trả lại
const qlOther = await ev(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const measure = () => {
    const pill = document.querySelector('.quick-launch a.ql-pill');
    const card = document.querySelector('.note-card');
    return {
      bg: getComputedStyle(pill).backgroundColor,
      color: getComputedStyle(pill).color,
      cardBg: card ? getComputedStyle(card).backgroundColor : '',
      theme: document.documentElement.className
    };
  };
  document.getElementById('btn-toggle-theme').click();
  await sleep(350); // transition background 0.15s — chờ xong hẳn
  const other = measure();
  const okOther = other.bg === other.cardBg && other.color !== other.bg;
  document.getElementById('btn-toggle-theme').click(); // trả lại theme ban đầu
  await sleep(300);
  const back = measure();
  return { okOther, other, back };
})()`);
report(qlOther.okOther === true && qlOther.other.theme !== qlOther.back.theme,
  `Quick Launch theme còn lại cũng tương phản đúng (ok=${qlOther.okOther}, other=${JSON.stringify(qlOther.other)}, back=${JSON.stringify(qlOther.back)})`);
report(ql.bulkToggleHidden === true && ql.bulkBarHidden === true,
  'Chế độ Khách: nút "Chọn nhiều" và thanh bulk bị ẩn');

// URL sanitize ở tầng store: chặn javascript:/data:, giữ http/https
const urlSan = await ev(`(() => {
  window.GardenStore.setAdminMode(true);
  const bad = window.GardenStore.addNote({ title: '__TEST_URL_BAD__', category: 'Đời sống', url: 'javascript:alert(1)' });
  const bad2 = window.GardenStore.addNote({ title: '__TEST_URL_BAD2__', category: 'Đời sống', url: 'data:text/html,x' });
  const good = window.GardenStore.addNote({ title: '__TEST_URL_GOOD__', category: 'Đời sống', url: 'https://example.com/page' });
  const res = {
    badUrl: bad && bad.url,
    bad2Url: bad2 && bad2.url,
    goodUrl: good && good.url,
    goodId: good && good.id
  };
  window.GardenStore.setAdminMode(false);
  return res;
})()`);
report(urlSan.badUrl === '' && urlSan.bad2Url === '',
  `Store chặn URL javascript:/data: (bad='${urlSan.badUrl}', bad2='${urlSan.bad2Url}')`);
report(urlSan.goodUrl === 'https://example.com/page', 'Store giữ URL https:// hợp lệ');

// Render nút Mở liên kết trên thẻ (có & không có code)
await ev(`(() => {
  window.GardenStore.setAdminMode(true);
  window.GardenStore.addNote({
    title: '__TEST_LINK_ONLY__', category: 'Đời sống',
    url: 'https://example.com/a', content: 'chi test link'
  });
  window.GardenStore.addNote({
    title: '__TEST_LINK_CODE__', category: 'Đời sống',
    url: 'http://example.com/b', code: 'echo hi'
  });
  window.GardenStore.setAdminMode(false);
})()`);
await new Promise((r) => setTimeout(r, 200));
const linkRender = await ev(`(() => {
  const out = {};
  const all = window.GardenStore.getAll();
  const only = all.find((n) => n.title === '__TEST_LINK_ONLY__');
  const withCode = all.find((n) => n.title === '__TEST_LINK_CODE__');
  const c1 = document.getElementById('note-' + only.id);
  const c2 = document.getElementById('note-' + withCode.id);
  const a1 = c1 && c1.querySelector('.note-link-open');
  const a2 = c2 && c2.querySelector('.code-toolbar .note-link-open');
  out.onlyOk = !!(a1 && a1.getAttribute('href') === 'https://example.com/a' &&
                 a1.getAttribute('rel') === 'noopener noreferrer');
  out.codeOk = !!a2;
  out.noPreEmpty = !(c1.querySelector('.code-wrapper'));
  return out;
})()`);
report(linkRender.onlyOk === true && linkRender.noPreEmpty === true,
  'Thẻ chỉ có URL (không code) vẫn hiện nút "Mở liên kết", không render pre rỗng');
report(linkRender.codeOk === true, 'Thẻ có code+URL: nút link nằm trong code-toolbar cùng Sao chép (v17)');

// 6e0. (v15) Mock crypto.subtle.digest trong trình duyệt test — KHÔNG sửa source.
// digest chỉ trả hash "đúng" khi input kết thúc bằng ':dk-test-1234' (sentinel),
// mọi input khác trả về 32 byte 0 -> mật khẩu sai vẫn bị từ chối như thật.
const mockDigest = await ev(`(async () => {
  try {
    const src = await (await fetch('./js/app.js')).text();
    const m = src.match(/FIXED_ADMIN_HASH\\s*=\\s*'([0-9a-fA-F]+):([0-9a-fA-F]+)'/);
    if (!m) return { ok: false, reason: 'không tìm thấy FIXED_ADMIN_HASH' };
    const expectedHex = m[2];
    const dec = new TextDecoder();
    const fakeDigest = async (algo, data) => {
      const text = dec.decode(data);
      const out = new Uint8Array(32);
      if (text.endsWith(':dk-test-1234')) {
        for (let i = 0; i < 32; i++) out[i] = parseInt(expectedHex.substr(i * 2, 2), 16);
      }
      return out.buffer;
    };
    const fakeSubtle = { digest: fakeDigest };
    let target = Crypto.prototype;
    let desc = Object.getOwnPropertyDescriptor(target, 'subtle');
    if (!desc) { target = window.crypto; desc = Object.getOwnPropertyDescriptor(target, 'subtle'); }
    if (!desc) return { ok: false, reason: 'không tìm thấy descriptor subtle' };
    window.__origSubtleDesc = { target, desc };
    Object.defineProperty(target, 'subtle', { configurable: true, get() { return fakeSubtle; } });
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: String(e) };
  }
})()`);
report(mockDigest.ok === true, `Mock crypto.subtle.digest cho test auth (${mockDigest.reason || 'OK'})`);

// 6e. (v11) Auth cố định: localStorage trống -> login mode, sai MK bị từ chối
const authFixed = await ev(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};
  // Giả lập profile mới: xóa mọi key liên quan auth trong localStorage
  localStorage.removeItem('tnhan_garden_v1_admin_hash');
  localStorage.removeItem('tnhan_garden_v1_admin_session');

  document.getElementById('btn-header-auth').click();
  await sleep(120);
  const d = document.getElementById('auth-dialog');
  out.dialogOpen = d.open === true;
  out.title = document.getElementById('auth-dialog-title').textContent;
  out.confirmHidden = document.getElementById('auth-confirm-group').classList.contains('hidden');
  out.submitText = document.getElementById('btn-auth-submit').textContent;

  // Click với tọa độ thật bên trong dialog (tránh handler backdrop-close
  // hiểu nhầm click synthetic clientX/Y=0 là bấm ra ngoài)
  const clickInDialog = (el) => {
    const r = document.getElementById('auth-dialog').getBoundingClientRect();
    el.dispatchEvent(new MouseEvent('click', {
      bubbles: true,
      clientX: r.left + r.width / 2,
      clientY: r.top + r.height / 2
    }));
  };

  // Nhập sai mật khẩu "nhan123" -> phải bị từ chối, không vào Admin
  document.getElementById('auth-password').value = 'nhan123';
  clickInDialog(document.getElementById('btn-auth-submit'));
  await sleep(400);
  out.stillGuest = document.getElementById('btn-header-add').classList.contains('hidden');
  out.dialogStillOpen = document.getElementById('auth-dialog').open === true;
  out.toastText = [...document.querySelectorAll('.toast')].map((t) => t.textContent).join('|');
  out.pwVal = document.getElementById('auth-password').value;

  // Đóng dialog, thử lại với mật khẩu đúng -> vào Admin
  clickInDialog(document.getElementById('btn-auth-cancel'));
  await sleep(100);
  document.getElementById('btn-header-auth').click();
  await sleep(120);
  document.getElementById('auth-password').value = 'dk-test-1234';
  clickInDialog(document.getElementById('btn-auth-submit'));
  await sleep(400);
  out.loginOk = !document.getElementById('btn-header-add').classList.contains('hidden');
  out.labelAfterLogin = document.getElementById('auth-button-label').textContent;

  // Đăng xuất lại — v15: phải qua confirm dialog (chờ >1.2s để qua guard)
  await sleep(1300);
  document.getElementById('btn-header-auth').click();
  await sleep(150);
  out.confirmShown = document.getElementById('confirm-dialog').open === true;
  document.getElementById('btn-confirm-ok').click();
  await sleep(250);
  out.loggedOut = document.getElementById('btn-header-add').classList.contains('hidden');
  out.labelAfterLogout = document.getElementById('auth-button-label').textContent;
  return out;
})()`);
report(authFixed.dialogOpen === true && authFixed.title === 'Đăng nhập Admin' &&
       authFixed.confirmHidden === true && authFixed.submitText === 'Đăng nhập',
  `v11: localStorage trống -> thẳng dialog "Đăng nhập Admin" (không còn setup)`);
report(authFixed.stillGuest === true && authFixed.dialogStillOpen === true,
  `v11: sai mật khẩu "nhan123" bị từ chối, vẫn ở chế độ Khách (stillGuest=${authFixed.stillGuest}, dialogOpen=${authFixed.dialogStillOpen}, toast="${authFixed.toastText}", pw="${authFixed.pwVal}")`);
report(authFixed.loginOk === true, 'v11: đúng mật khẩu cố định -> vào được Admin');
report(authFixed.labelAfterLogin === 'Admin · Thoát',
  `v15: nhãn nút auth khi Admin = "${authFixed.labelAfterLogin}"`);
report(authFixed.confirmShown === true && authFixed.loggedOut === true &&
       authFixed.labelAfterLogout === 'Đăng nhập',
  'v15: đăng xuất Admin phải qua confirm dialog');

// 6f. (v15) Nhấn Enter trong auth-dialog không còn tự đăng xuất về Khách
// Mở dialog, nhập mật khẩu sentinel, gửi Enter THẬT qua CDP
await ev(`(() => {
  document.getElementById('btn-header-auth').click();
})()`);
await new Promise((r) => setTimeout(r, 200));
await ev(`(() => {
  const pw = document.getElementById('auth-password');
  pw.focus();
  pw.value = 'dk-test-1234';
})()`);
// Enter thật #1: submit đăng nhập
await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
await new Promise((r) => setTimeout(r, 500));
const enterState1 = await ev(`(() => ({
  admin: !document.getElementById('btn-header-add').classList.contains('hidden'),
  label: document.getElementById('auth-button-label').textContent,
  dialogOpen: document.getElementById('auth-dialog').open === true,
  activeTag: document.activeElement ? document.activeElement.id || document.activeElement.tagName : ''
}))()`);
report(enterState1.admin === true && enterState1.dialogOpen === false &&
       enterState1.label === 'Admin · Thoát',
  `v15: Enter đăng nhập -> vào Admin, dialog đóng (label="${enterState1.label}", focus=${enterState1.activeTag})`);

// Enter thật #2 ngay sau khi dialog đóng -> KHÔNG được đăng xuất
await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
await new Promise((r) => setTimeout(r, 400));
const enterState2 = await ev(`(() => ({
  admin: !document.getElementById('btn-header-add').classList.contains('hidden'),
  label: document.getElementById('auth-button-label').textContent
}))()`);
report(enterState2.admin === true && enterState2.label === 'Admin · Thoát',
  'v15: Enter ngay sau đăng nhập vẫn giữ Admin (không tự đăng xuất)');

// Chờ >1.2s rồi bấm #btn-header-auth -> phải hiện confirm; Hủy vẫn Admin; Đồng ý mới về Khách
await new Promise((r) => setTimeout(r, 1300));
await ev(`document.getElementById('btn-header-auth').click()`);
await new Promise((r) => setTimeout(r, 200));
const confirmState = await ev(`(() => {
  const open = document.getElementById('confirm-dialog').open === true;
  if (open) document.getElementById('btn-confirm-cancel').click();
  return { open };
})()`);
await new Promise((r) => setTimeout(r, 250));
const afterCancel = await ev(`(() => ({
  admin: !document.getElementById('btn-header-add').classList.contains('hidden'),
  label: document.getElementById('auth-button-label').textContent
}))()`);
report(confirmState.open === true && afterCancel.admin === true && afterCancel.label === 'Admin · Thoát',
  'v15: bấm Đăng xuất -> confirm hiện; Hủy vẫn giữ Admin');

await ev(`document.getElementById('btn-header-auth').click()`);
await new Promise((r) => setTimeout(r, 200));
await ev(`(() => {
  if (document.getElementById('confirm-dialog').open) document.getElementById('btn-confirm-ok').click();
})()`);
await new Promise((r) => setTimeout(r, 250));
const afterConfirm = await ev(`(() => ({
  guest: document.getElementById('btn-header-add').classList.contains('hidden'),
  label: document.getElementById('auth-button-label').textContent
}))()`);
report(afterConfirm.guest === true && afterConfirm.label === 'Đăng nhập',
  'v15: Đồng ý confirm -> về chế độ Khách');

// Bulk Actions end-to-end: đăng nhập Admin -> Chọn nhiều -> đổi chủ đề -> xóa -> đăng xuất
const bulkFlow = await ev(`(async () => {
  const out = {};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Đăng nhập Admin bằng mật khẩu cố định (login mode)
  document.getElementById('btn-header-auth').click();
  await sleep(120);
  document.getElementById('auth-password').value = 'dk-test-1234';
  const r = document.getElementById('auth-dialog').getBoundingClientRect();
  document.getElementById('btn-auth-submit').dispatchEvent(new MouseEvent('click', {
    bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2
  }));
  await sleep(400);
  out.adminOn = !document.getElementById('btn-header-add').classList.contains('hidden');

  // Bật Chọn nhiều
  document.getElementById('btn-bulk-toggle').click();
  await sleep(150);
  out.checkboxes = document.querySelectorAll('.card-select input[type="checkbox"]').length;
  out.bulkBarVisible = !document.getElementById('bulk-bar').classList.contains('hidden');

  // Chọn tất cả thẻ đang hiển thị
  document.getElementById('btn-bulk-all').click();
  await sleep(150);
  out.countText = document.getElementById('bulk-count').textContent;

  // Chuyển chủ đề tất cả thẻ đã chọn
  const sel = document.getElementById('bulk-category');
  sel.value = 'Đời sống';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  await sleep(200);
  const all = window.GardenStore.getAll();
  out.allLife = all.every((n) => n.category === 'Đời sống');

  // Bỏ chọn -> tick 1 thẻ -> xóa đã chọn (confirm)
  document.getElementById('btn-bulk-all').click();
  await sleep(120);
  const firstCb = document.querySelector('.card-select input[type="checkbox"]');
  firstCb.click();
  await sleep(120);
  const before = window.GardenStore.getAll().length;
  document.getElementById('btn-bulk-delete').click();
  await sleep(150);
  const confirmVisible = document.getElementById('confirm-dialog').open === true;
  if (confirmVisible) document.getElementById('btn-confirm-ok').click();
  await sleep(200);
  out.deletedOne = (window.GardenStore.getAll().length === before - 1);

  // Đăng xuất -> confirm dialog (v15) -> về Khách, tắt Chọn nhiều
  document.getElementById('btn-header-auth').click();
  await sleep(200);
  out.logoutConfirmShown = document.getElementById('confirm-dialog').open === true;
  if (out.logoutConfirmShown) document.getElementById('btn-confirm-ok').click();
  await sleep(300);
  out.guestAgain = document.getElementById('btn-header-add').classList.contains('hidden');
  out.bulkToggleHiddenAfter = document.getElementById('btn-bulk-toggle').classList.contains('hidden');
  out.bulkBarHiddenAfter = document.getElementById('bulk-bar').classList.contains('hidden');
  out.noCheckbox = document.querySelectorAll('.card-select input[type="checkbox"]').length === 0;
  return out;
})()`);

report(bulkFlow.adminOn === true, 'Bulk test: đăng nhập Admin (mật khẩu cố định) thành công');
report(bulkFlow.checkboxes > 0 && bulkFlow.bulkBarVisible === true,
  `Bulk test: bật Chọn nhiều hiện ${bulkFlow.checkboxes} checkbox + thanh thao tác`);
report(bulkFlow.countText && /đã chọn/.test(bulkFlow.countText),
  `Bulk test: Chọn tất cả -> "${bulkFlow.countText}"`);
report(bulkFlow.allLife === true, 'Bulk test: chuyển chủ đề hàng loạt áp dụng cho mọi thẻ đã chọn');
report(bulkFlow.deletedOne === true, 'Bulk test: Xóa đã chọn xóa đúng 1 thẻ sau confirm');
report(bulkFlow.logoutConfirmShown === true, 'Bulk test: đăng xuất hiện confirm dialog');
report(bulkFlow.guestAgain === true && bulkFlow.bulkToggleHiddenAfter === true &&
       bulkFlow.bulkBarHiddenAfter === true && bulkFlow.noCheckbox === true,
  'Bulk test: đăng xuất về Khách, tắt Chọn nhiều, ẩn checkbox');

// Khôi phục crypto.subtle gốc sau khi test auth xong
await ev(`(() => {
  const saved = window.__origSubtleDesc;
  if (saved && saved.desc) {
    Object.defineProperty(saved.target, 'subtle', saved.desc);
  }
  return true;
})()`);

// Dọn các note test URL/link
await ev(`(() => {
  window.GardenStore.setAdminMode(true);
  const titles = ['__TEST_URL_BAD__', '__TEST_URL_BAD2__', '__TEST_URL_GOOD__', '__TEST_LINK_ONLY__', '__TEST_LINK_CODE__'];
  window.GardenStore.getAll().forEach((n) => { if (titles.includes(n.title)) window.GardenStore.deleteNote(n.id); });
  window.GardenStore.setAdminMode(false);
})()`);

// 6g. (v16) Desktop 1440×900: Sidebar trái + layout 2 cột
await cdp.send('Emulation.setDeviceMetricsOverride', {
  width: 1440, height: 900, deviceScaleFactor: 1, mobile: false
});
await new Promise((r) => setTimeout(r, 400));

const deskLayout = await ev(`(() => {
  const nav = document.querySelector('.filter-nav');
  const main = document.querySelector('.main-container');
  const nr = nav.getBoundingClientRect();
  const mr = main.getBoundingClientRect();
  const pills = [...document.querySelectorAll('.filter-pill')];
  const pillFit = pills.every((p) => p.scrollWidth <= p.clientWidth + 2);
  const info = document.getElementById('status-info').getBoundingClientRect();
  const sort = document.getElementById('sort-select').getBoundingClientRect();
  const infoCenter = info.top + info.height / 2;
  const sortCenter = sort.top + sort.height / 2;
  return {
    sidebarRight: nr.right,
    mainLeft: mr.left,
    pillCount: pills.length,
    pillFit,
    pillBad: pills.filter((p) => p.scrollWidth > p.clientWidth + 2).map((p) => p.textContent.trim()),
    // "Cùng hàng" = tâm dọc lệch nhau rất ít (2 phần tử cao khác nhau)
    sameRow: Math.abs(infoCenter - sortCenter) < 8,
    centerDiff: Math.abs(infoCenter - sortCenter),
    sortWidth: sort.width,
    docScroll: document.documentElement.scrollWidth,
    hasDivider: !!document.querySelector('.filter-divider'),
    searchVisible: !!document.getElementById('sidebar-search-input')
  };
})()`);
report(deskLayout.sidebarRight <= deskLayout.mainLeft + 4,
  `Desktop: sidebar trái của main (sidebarRight=${Math.round(deskLayout.sidebarRight)} <= mainLeft=${Math.round(deskLayout.mainLeft)})`);
report(deskLayout.pillFit === true && deskLayout.pillBad.length === 0,
  `Desktop: ${deskLayout.pillCount} pill chủ đề hiển thị trọn không cắt chữ`);
report(deskLayout.hasDivider === true && deskLayout.searchVisible === true,
  'Desktop: sidebar có ô tìm kiếm nhanh + dấu phân cách chủ đề');
report(deskLayout.sameRow === true && deskLayout.sortWidth < 260,
  `Desktop: status-bar 1 hàng (centerDiff=${deskLayout.centerDiff ? deskLayout.centerDiff.toFixed(1) : '?'}px, sortWidth=${Math.round(deskLayout.sortWidth)}px)`);
report(deskLayout.docScroll <= 1440, `Desktop 1440: không tràn ngang (scrollWidth=${deskLayout.docScroll})`);

// Chủ đề tên dài -> vẫn trọn vẹn, không tràn trang
const longCat = await ev(`(async () => {
  window.GardenStore.setAdminMode(true);
  const ok = window.GardenStore.addCategory('Mail & Outlook Công Việc');
  await new Promise((r) => setTimeout(r, 250));
  const pill = [...document.querySelectorAll('.filter-pill')].find((p) => p.textContent.includes('Mail & Outlook'));
  const res = {
    added: ok,
    pillFound: !!pill,
    pillFit: pill ? pill.scrollWidth <= pill.clientWidth + 2 : false,
    pillText: pill ? pill.querySelector('.pill-name').textContent : '',
    docScroll: document.documentElement.scrollWidth
  };
  window.GardenStore.setAdminMode(false);
  return res;
})()`);
report(longCat.added === true && longCat.pillFound === true && longCat.pillFit === true &&
       longCat.pillText === 'Mail & Outlook Công Việc' && longCat.docScroll <= 1440,
  `Desktop: chủ đề dài "${longCat.pillText}" hiển thị trọn vẹn (scrollWidth=${longCat.docScroll})`);
// Dọn chủ đề test (chuyển thẻ về chủ đề khác, không mất dữ liệu)
await ev(`(() => {
  window.GardenStore.setAdminMode(true);
  window.GardenStore.deleteCategory('Mail & Outlook Công Việc');
  window.GardenStore.setAdminMode(false);
})()`);

// Ô lọc nhanh sidebar: gõ không dấu -> lọc giảm, xóa -> trở lại
const sideSearch = await ev(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const input = document.getElementById('sidebar-search-input');
  const total = document.querySelectorAll('.note-card').length;
  input.value = 'may in';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await sleep(250);
  const filtered = document.querySelectorAll('.note-card').length;
  const badge = document.getElementById('status-filter-badge-wrap').textContent;
  // Xóa bằng nút ×
  document.getElementById('sidebar-search-clear').click();
  await sleep(250);
  const restored = document.querySelectorAll('.note-card').length;
  const inputAfter = input.value;
  return { total, filtered, badge, restored, inputAfter };
})()`);
report(sideSearch.filtered > 0 && sideSearch.filtered < sideSearch.total,
  `Sidebar search "may in": ${sideSearch.total} -> ${sideSearch.filtered} thẻ`);
report(/Lọc: may in/.test(sideSearch.badge), 'Sidebar search: chip "Lọc:" hiện trên status-bar');
report(sideSearch.restored === sideSearch.total && sideSearch.inputAfter === '',
  `Sidebar search: nút × xóa -> trả lại ${sideSearch.restored} thẻ`);

// 6h. (v17) Đồng bộ qua ./data/garden-notes.json — merge/payload/tombstone
const repoSync = await ev(`(async () => {
  const S = window.GardenStore;
  const out = {};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // File repo thật (rỗng) đã được fetch khi load -> merge trả 0 thay đổi êm
  const res = await fetch('./data/garden-notes.json', { cache: 'no-store' });
  out.fileOk = res.ok;
  const payload0 = await res.json();
  out.emptyMerge = S.mergeRepoNotes(payload0);

  // 1) Máy mới: note id chưa có -> added
  const noteA = { id: 'repo_test_a', title: 'Repo A', category: '', content: 'x', code: '', url: '', tags: [], pinned: false, createdAt: 1, updatedAt: 100 };
  const r1 = S.mergeRepoNotes({ version: 1, app: 'tnhan-garden', updatedAt: 200, categories: ['Chủ Đề Repo'], notes: [noteA], deletedNoteIds: [] });
  out.r1 = r1;
  out.hasA = S.getAll().some((n) => n.id === 'repo_test_a');

  // 2) Local mới hơn -> repo cũ không ghi đè
  S.setAdminMode(true);
  S.updateNote('repo_test_a', { title: 'Repo A local sửa' }); // updatedAt = now >> 200
  const r2 = S.mergeRepoNotes({ version: 1, updatedAt: 200, notes: [{ ...noteA, title: 'Repo ghi đè' }], deletedNoteIds: [] });
  out.r2 = r2;
  out.localKept = S.getAll().find((n) => n.id === 'repo_test_a').title === 'Repo A local sửa';

  // 3) Xóa -> tombstone; Undo (restoreNote) -> gỡ tombstone
  S.deleteNote('repo_test_a');
  const tombAfterDel = JSON.parse(localStorage.getItem('tnhan_garden_v1_deleted_repo_ids') || '{}');
  out.tombAfterDel = !!tombAfterDel['repo_test_a'];
  const idx = S.getAll().length;
  S.restoreNote({ ...noteA, title: 'Repo A local sửa', updatedAt: Date.now() }, idx);
  const tombAfterUndo = JSON.parse(localStorage.getItem('tnhan_garden_v1_deleted_repo_ids') || '{}');
  out.tombAfterUndo = !('repo_test_a' in tombAfterUndo);

  // 4) Xóa hẳn -> payload cũ không hồi sinh
  S.deleteNote('repo_test_a');
  const r3 = S.mergeRepoNotes({ version: 1, updatedAt: 200, notes: [noteA], deletedNoteIds: [] });
  out.r3 = r3;
  out.stillGone = !S.getAll().some((n) => n.id === 'repo_test_a');

  // 5) deletedNoteIds của repo xóa đúng thẻ local cũ
  const noteB = { id: 'repo_test_b', title: 'Repo B', category: '', content: '', code: '', url: '', tags: [], pinned: false, createdAt: 1, updatedAt: 50 };
  S.mergeRepoNotes({ version: 1, updatedAt: 300, notes: [noteB], deletedNoteIds: [] });
  const r4 = S.mergeRepoNotes({ version: 1, updatedAt: 400, notes: [], deletedNoteIds: ['repo_test_b'] });
  out.r4 = r4;
  out.bGone = !S.getAll().some((n) => n.id === 'repo_test_b');

  // 6) buildRepoNotesPayload: loại #private/#riengtu, sắp xếp id, admin-gated
  S.addNote({ title: 'P', category: '', content: '', code: '', tags: ['#private'], pinned: false, url: '' });
  S.addNote({ title: 'R', category: '', content: '', code: '', tags: ['riengtu'], pinned: false, url: '' });
  S.addNote({ title: 'N', category: '', content: '', code: '', tags: ['ok'], pinned: false, url: '' });
  const payload = S.buildRepoNotesPayload({ excludePrivateTag: true });
  const titles = payload.notes.map((n) => n.title);
  const ids = payload.notes.map((n) => String(n.id));
  const sorted = ids.every((v, i) => i === 0 || String(ids[i - 1]).localeCompare(v) <= 0);
  out.payload = {
    app: payload.app, version: payload.version,
    noP: !titles.includes('P'), noR: !titles.includes('R'), hasN: titles.includes('N'),
    sorted, hasTomb: Array.isArray(payload.deletedNoteIds),
    guestNull: (() => { S.setAdminMode(false); const g = S.buildRepoNotesPayload(); S.setAdminMode(true); return g === null; })()
  };
  // dọn thẻ test
  S.getAll().filter((n) => ['P', 'R', 'N'].includes(n.title) || n.id.startsWith('repo_test_'))
    .forEach((n) => S.deleteNote(n.id));
  S.setAdminMode(false);
  await sleep(200);
  return out;
})()`);
report(repoSync.fileOk === true, 'v17: fetch ./data/garden-notes.json OK (file repo tồn tại)');
report(repoSync.emptyMerge.added === 0 && repoSync.emptyMerge.updated === 0 && repoSync.emptyMerge.removed === 0,
  'v17: file rỗng merge -> 0 thay đổi');
report(repoSync.r1.added === 1 && repoSync.hasA === true, 'v17: merge thêm thẻ mới từ repo (added=1)');
report(repoSync.localKept === true, 'v17: local updatedAt mới hơn -> giữ bản local');
report(repoSync.tombAfterDel === true && repoSync.tombAfterUndo === true,
  'v17: xóa ghi tombstone, Hoàn tác gỡ tombstone');
report(repoSync.stillGone === true, 'v17: đã xóa hẳn -> payload cũ không hồi sinh thẻ');
report(repoSync.bGone === true, 'v17: deletedNoteIds của repo xóa đúng thẻ local');
report(repoSync.payload.app === 'tnhan-garden' && repoSync.payload.version === 1 &&
       repoSync.payload.noP === true && repoSync.payload.noR === true && repoSync.payload.hasN === true,
  'v17: buildRepoNotesPayload loại #private/#riengtu, giữ thẻ thường');
report(repoSync.payload.sorted === true && repoSync.payload.hasTomb === true,
  'v17: payload sắp xếp theo id + có deletedNoteIds');
report(repoSync.payload.guestNull === true, 'v17: Khách gọi buildRepoNotesPayload -> null (admin-gated)');

// 6i. (v17) Nút Sao chép nằm TRÊN <pre>, không đè vùng cuộn — thẻ chính + Reader Mode
const copyBtnPos = await ev(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const card = document.querySelector('.note-card .code-wrapper');
  if (!card) return { cardFound: false };
  const btn = card.querySelector('.btn-copy');
  const pre = card.querySelector('pre');
  const br = btn.getBoundingClientRect();
  const pr = pre.getBoundingClientRect();
  const cardOk = br.bottom <= pr.top + 1 && br.right <= pr.right + 1;
  // Mở Reader Mode của thẻ đầu có code
  const cardEl = card.closest('.note-card');
  const readBtn = cardEl && cardEl.querySelector('.btn-read');
  let readerOk = null;
  if (readBtn) {
    readBtn.click();
    await sleep(300);
    const rd = document.querySelector('#reader-dialog .code-wrapper');
    if (rd) {
      const rb = rd.querySelector('.btn-copy').getBoundingClientRect();
      const rp = rd.querySelector('pre').getBoundingClientRect();
      readerOk = rb.bottom <= rp.top + 1;
    }
    document.getElementById('btn-close-reader')?.click();
    await sleep(150);
  }
  return { cardFound: true, cardOk, readerOk, gap: pr.top - br.bottom };
})()`);
report(copyBtnPos.cardFound === true && copyBtnPos.cardOk === true,
  `v17: nút Sao chép nằm trên <pre> (gap=${copyBtnPos.gap !== undefined ? copyBtnPos.gap.toFixed(1) : '?'}px)`);
if (copyBtnPos.readerOk !== null) {
  report(copyBtnPos.readerOk === true, 'v17: Reader Mode cũng có nút Sao chép trên <pre>');
}

// 6j. (v17) Viewport 1366×768: không tràn ngang
await cdp.send('Emulation.setDeviceMetricsOverride', {
  width: 1366, height: 768, deviceScaleFactor: 1, mobile: false
});
await new Promise((r) => setTimeout(r, 400));
const w1366 = await ev(`(() => ({
  docScroll: document.documentElement.scrollWidth,
  winW: window.innerWidth
}))()`);
report(w1366.docScroll <= 1366, `v17: 1366×768 không tràn ngang (scrollWidth=${w1366.docScroll})`);

// Trở lại viewport mobile cho phần kiểm lỗi cuối
await cdp.send('Emulation.setDeviceMetricsOverride', {
  width: 390, height: 844, deviceScaleFactor: 2, mobile: true
});
await new Promise((r) => setTimeout(r, 300));

// 7. Không lỗi console / CSP / network
await new Promise((r) => setTimeout(r, 800));
if (consoleErrors.length === 0) {
  report(true, '0 lỗi console / CSP / network');
} else {
  report(false, `${consoleErrors.length} lỗi console/network:`);
  consoleErrors.slice(0, 10).forEach((e) => console.log(`    - ${e}`));
}

/* ---------- Dọn dẹp & kết quả ---------- */
await cleanup();

if (failures === 0) {
  console.log('\n=== TẤT CẢ KIỂM TRA CDP ĐỀU PASS ===');
  process.exit(0);
} else {
  console.log(`\n=== ${failures} KIỂM TRA CDP THẤT BẠI ===`);
  process.exit(1);
}
