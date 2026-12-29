/* ============================================================================
   PLAINFORM. — Zero-Dependency Local Server & Vector PDF Engine
   Serves Plainform statically AND provides POST /api/export-pdf powered by the
   locally installed Google Chrome or Microsoft Edge via CDP Page.printToPDF.
   Usage: node server.mjs
   ============================================================================ */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf'
};

const PAGE_MM = {
  A3: [297, 420],
  A4: [210, 297],
  A5: [148, 210],
  Letter: [215.9, 279.4],
  Legal: [215.9, 355.6]
};

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ].filter(Boolean);
  return candidates.find(p => fs.existsSync(p)) || null;
}

const BROWSER_PATH = findBrowser();
let activeBrowser = null;
let browserPort = 0;
let browserUserDir = null;

async function waitForEndpoint(url, timeoutMs = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  throw new Error('Timed out waiting for headless browser endpoint.');
}

async function ensureBrowser() {
  if (!BROWSER_PATH) throw new Error('Chrome or Edge executable not found.');
  if (activeBrowser && !activeBrowser.killed && activeBrowser.exitCode === null) {
    try {
      await waitForEndpoint(`http://127.0.0.1:${browserPort}/json/version`, 1500);
      return browserPort;
    } catch {}
  }

  browserUserDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plainform-pdf-'));
  browserPort = 9222 + Math.floor(Math.random() * 500);
  activeBrowser = spawn(BROWSER_PATH, [
    '--headless=new',
    `--remote-debugging-port=${browserPort}`,
    `--user-data-dir=${browserUserDir}`,
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--hide-scrollbars',
    'about:blank'
  ], { stdio: 'ignore' });

  activeBrowser.on('exit', () => {
    activeBrowser = null;
    if (browserUserDir) {
      try { fs.rmSync(browserUserDir, { recursive: true, force: true }); } catch {}
      browserUserDir = null;
    }
  });

  await waitForEndpoint(`http://127.0.0.1:${browserPort}/json/version`, 15000);
  return browserPort;
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.seq = 0;
    this.pending = new Map();
    this.listeners = new Map();
  }
  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener('open', resolve);
      ws.addEventListener('error', reject);
      ws.addEventListener('message', ev => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { res, rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
          else res(msg.result);
        } else if (msg.method && this.listeners.has(msg.method)) {
          for (const fn of this.listeners.get(msg.method)) fn(msg.params);
        }
      });
    });
  }
  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  once(method) {
    return new Promise(resolve => {
      const arr = this.listeners.get(method) || [];
      const wrap = p => {
        this.listeners.set(method, (this.listeners.get(method) || []).filter(f => f !== wrap));
        resolve(p);
      };
      arr.push(wrap);
      this.listeners.set(method, arr);
    });
  }
  close() {
    try { this.ws?.close(); } catch {}
  }
}

function readJsonBody(req, limitBytes = 25 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', c => {
      total += c.length;
      if (total > limitBytes) {
        req.destroy();
        return reject(new Error('Document payload exceeds 25 MB limit.'));
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (e) { reject(new Error('Invalid JSON payload.')); }
    });
    req.on('error', reject);
  });
}

async function renderVectorPdf({ html, pageSize = 'A4', landscape = false, bg = '#F8F4EA', ink = '#24211C', title = '' }) {
  const port = await ensureBrowser();
  const base = PAGE_MM[pageSize] || PAGE_MM.A4;
  const [wMm, hMm] = landscape ? [base[1], base[0]] : [base[0], base[1]];
  const paperWidth = wMm / 25.4;
  const paperHeight = hMm / 25.4;

  const targetRes = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
  const target = await targetRes.json();
  const cdp = new CDPClient(target.webSocketDebuggerUrl);

  try {
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    const tmpFile = path.join(os.tmpdir(), `plainform-render-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
    fs.writeFileSync(tmpFile, html, 'utf8');
    const fileUrl = 'file:///' + tmpFile.replace(/\\/g, '/');

    try {
      const loadDone = cdp.once('Page.loadEventFired');
      await cdp.send('Page.navigate', { url: fileUrl });
      await Promise.race([loadDone, new Promise(r => setTimeout(r, 8000))]);

      await cdp.send('Runtime.evaluate', {
        expression: `Promise.all([
          document.fonts ? document.fonts.ready : Promise.resolve(),
          ...Array.from(document.images).map(i => i.complete ? Promise.resolve() : new Promise(r => { i.onload = r; i.onerror = r; }))
        ]).then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))`,
        awaitPromise: true
      });

      const escapedTitle = String(title || '').replace(/[<>&]/g, '');
      const headerTemplate = `<div style="width:100%;font-size:1px;line-height:1;">&nbsp;</div>`;
      const footerTemplate = `
        <div style="width:100%;box-sizing:border-box;font-family:'JetBrains Mono',Consolas,monospace;font-size:8px;color:${ink};opacity:0.55;padding:0 12mm 3mm 12mm;display:flex;justify-content:space-between;align-items:center;">
          <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:75%;">${escapedTitle}</span>
          <span><span class="pageNumber"></span> / <span class="totalPages"></span></span>
        </div>`;

      const { data } = await cdp.send('Page.printToPDF', {
        landscape: Boolean(landscape),
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: true,
        headerTemplate,
        footerTemplate,
        paperWidth,
        paperHeight,
        marginTop: 0.52,
        marginBottom: 0.58,
        marginLeft: 0.48,
        marginRight: 0.48
      });

      const pdfBuf = Buffer.from(data, 'base64');
      if (pdfBuf.subarray(0, 5).toString('ascii') !== '%PDF-') {
        throw new Error('Browser did not return a valid PDF buffer.');
      }
      return pdfBuf;
    } finally {
      try { fs.rmSync(tmpFile, { force: true }); } catch {}
    }
  } finally {
    cdp.close();
    try { await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`); } catch {}
  }
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = decodeURIComponent(urlObj.pathname);

  if (pathname === '/api/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, vectorPdf: Boolean(BROWSER_PATH), browser: BROWSER_PATH ? path.basename(BROWSER_PATH) : null }));
    return;
  }

  if (pathname === '/api/export-pdf' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      if (!body || typeof body.html !== 'string' || body.html.length < 10) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Missing document HTML for PDF export.' }));
        return;
      }
      const pdfBuf = await renderVectorPdf(body);
      const safeName = String(body.filename || 'plainform-document.pdf').replace(/[^a-zA-Z0-9._-]/g, '-');
      res.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${safeName}"`,
        'Content-Length': pdfBuf.length,
        'Cache-Control': 'no-store'
      });
      res.end(pdfBuf);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message || 'Vector PDF generation failed.' }));
    }
    return;
  }

  // Static files (prevent path traversal)
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const abs = path.resolve(__dirname, rel);
  if (!abs.startsWith(__dirname) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(abs).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=86400'
  });
  fs.createReadStream(abs).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Plainform server running at http://127.0.0.1:${PORT}`);
  console.log(`Vector PDF engine: ${BROWSER_PATH ? 'ENABLED (' + path.basename(BROWSER_PATH) + ')' : 'UNAVAILABLE (client paginated fallback will be used)'}`);
  // Pre-warm headless browser so the very first PDF download is near-instant (~0.5–0.9s)
  if (BROWSER_PATH) {
    ensureBrowser().catch(err => console.warn('Browser pre-warm deferred:', err.message));
  }
});

const shutdown = () => {
  if (activeBrowser && !activeBrowser.killed) {
    try { activeBrowser.kill(); } catch {}
  }
  server.close(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
