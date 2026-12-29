import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const OUT_DIR = path.join(import.meta.dirname, 'out');
fs.mkdirSync(OUT_DIR, { recursive: true });
const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-tinv-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9485', `--user-data-dir=${udir}`,
  '--disable-gpu', '--window-size=1440,900', 'about:blank'
], { stdio: 'ignore' });

const wait = async u => {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(u); if (r.ok) return r.json(); } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  throw new Error('timeout ' + u);
};

let passed = 0, failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log('PASS:', name, detail); }
  else { failed++; console.log('FAIL:', name, detail); }
}

try {
  await wait('http://127.0.0.1:4173/api/health');
  await wait('http://127.0.0.1:9485/json/version');
  const t = await (await fetch('http://127.0.0.1:9485/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let seq = 0; const p = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } });
  const send = (m, pa = {}) => new Promise(r => { const id = ++seq; p.set(id, r); ws.send(JSON.stringify({ id, method: m, params: pa })); });
  const ev = expr => send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }).then(r => {
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result?.result?.value;
  });

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 900));
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  for (let i = 0; i < 40; i++) {
    if (await ev(`Boolean(window.MathJax && window.MathJax.tex2svgPromise)`)) break;
    await new Promise(r => setTimeout(r, 200));
  }
  await ev(`document.getElementById('enter-top').click(); true;`);
  await new Promise(r => setTimeout(r, 350));
  await ev(`document.getElementById('launch-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));

  const src = 'Broken: $\\frac{1}{$ here.\n\nDisplay broken:\n\\[\n\\sqrt{1 +\n\\]\n\nAfter: $x^2 + 1$.';
  await ev(`(() => {
    const ta = document.getElementById('in');
    ta.value = ${JSON.stringify(src)};
    ta.dispatchEvent(new Event('input'));
  })()`);
  await new Promise(r => setTimeout(r, 700));

  const preview = await ev(`(() => {
    const out = document.getElementById('out');
    return {
      text: out.innerText,
      merrorNodes: out.querySelectorAll('[data-mml-node="merror"]').length,
      errBadges: out.querySelectorAll('.math-error').length,
      hasInlineRaw: out.innerText.includes('\\\\frac{1}{'),
      hasDisplayRaw: out.innerText.includes('\\\\sqrt{1 +'),
      validEqCount: out.querySelectorAll('mjx-container svg').length
    };
  })()`);

  check('Preview has zero MathJax merror/black-box SVG nodes', preview.merrorNodes === 0, JSON.stringify(preview));
  check('Preview shows raw source for inline invalid LaTeX', preview.hasInlineRaw && preview.errBadges >= 1, JSON.stringify(preview));
  check('Preview shows raw source for display invalid LaTeX', preview.hasDisplayRaw && preview.errBadges >= 2, JSON.stringify(preview));
  check('Rest of document renders normally (x^2 + 1)', preview.validEqCount === 1, JSON.stringify(preview));

  // Verify Client PDF capture (html2canvas) produces NO black box SVG and retains visible error text
  const sScreen = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT_DIR, 'invalid-latex-preview.png'), Buffer.from(sScreen.result.data, 'base64'));

  // Emulate print media and verify .math-error stays clearly visible with border & raw source
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  await new Promise(r => setTimeout(r, 200));
  const printInfo = await ev(`(() => {
    const err = document.querySelector('.math-error');
    if (!err) return { found: false };
    const cs = getComputedStyle(err);
    return {
      found: true,
      text: err.textContent,
      borderWidth: cs.borderTopWidth,
      color: cs.color,
      bg: cs.backgroundColor
    };
  })()`);
  check('Print view displays .math-error with border and raw source', printInfo.found && printInfo.text.includes('\\frac{1}{') && parseFloat(printInfo.borderWidth) >= 1, JSON.stringify(printInfo));
  await send('Emulation.setEmulatedMedia', { media: 'screen' });

  // Verify Client PDF capture (html2canvas) produces crisp light-red error box (NOT a black box!)
  const pdfCanvasCheck = await ev(`(async () => {
    const out = document.getElementById('out');
    const c = await window.html2canvas(out, { scale: 1, backgroundColor: '#F8F4EA', logging: false });
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let redBgPixels = 0, solidBlackBoxRow = 0;
    for (let y = 0; y < c.height; y++) {
      let darkRun = 0, maxDarkRun = 0;
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (r > 235 && g > 215 && g < 240 && b > 215 && b < 238) redBgPixels++;
        if (r < 40 && g < 40 && b < 40) { darkRun++; if (darkRun > maxDarkRun) maxDarkRun = darkRun; }
        else darkRun = 0;
      }
      if (maxDarkRun > 60) solidBlackBoxRow++;
    }
    return { redBgPixels, solidBlackBoxRow, dataUrl: c.toDataURL('image/png') };
  })()`);
  fs.writeFileSync(path.join(OUT_DIR, 'invalid-latex-client-pdf.png'), Buffer.from(pdfCanvasCheck.dataUrl.split(',')[1], 'base64'));
  check(
    'Client PDF canvas shows tinted error box with no solid black box',
    pdfCanvasCheck.redBgPixels > 200 && pdfCanvasCheck.solidBlackBoxRow === 0,
    JSON.stringify({ redBgPixels: pdfCanvasCheck.redBgPixels, solidBlackBoxRow: pdfCanvasCheck.solidBlackBoxRow })
  );

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
