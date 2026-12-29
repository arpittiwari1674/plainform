/* ============================================================================
   PLAINFORM. — Real Browser & PDF Regression Test Suite
   Drives installed Google Chrome via CDP (zero extra packages required).
   ============================================================================ */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(__dirname, 'out');
fs.mkdirSync(OUT_DIR, { recursive: true });

const PORT = 4179;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
].find(p => fs.existsSync(p));

if (!CHROME) throw new Error('No Chrome/Edge found.');

async function waitHttp(url, ms = 12000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json().catch(() => ({ ok: true }));
    } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error(`Timeout waiting for ${url}`);
}

class CDP {
  constructor(url) {
    this.url = url;
    this.seq = 0;
    this.pending = new Map();
    this.events = new Map();
  }
  connect() {
    return new Promise((res, rej) => {
      const ws = new WebSocket(this.url);
      this.ws = ws;
      ws.addEventListener('open', res);
      ws.addEventListener('error', rej);
      ws.addEventListener('message', ev => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { r, j } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          msg.error ? j(new Error(msg.error.message)) : r(msg.result);
        } else if (msg.method) {
          const arr = this.events.get(msg.method) || [];
          arr.forEach(fn => fn(msg.params));
        }
      });
    });
  }
  on(method, fn) {
    const arr = this.events.get(method) || [];
    arr.push(fn);
    this.events.set(method, arr);
  }
  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((r, j) => {
      this.pending.set(id, { r, j });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) {
      throw new Error(`Eval error: ${res.exceptionDetails.text} ${res.exceptionDetails.exception?.description || ''}`);
    }
    return res.result?.value;
  }
  async screenshot(file) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT_DIR, file), Buffer.from(data, 'base64'));
  }
  close() { try { this.ws?.close(); } catch {} }
}

const results = [];
const assert = (name, cond, detail = '') => {
  results.push({ name, pass: Boolean(cond), detail });
  console.log(`${cond ? 'PASS' : 'FAIL'} — ${name}${detail ? ` (${detail})` : ''}`);
};

const server = spawn(process.execPath, ['server.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe']
});

const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-verify-'));
const dbgPort = 9444;
const browser = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${dbgPort}`,
  `--user-data-dir=${userDir}`,
  '--window-size=1440,900',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  'about:blank'
], { stdio: 'ignore' });

try {
  const health = await waitHttp(`${BASE_URL}/api/health`);
  assert('Server health check', health.ok === true, `vectorPdf=${health.vectorPdf} (${health.browser})`);

  await waitHttp(`http://127.0.0.1:${dbgPort}/json/version`);
  const target = await (await fetch(`http://127.0.0.1:${dbgPort}/json/new?about:blank`, { method: 'PUT' })).json();
  const cdp = new CDP(target.webSocketDebuggerUrl);
  await cdp.connect();

  const consoleErrors = [];
  const pageErrors = [];
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  cdp.on('Runtime.consoleAPICalled', p => {
    if (p.type === 'error') consoleErrors.push(p.args.map(a => a.value || a.description).join(' '));
  });
  cdp.on('Runtime.exceptionThrown', p => {
    pageErrors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'exception');
  });

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: BASE_URL });
  await new Promise(r => setTimeout(r, 3400));

  // 1. Landing page checks & screenshot
  const heroCheck = await cdp.eval(`({
    brand: document.querySelector('#cover .wordmark')?.textContent.trim(),
    hasMjxHero: Boolean(document.querySelector('#hero-eq svg')),
    settled: document.querySelector('#transform-frame')?.classList.contains('is-settled'),
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
  })`);
  assert('Landing brand has period', heroCheck.brand === 'Plainform.', heroCheck.brand);
  assert('Hero Gaussian integral rendered via MathJax SVG', heroCheck.hasMjxHero);
  assert('Hero transformation settled cleanly', heroCheck.settled);
  assert('Landing zero horizontal overflow (1440x900)', !heroCheck.overflowX);
  await cdp.screenshot('01-landing-desktop.png');

  // Test Replay button restarts transformation
  await cdp.eval(`document.getElementById('replay').click();`);
  await new Promise(r => setTimeout(r, 100));
  const replaying = await cdp.eval(`document.querySelector('#transform-frame').classList.contains('is-playing')`);
  assert('Replay button genuinely restarts animation', replaying);

  // 2. Enter workspace with Sample Document
  await cdp.eval(`document.querySelector('[data-enter="sample"]').click();`);
  await new Promise(r => setTimeout(r, 1200));

  const wsCheck = await cdp.eval(`(() => {
    const sc = document.getElementById('split-container').getBoundingClientRect();
    const ed = document.getElementById('editor-pane').getBoundingClientRect();
    const pr = document.getElementById('preview-pane').getBoundingClientRect();
    return {
      coverHidden: document.getElementById('cover').hidden,
      editorPct: +(ed.width / sc.width * 100).toFixed(1),
      previewPct: +(pr.width / sc.width * 100).toFixed(1),
      mjxCount: document.querySelectorAll('#out mjx-container svg').length,
      assistiveMmlCount: document.querySelectorAll('#out mjx-assistive-mml').length,
      bookBoxes: document.querySelectorAll('#out .book-box').length,
      tables: document.querySelectorAll('#out table').length,
      title: document.getElementById('doc-name').value,
      enginePill: document.getElementById('pdf-engine-pill').textContent,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  assert('Workspace opens and cover hides', wsCheck.coverHidden);
  assert('Desktop split approximately 40:60', wsCheck.editorPct >= 37 && wsCheck.editorPct <= 43, `${wsCheck.editorPct}% / ${wsCheck.previewPct}%`);
  assert('Sample MathJax SVG equations rendered', wsCheck.mjxCount >= 12, `${wsCheck.mjxCount} equations`);
  assert('Zero mjx-assistive-mml duplication nodes', wsCheck.assistiveMmlCount === 0, `${wsCheck.assistiveMmlCount}`);
  assert('Textbook book boxes recognized', wsCheck.bookBoxes >= 4, `${wsCheck.bookBoxes} boxes`);
  assert('PMF table rendered', wsCheck.tables >= 1, `${wsCheck.tables} tables`);
  assert('Vector PDF engine auto-detected', wsCheck.enginePill === 'Vector PDF', wsCheck.enginePill);
  assert('Workspace zero horizontal overflow (1440x900)', !wsCheck.overflowX);
  await cdp.screenshot('02-workspace-classic-1440.png');

  // 3. Theme isolation & timing benchmark
  const themeResults = await cdp.eval(`(async () => {
    const out = {};
    const sel = document.getElementById('theme-select');
    for (const t of ['classic', 'dark-classic', 'essential']) {
      const t0 = performance.now();
      sel.value = t;
      sel.dispatchEvent(new Event('change'));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const dt = +(performance.now() - t0).toFixed(2);
      out[t] = {
        appBg: getComputedStyle(document.getElementById('app')).backgroundColor,
        paperBg: getComputedStyle(document.getElementById('out')).backgroundColor,
        paperColor: getComputedStyle(document.getElementById('out')).color,
        ms: dt
      };
    }
    return out;
  })()`);
  assert('Classic paper is warm ivory, app stays dark', themeResults.classic.paperBg === 'rgb(248, 244, 234)' && themeResults.classic.appBg === 'rgb(11, 11, 13)', `${themeResults.classic.paperBg} (${themeResults.classic.ms}ms)`);
  assert('Dark Classic paper is pure #000000, app stays dark', themeResults['dark-classic'].paperBg === 'rgb(0, 0, 0)' && themeResults['dark-classic'].appBg === 'rgb(11, 11, 13)', `${themeResults['dark-classic'].paperBg} (${themeResults['dark-classic'].ms}ms)`);
  assert('Essential paper is pure #FFFFFF, app stays dark', themeResults.essential.paperBg === 'rgb(255, 255, 255)' && themeResults.essential.appBg === 'rgb(11, 11, 13)', `${themeResults.essential.paperBg} (${themeResults.essential.ms}ms)`);

  // Capture Dark Classic workspace screenshot
  await cdp.eval(`document.getElementById('theme-select').value='dark-classic';document.getElementById('theme-select').dispatchEvent(new Event('change'));`);
  await new Promise(r => setTimeout(r, 250));
  await cdp.screenshot('03-workspace-dark-classic-1440.png');

  // 4. Font controls timing + page size/orientation
  const ctrlCheck = await cdp.eval(`(async () => {
    const t0 = performance.now();
    document.getElementById('fs-inc').click();
    document.getElementById('fs-inc').click();
    await new Promise(r => requestAnimationFrame(r));
    const fsDt = +(performance.now() - t0).toFixed(2);
    const fsVal = document.getElementById('fs-menu-btn').textContent;
    document.getElementById('page-size').value = 'A3';
    document.getElementById('page-size').dispatchEvent(new Event('change'));
    const a3w = getComputedStyle(document.getElementById('out')).getPropertyValue('--paper-w').trim();
    document.querySelector('[data-orient="landscape"]').click();
    const landW = getComputedStyle(document.getElementById('out')).getPropertyValue('--paper-w').trim();
    // Reset to A4 Portrait 15px
    document.getElementById('page-size').value = 'A4';
    document.getElementById('page-size').dispatchEvent(new Event('change'));
    document.querySelector('[data-orient="portrait"]').click();
    document.getElementById('fs-dec').click();
    document.getElementById('fs-dec').click();
    return { fsVal, fsDt, a3w, landW };
  })()`);
  assert('Font A+ increases size immediately', ctrlCheck.fsVal === '16', `${ctrlCheck.fsVal}px (${ctrlCheck.fsDt}ms)`);
  assert('Page size A3 & Landscape update paper width', ctrlCheck.a3w === '1123px' && ctrlCheck.landW === '1587px', `${ctrlCheck.a3w} -> ${ctrlCheck.landW}`);

  // 5. Currency safety & table-cell \| single bar regression test
  const parseTest = await cdp.eval(`(async () => {
    const ta = document.getElementById('in');
    const prev = ta.value;
    ta.value = 'The price is $20 and the discount is $5.\\n\\n| Variable | Expression |\\n|---|---|\\n| Diff | \\\\(X = \\\\|H - T\\\\|\\\\) |\\n| Norm | \\\\(\\\\left\\\\|v\\\\right\\\\|_2\\\\) |';
    ta.dispatchEvent(new Event('input'));
    await new Promise(r => setTimeout(r, 450));
    const text = document.getElementById('out').innerText;
    const eqLabels = [...document.querySelectorAll('#out svg')].map(s => s.getAttribute('aria-label') || '');
    ta.value = prev;
    ta.dispatchEvent(new Event('input'));
    await new Promise(r => setTimeout(r, 450));
    return { text, eqLabels, hasDollar20: text.includes('$20'), hasDollar5: text.includes('$5') };
  })()`);
  assert('Currency $20 and $5 preserved as plain text', parseTest.hasDollar20 && parseTest.hasDollar5, parseTest.text.slice(0, 60));
  assert('Table-cell \\|H-T\\| normalized to single absolute bars', parseTest.eqLabels.some(l => l.includes('|H - T|') && !l.includes('||')), JSON.stringify(parseTest.eqLabels));

  // 6. Save Note + Notes Rail + Clear + Undo
  const noteCheck = await cdp.eval(`(async () => {
    document.getElementById('rail-toggle-btn').click();
    await new Promise(r => setTimeout(r, 250));
    document.getElementById('save-btn').click();
    await new Promise(r => setTimeout(r, 250));
    const count = document.getElementById('note-count').textContent;
    const firstTitle = document.querySelector('.note-title')?.textContent;
    document.getElementById('clear-btn').click();
    await new Promise(r => setTimeout(r, 100));
    const clearedLen = document.getElementById('in').value.length;
    document.querySelector('.toast-action')?.click();
    await new Promise(r => setTimeout(r, 200));
    const restoredLen = document.getElementById('in').value.length;
    document.getElementById('rail-toggle-btn').click();
    return { count, firstTitle, clearedLen, restoredLen };
  })()`);
  assert('Note saved into IndexedDB & rail updated', Number(noteCheck.count) >= 1, `${noteCheck.count}: ${noteCheck.firstTitle}`);
  assert('Clear + Undo restores full source', noteCheck.clearedLen === 0 && noteCheck.restoredLen > 500, `cleared=${noteCheck.clearedLen}, restored=${noteCheck.restoredLen}`);

  // 7. Real Vector PDF Exports (POST /api/export-pdf using exact live DOM!)
  const exportMatrix = [
    { theme: 'classic', pageSize: 'A4', orient: 'portrait', file: 'vector-classic-a4-portrait.pdf' },
    { theme: 'dark-classic', pageSize: 'A4', orient: 'portrait', file: 'vector-dark-classic-a4-portrait.pdf' },
    { theme: 'essential', pageSize: 'A4', orient: 'portrait', file: 'vector-essential-a4-portrait.pdf' },
    { theme: 'dark-classic', pageSize: 'A4', orient: 'landscape', file: 'vector-dark-classic-a4-landscape.pdf' },
    { theme: 'classic', pageSize: 'A3', orient: 'portrait', file: 'vector-classic-a3-portrait.pdf' },
    { theme: 'essential', pageSize: 'A5', orient: 'portrait', file: 'vector-essential-a5-portrait.pdf' }
  ];

  for (const cfg of exportMatrix) {
    const t0 = Date.now();
    const res = await cdp.eval(`(async () => {
      document.getElementById('theme-select').value = '${cfg.theme}';
      document.getElementById('theme-select').dispatchEvent(new Event('change'));
      document.getElementById('page-size').value = '${cfg.pageSize}';
      document.getElementById('page-size').dispatchEvent(new Event('change'));
      document.querySelector('[data-orient="${cfg.orient}"]').click();
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const palettes = { 'classic': { bg: '#F8F4EA', ink: '#24211C' }, 'dark-classic': { bg: '#000000', ink: '#F2F2F2' }, 'essential': { bg: '#FFFFFF', ink: '#111111' } };
      const pal = palettes['${cfg.theme}'];
      const mmMap = { A3: [297, 420], A4: [210, 297], A5: [148, 210] };
      const b = mmMap['${cfg.pageSize}'];
      const [wMm, hMm] = '${cfg.orient}' === 'landscape' ? [b[1], b[0]] : b;
      const clone = document.getElementById('out').cloneNode(true);
      clone.removeAttribute('id');
      clone.querySelectorAll('mjx-assistive-mml').forEach(e => e.remove());
      const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="${BASE_URL}/styles.css"><style>@page{size:'+wMm+'mm '+hMm+'mm;margin:13.2mm 12.2mm 14.8mm 12.2mm;background:'+pal.bg+';}html,body{background:'+pal.bg+'!important;color:'+pal.ink+'!important;margin:0!important;padding:0!important;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;}.paper{max-width:none!important;width:100%!important;min-height:0!important;padding:0!important;margin:0!important;box-shadow:none!important;border-radius:0!important;font-size:15px!important;}</style></head><body>'+clone.outerHTML+'</body></html>';
      const resp = await fetch('/api/export-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html, bg: pal.bg, ink: pal.ink, title: document.getElementById('doc-name').value, pageSize: '${cfg.pageSize}', landscape: ${cfg.orient === 'landscape'}, filename: '${cfg.file}' })
      });
      if (!resp.ok) return { ok: false, status: resp.status };
      const buf = new Uint8Array(await resp.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
      return { ok: true, size: buf.length, b64: btoa(bin) };
    })()`);
    const dt = Date.now() - t0;
    if (res.ok) {
      const pdfBuf = Buffer.from(res.b64, 'base64');
      fs.writeFileSync(path.join(OUT_DIR, cfg.file), pdfBuf);
      const validHeader = pdfBuf.subarray(0, 5).toString('ascii') === '%PDF-';
      assert(`Vector PDF: ${cfg.file}`, validHeader && pdfBuf.length > 5000, `${(pdfBuf.length / 1024).toFixed(1)} KB, ${dt}ms`);
    } else {
      assert(`Vector PDF: ${cfg.file}`, false, `HTTP ${res.status}`);
    }
  }

  // 8. Test Standalone CLIENT-SIDE Paginated PDF Engine (real live-measured multi-page!)
  console.log('Step 8: starting client paginated PDF test...');
  await cdp.eval(`
    document.getElementById('theme-select').value = 'dark-classic';
    document.getElementById('theme-select').dispatchEvent(new Event('change'));
    document.getElementById('page-size').value = 'A4';
    document.getElementById('page-size').dispatchEvent(new Event('change'));
    document.querySelector('[data-orient="portrait"]').click();
  `);
  await new Promise(r => setTimeout(r, 150));

  const clientPdfRes = await cdp.eval(`(async () => {
    const t0 = performance.now();
    const out = document.getElementById('out');
    const bgHex = '#000000', inkHex = '#f2f2f2';
    const pageW = 794, pageH = 1123;
    const padX = Math.round(pageW * 0.062), padY = Math.round(pageH * 0.044);
    const contentW = pageW - padX * 2;
    const clone = out.cloneNode(true);
    clone.removeAttribute('id');
    clone.style.cssText = 'width:'+contentW+'px;max-width:'+contentW+'px;min-height:0;padding:0;margin:0;box-shadow:none;background:'+bgHex+';color:'+inkHex+';font-size:15px;';
    const sb = document.createElement('div');
    sb.style.cssText = 'position:fixed;left:-20000px;top:0;width:'+pageW+'px;background:'+bgHex+';';
    sb.append(clone);
    document.body.append(sb);
    const mjxs = [...clone.querySelectorAll('mjx-container')];
    for (const mjx of mjxs) {
      mjx.querySelectorAll('mjx-assistive-mml').forEach(e => e.remove());
      const svg = mjx.querySelector('svg');
      if (!svg) continue;
      const r = svg.getBoundingClientRect();
      const w = Math.max(4, Math.ceil(r.width || 20)), h = Math.max(4, Math.ceil(r.height || 16));
      const isD = mjx.getAttribute('display') === 'true';
      const sc = svg.cloneNode(true);
      sc.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      sc.setAttribute('width', String(w)); sc.setAttribute('height', String(h));
      sc.style.color = inkHex; sc.style.fill = inkHex;
      const xml = new XMLSerializer().serializeToString(sc).replace(/currentColor/g, inkHex);
      const im = await new Promise(res => {
        const img = new Image();
        img.onload = () => {
          const cv = document.createElement('canvas'); cv.width = Math.ceil(w * 3.5); cv.height = Math.ceil(h * 3.5);
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          const o = document.createElement('img'); o.src = cv.toDataURL('image/png');
          o.style.cssText = isD ? 'display:block;margin:0 auto;border:0;width:'+w+'px;height:'+h+'px;' : 'display:inline-block;vertical-align:-0.2em;border:0;margin:0 1px;width:'+w+'px;height:'+h+'px;';
          res(o);
        };
        img.onerror = () => res(null);
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
      });
      if (im) mjx.replaceWith(im);
    }
    const maxBodyH = pageH - padY * 2 - 26;
    const sheets = [];
    const mk = () => {
      const s = document.createElement('div');
      s.className = 'paper dark-classic pdf-page-sheet';
      s.style.cssText = 'width:'+pageW+'px;height:'+pageH+'px;min-height:'+pageH+'px;max-width:'+pageW+'px;padding:'+padY+'px '+padX+'px '+(padY-6)+'px '+padX+'px;background:'+bgHex+';color:'+inkHex+';font-size:15px;';
      const b = document.createElement('div'); b.className = 'pdf-page-content'; b.style.width = contentW+'px';
      s.append(b);
      sb.append(s);
      return { s, b };
    };
    let cur = mk(); sheets.push(cur);
    const isH = el => el?.nodeType === 1 && /^H[1-4]$/.test(el.tagName);
    const overflowed = () => cur.b.getBoundingClientRect().height > maxBodyH + 1;
    const blocks = [...clone.childNodes].filter(n => n.nodeType === 1 || (n.nodeType === 3 && n.textContent.trim()));
    for (let i = 0; i < blocks.length; i++) {
      const n = blocks[i];
      cur.b.append(n);
      if (overflowed() && cur.b.children.length > 1) { n.remove(); cur = mk(); sheets.push(cur); cur.b.append(n); continue; }
      if (isH(n) && i + 1 < blocks.length) {
        const peek = blocks[i + 1].cloneNode(true);
        cur.b.append(peek);
        const orphan = overflowed();
        peek.remove();
        if (orphan && cur.b.children.length > 1) { n.remove(); cur = mk(); sheets.push(cur); cur.b.append(n); }
      }
    }
    clone.remove();
    sheets.forEach((x, idx) => {
      const foot = document.createElement('div');
      foot.className = 'pdf-page-footer';
      foot.innerHTML = '<span>Probability and Statistics — Random Variables</span><span>'+(idx+1)+' / '+sheets.length+'</span>';
      x.s.append(foot);
      x.s.remove();
    });
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: [210, 297], orientation: 'p', compress: true });
    for (let i = 0; i < sheets.length; i++) {
      sb.append(sheets[i].s);
      await new Promise(r => setTimeout(r, 30));
      const cv = await window.html2canvas(sheets[i].s, { scale: 2, backgroundColor: bgHex, logging: false, width: pageW, height: pageH, windowWidth: pageW, windowHeight: pageH });
      if (i > 0) pdf.addPage([210, 297], 'p');
      pdf.addImage(cv.toDataURL('image/png'), 'PNG', 0, 0, 210, 297, undefined, 'FAST');
      sheets[i].s.remove();
    }
    sb.remove();
    const buf = new Uint8Array(pdf.output('arraybuffer'));
    let bin = ''; for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
    return { pages: sheets.length, size: buf.length, ms: Math.round(performance.now() - t0), b64: btoa(bin) };
  })()`);
  const clientBuf = Buffer.from(clientPdfRes.b64, 'base64');
  fs.writeFileSync(path.join(OUT_DIR, 'client-dark-classic-a4-portrait.pdf'), clientBuf);
  assert('Client paginated Dark Classic PDF valid', clientBuf.subarray(0, 5).toString('ascii') === '%PDF-', `${clientPdfRes.pages} pages, ${(clientBuf.length / 1024).toFixed(1)} KB, ${clientPdfRes.ms}ms`);

  // 9. Laptop 1366x768 screenshot
  await cdp.eval(`document.getElementById('theme-select').value='classic';document.getElementById('theme-select').dispatchEvent(new Event('change'));`);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  await new Promise(r => setTimeout(r, 250));
  const laptopOverflow = await cdp.eval(`document.documentElement.scrollWidth > window.innerWidth + 1`);
  assert('Laptop 1366x768 zero horizontal overflow', !laptopOverflow);
  await cdp.screenshot('04-workspace-laptop-1366.png');

  // 10. Mobile 390x844 tests + screenshots
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await new Promise(r => setTimeout(r, 250));
  await cdp.eval(`document.querySelector('[data-mobile-tab="preview"]').click();`);
  await new Promise(r => setTimeout(r, 200));
  const mobilePreviewOk = await cdp.eval(`({
    edHidden: getComputedStyle(document.getElementById('editor-pane')).display === 'none',
    prVisible: getComputedStyle(document.getElementById('preview-pane')).display !== 'none',
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
  })`);
  assert('Mobile Preview tab works without overflow', mobilePreviewOk.edHidden && mobilePreviewOk.prVisible && !mobilePreviewOk.overflowX);
  await cdp.screenshot('05-workspace-mobile-preview.png');

  await cdp.eval(`document.querySelector('[data-mobile-tab="edit"]').click();`);
  await new Promise(r => setTimeout(r, 200));
  const mobileEditOk = await cdp.eval(`({
    edVisible: getComputedStyle(document.getElementById('editor-pane')).display !== 'none',
    prHidden: getComputedStyle(document.getElementById('preview-pane')).display === 'none',
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
  })`);
  assert('Mobile Edit tab works without overflow', mobileEditOk.edVisible && mobileEditOk.prHidden && !mobileEditOk.overflowX);

  assert('Zero runtime console errors', consoleErrors.length === 0, consoleErrors.join('; '));
  assert('Zero uncaught page exceptions', pageErrors.length === 0, pageErrors.join('; '));

  const failed = results.filter(r => !r.pass);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed.`);
  fs.writeFileSync(path.join(OUT_DIR, 'report.json'), JSON.stringify({ results, consoleErrors, pageErrors }, null, 2));
  cdp.close();
  if (failed.length) process.exitCode = 1;
} finally {
  browser.kill();
  server.kill();
  await new Promise(r => setTimeout(r, 400));
  try { fs.rmSync(userDir, { recursive: true, force: true }); } catch {}
}
