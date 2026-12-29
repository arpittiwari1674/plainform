import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const OUT_DIR = path.join(import.meta.dirname, 'out');
const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-biz-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9491', `--user-data-dir=${udir}`,
  '--disable-gpu', '--window-size=1440,900', 'about:blank'
], { stdio: 'ignore' });

const wait = async u => {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(u); if (r.ok) return r.json(); } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error('timeout ' + u);
};

try {
  await wait('http://127.0.0.1:4173/api/health');
  await wait('http://127.0.0.1:9491/json/version');
  const t = await (await fetch('http://127.0.0.1:9491/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let seq = 0; const pending = new Map();
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  const send = (m, pa = {}) => new Promise(r => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method: m, params: pa })); });
  const ev = expr => send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }).then(r => {
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result?.result?.value;
  });

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 1800));
  await ev(`document.querySelector('[data-enter="sample"]').click(); true;`);
  await new Promise(r => setTimeout(r, 1000));

  const check = await ev(`(() => {
    const out = document.getElementById('out');
    const imgs = [...out.querySelectorAll('img')].map(i => ({ alt: i.alt, ok: i.complete && i.naturalWidth > 0, w: i.naturalWidth }));
    const tables = out.querySelectorAll('table').length;
    const boxes = out.querySelectorAll('.book-box').length;
    const mjxErrs = out.querySelectorAll('[data-mml-node="merror"], merror').length;
    const eqCount = out.querySelectorAll('mjx-container svg').length;
    const eqLabels = [...out.querySelectorAll('mjx-container svg')].map(s => s.getAttribute('aria-label'));
    const text = out.innerText;
    return {
      imgs, tables, boxes, mjxErrs, eqCount, eqLabels,
      has224M: text.includes('$2.24M'),
      has420k: text.includes('$420,000'),
      has2240k: text.includes('$2,240,000'),
      has150k: text.includes('$150K'),
      has90k: text.includes('$90,720')
    };
  })()`);
  console.log('BUSINESS SAMPLE CHECK:', JSON.stringify(check, null, 2));

  // Classic screenshot
  let shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT_DIR, 'biz-classic-1440.png'), Buffer.from(shot.result.data, 'base64'));

  // Export Classic vector PDF
  const exportPdf = async (theme, file) => {
    await ev(`document.getElementById('theme-select').value='${theme}'; document.getElementById('theme-select').dispatchEvent(new Event('change')); true;`);
    await new Promise(r => setTimeout(r, 400));
    const res = await ev(`(async () => {
      const palettes = { 'classic': { bg: '#F8F4EA', ink: '#24211C' }, 'dark-classic': { bg: '#000000', ink: '#F2F2F2' }, 'essential': { bg: '#FFFFFF', ink: '#111111' } };
      const pal = palettes['${theme}'];
      const clone = document.getElementById('out').cloneNode(true);
      clone.removeAttribute('id');
      clone.querySelectorAll('mjx-assistive-mml').forEach(e => e.remove());
      const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="http://127.0.0.1:4173/styles.css"><style>@page{size:210mm 297mm;margin:13.2mm 12.2mm 14.8mm 12.2mm;background:'+pal.bg+';}html,body{background:'+pal.bg+'!important;color:'+pal.ink+'!important;margin:0!important;padding:0!important;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;}.paper{max-width:none!important;width:100%!important;min-height:0!important;padding:0!important;margin:0!important;box-shadow:none!important;border-radius:0!important;font-size:14.5px!important;}</style></head><body>'+clone.outerHTML+'</body></html>';
      const resp = await fetch('/api/export-pdf', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html, bg: pal.bg, ink: pal.ink, title: document.getElementById('doc-name').value, pageSize: 'A4', landscape: false, filename: '${file}' })
      });
      const buf = new Uint8Array(await resp.arrayBuffer());
      let bin = ''; for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
      return { ok: resp.ok, size: buf.length, b64: btoa(bin) };
    })()`);
    fs.writeFileSync(path.join(OUT_DIR, file), Buffer.from(res.b64, 'base64'));
    console.log('PDF:', file, (res.size / 1024).toFixed(1), 'KB');
  };

  await exportPdf('classic', 'biz-classic.pdf');
  await exportPdf('dark-classic', 'biz-dark-classic.pdf');
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
