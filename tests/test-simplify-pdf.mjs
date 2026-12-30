import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { CHROME_PATH, SHOTS_DIR } from './_env.mjs';

const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-simplepdf-'));
const PORT = 9491;
const br = spawn(CHROME_PATH, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${udir}`,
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

function makeNote(sections, title) {
  const parts = [`# ${title}\n`];
  for (let i = 1; i <= sections; i++) {
    parts.push(
      `## Section ${i}: Quarterly Metrics\n\n` +
      `Performance summary for unit ${i} comparing baseline targets against realised outcomes. ` +
      `Revenue grew by $${(10 + i * 0.4).toFixed(1)}M with operating margin reaching ${(22 + (i % 7)).toFixed(1)}%.\n\n` +
      `| Quarter | Revenue | Cost | Margin |\n| --- | --- | --- | --- |\n` +
      `| Q1-${i} | ${(12 + i).toFixed(1)} | ${(8 + i * 0.6).toFixed(1)} | ${(21 + (i % 5))}% |\n` +
      `| Q2-${i} | ${(13 + i).toFixed(1)} | ${(8.4 + i * 0.6).toFixed(1)} | ${(22 + (i % 5))}% |\n` +
      `| Q3-${i} | ${(14 + i).toFixed(1)} | ${(8.9 + i * 0.6).toFixed(1)} | ${(23 + (i % 5))}% |\n` +
      `| Q4-${i} | ${(15 + i).toFixed(1)} | ${(9.2 + i * 0.6).toFixed(1)} | ${(24 + (i % 5))}% |\n\n` +
      `$$E_${i} = \\frac{\\text{Revenue}_${i} - \\text{Cost}_${i}}{\\text{Revenue}_${i}} \\times 100\\%$$\n`
    );
  }
  return parts.join('\n');
}

function countPdfPages(buf) {
  const raw = buf.toString('latin1');
  return (raw.match(/\/Type\s*\/Page\b(?!s)/g) || []).length;
}

try {
  await wait('http://127.0.0.1:4173/api/health');
  await wait(`http://127.0.0.1:${PORT}/json/version`);
  const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let seq = 0;
  const pending = new Map();
  const consoleErrors = [];
  const pageErrors = [];
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      consoleErrors.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' '));
    } else if (m.method === 'Runtime.exceptionThrown') {
      pageErrors.push(m.params.exceptionDetails?.text || 'exception');
    }
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  const send = (m, pa = {}) => new Promise(r => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method: m, params: pa })); });
  const ev = expr => send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }).then(r => {
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result?.result?.value;
  });

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 900));
  for (let i = 0; i < 40; i++) {
    if (await ev(`Boolean(document.getElementById('enter-top'))`)) break;
    await new Promise(r => setTimeout(r, 150));
  }
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  for (let i = 0; i < 40; i++) {
    if (await ev(`Boolean(window.MathJax && window.MathJax.tex2svgPromise && window.jspdf && window.html2canvas)`)) break;
    await new Promise(r => setTimeout(r, 200));
  }
  await ev(`document.getElementById('enter-top').click(); true;`);
  await new Promise(r => setTimeout(r, 400));

  // 1. Check simplified Export menu layout
  await ev(`(() => {
    const ta = document.getElementById('in');
    ta.value = '# Menu Check\\n\\nShort paragraph.';
    ta.dispatchEvent(new Event('input'));
    return true;
  })()`);
  await new Promise(r => setTimeout(r, 500));
  await ev(`document.getElementById('export-menu-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  const menuInfo = await ev(`(() => {
    const pop = document.getElementById('export-popover');
    const items = [...pop.querySelectorAll('.popover-item')].map(el => ({
      id: el.id,
      text: el.querySelector('span')?.textContent?.trim(),
      hint: el.querySelector('small')?.textContent?.trim() || '',
      isMain: el.classList.contains('is-main')
    }));
    const hasPopoverHint = Boolean(pop.querySelector('.popover-hint'));
    const hasImagePdfLabel = items.some(i => /Image PDF/i.test(i.text || ''));
    const hasPrintDialogCopy = /print dialog|Background graphics|selectable/i.test(pop.textContent || '');
    return { hidden: pop.hidden, items, hasPopoverHint, hasImagePdfLabel, hasPrintDialogCopy };
  })()`);
  const menuShot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOTS_DIR, 'simplified-export-menu.png'), Buffer.from(menuShot.result.data, 'base64'));
  check(
    'Export menu has single "Save as PDF" (Ctrl+E), PNG, JPEG, separate Print, Copy text, and no print-dialog hint',
    !menuInfo.hidden &&
      menuInfo.items.length === 5 &&
      menuInfo.items[0].id === 'pdf-btn' &&
      menuInfo.items[0].text === 'Save as PDF' &&
      menuInfo.items[0].hint === 'Ctrl+E' &&
      menuInfo.items[0].isMain === true &&
      menuInfo.items.some(i => i.id === 'export-png-btn') &&
      menuInfo.items.some(i => i.id === 'export-jpg-btn') &&
      menuInfo.items.some(i => i.id === 'print-btn' && i.text === 'Print') &&
      menuInfo.items.some(i => i.id === 'copy-btn' && i.text === 'Copy text') &&
      !menuInfo.hasPopoverHint &&
      !menuInfo.hasImagePdfLabel &&
      !menuInfo.hasPrintDialogCopy,
    JSON.stringify(menuInfo.items)
  );

  // Instrument download capture + print spy + MutationObserver for live progress labels & disabled state
  await ev(`(() => {
    window.__prints = 0;
    window.print = () => { window.__prints++; };
    window.__downloads = [];
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download && this.href?.startsWith('blob:')) {
        const dl = { name: this.download, href: this.href, size: 0, head: '', b64: '' };
        window.__downloads.push(dl);
        fetch(this.href).then(r => r.blob()).then(async b => {
          dl.size = b.size;
          dl.head = await b.slice(0, 5).text();
          const arr = new Uint8Array(await b.arrayBuffer());
          let bin = '';
          for (let i = 0; i < arr.length; i += 0x8000) {
            bin += String.fromCharCode(...arr.subarray(i, i + 0x8000));
          }
          dl.b64 = btoa(bin);
        });
        return;
      }
      return origClick.call(this);
    };
    window.__resetTelemetry = () => {
      window.__labels = [];
      window.__disabledDuringExport = [];
      window.__toasts = [];
      window.__downloads = [];
      window.__prints = 0;
    };
    window.__resetTelemetry();
    const emBtn = document.getElementById('export-menu-btn');
    const pdfBtn = document.getElementById('pdf-btn');
    const obs = new MutationObserver(() => {
      const txt = emBtn.querySelector('span')?.textContent?.trim();
      if (txt && window.__labels[window.__labels.length - 1] !== txt) window.__labels.push(txt);
      if (txt && /Page \\d+ of \\d+/.test(txt)) {
        window.__disabledDuringExport.push({ em: emBtn.disabled, pdf: pdfBtn.disabled });
      }
      for (const el of document.querySelectorAll('#toast-region .toast span')) {
        const t = el.textContent.trim();
        if (t && window.__toasts[window.__toasts.length - 1] !== t) window.__toasts.push(t);
      }
    });
    obs.observe(emBtn, { childList: true, subtree: true, characterData: true, attributes: true });
    obs.observe(document.getElementById('toast-region'), { childList: true, subtree: true, characterData: true });
    return true;
  })()`);

  async function runExportTest(label, { theme, source, expectMinPages, expectMaxPages, useShortcut = false, saveAs }) {
    await ev(`(() => {
      const sel = document.getElementById('theme-select');
      sel.value = ${JSON.stringify(theme)};
      sel.dispatchEvent(new Event('change'));
      const ta = document.getElementById('in');
      ta.value = ${JSON.stringify(source)};
      ta.dispatchEvent(new Event('input'));
      return true;
    })()`);
    await new Promise(r => setTimeout(r, 900));
    await ev(`window.__resetTelemetry(); true;`);

    const t0 = Date.now();
    if (useShortcut) {
      await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', ctrlKey: true, bubbles: true, cancelable: true })); true;`);
    } else {
      await ev(`document.getElementById('export-menu-btn').click(); document.getElementById('pdf-btn').click(); true;`);
    }
    // Also test double-trigger guard right away while exporting!
    await ev(`document.getElementById('pdf-btn').click(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', ctrlKey: true, bubbles: true, cancelable: true })); true;`);

    // Wait until download completes & button returns to Export
    let done = false;
    for (let i = 0; i < 240; i++) {
      await new Promise(r => setTimeout(r, 100));
      const state = await ev(`({
        dlCount: window.__downloads.length,
        hasB64: Boolean(window.__downloads[0]?.b64),
        btnText: document.getElementById('export-menu-btn').querySelector('span')?.textContent?.trim(),
        btnDisabled: document.getElementById('export-menu-btn').disabled
      })`);
      if (state.dlCount >= 1 && state.hasB64 && state.btnText === 'Export' && !state.btnDisabled) {
        done = true;
        break;
      }
    }
    const elapsedMs = Date.now() - t0;
    const res = await ev(`({
      prints: window.__prints,
      dlCount: window.__downloads.length,
      name: window.__downloads[0]?.name || '',
      head: window.__downloads[0]?.head || '',
      size: window.__downloads[0]?.size || 0,
      b64: window.__downloads[0]?.b64 || '',
      labels: window.__labels,
      disabledDuring: window.__disabledDuringExport,
      toasts: window.__toasts,
      btnAfter: document.getElementById('export-menu-btn').querySelector('span')?.textContent?.trim(),
      pdfBtnAfter: document.getElementById('pdf-btn').querySelector('span')?.textContent?.trim(),
      emDisabledAfter: document.getElementById('export-menu-btn').disabled
    })`);
    const buf = res.b64 ? Buffer.from(res.b64, 'base64') : Buffer.alloc(0);
    const pages = buf.length ? countPdfPages(buf) : 0;
    if (saveAs && buf.length) fs.writeFileSync(path.join(SHOTS_DIR, saveAs), buf);

    const progressLabels = res.labels.filter(l => /^Page \d+ of \d+$/.test(l));
    const expectedLabels = Array.from({ length: pages }, (_, i) => `Page ${i + 1} of ${pages}`);
    const sawAllPages = expectedLabels.every(e => progressLabels.includes(e));
    const allDisabled = res.disabledDuring.length > 0 && res.disabledDuring.every(d => d.em && d.pdf);
    const sawSavedToast = res.toasts.some(t => /PDF saved/i.test(t));

    check(
      label,
      done &&
        res.prints === 0 &&
        res.dlCount === 1 &&
        res.head === '%PDF-' &&
        pages >= expectMinPages &&
        pages <= expectMaxPages &&
        sawAllPages &&
        allDisabled &&
        sawSavedToast &&
        res.btnAfter === 'Export' &&
        res.pdfBtnAfter === 'Save as PDF' &&
        !res.emDisabledAfter,
      JSON.stringify({
        elapsedMs,
        pages,
        size: res.size,
        prints: res.prints,
        dlCount: res.dlCount,
        progress: progressLabels,
        allDisabled,
        sawSavedToast,
        lastToast: res.toasts[res.toasts.length - 1]
      })
    );
  }

  const onePageSrc = makeNote(1, 'One Page Report');
  const tenPageSrc = makeNote(25, 'Ten Page Report');

  await runExportTest('1-page Classic direct PDF download (no print dialog, live progress, PDF saved)', {
    theme: 'classic', source: onePageSrc, expectMinPages: 1, expectMaxPages: 1, saveAs: 'simple-classic-1p.pdf'
  });
  await runExportTest('1-page Dark Classic via Ctrl+E direct PDF download', {
    theme: 'dark-classic', source: onePageSrc, expectMinPages: 1, expectMaxPages: 1, useShortcut: true, saveAs: 'simple-dark-1p.pdf'
  });
  await runExportTest('10-page Classic direct PDF with real "Page k of 10" progress & double-click guard', {
    theme: 'classic', source: tenPageSrc, expectMinPages: 10, expectMaxPages: 10, saveAs: 'simple-classic-10p.pdf'
  });
  await runExportTest('10-page Dark Classic direct PDF with real "Page k of 10" progress', {
    theme: 'dark-classic', source: tenPageSrc, expectMinPages: 10, expectMaxPages: 10, saveAs: 'simple-dark-10p.pdf'
  });

  // Error path check: temporarily hide jsPDF and confirm clear error toast + button re-enabled
  await ev(`window.__resetTelemetry(); window.__origJsPdf = window.jspdf; window.jspdf = null; document.getElementById('export-menu-btn').click(); document.getElementById('pdf-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 300));
  const errCheck = await ev(`({
    toasts: window.__toasts,
    btnDisabled: document.getElementById('export-menu-btn').disabled,
    btnText: document.getElementById('export-menu-btn').querySelector('span')?.textContent?.trim(),
    pdfBtnText: document.getElementById('pdf-btn').querySelector('span')?.textContent?.trim()
  })`);
  await ev(`window.jspdf = window.__origJsPdf; true;`);
  check(
    'Failed PDF export shows clear error toast and re-enables button',
    errCheck.toasts.some(t => /Could not save PDF/i.test(t)) &&
      !errCheck.btnDisabled &&
      errCheck.btnText === 'Export' &&
      errCheck.pdfBtnText === 'Save as PDF',
    JSON.stringify(errCheck)
  );

  // Separate Print button still calls window.print() (without "Save as PDF" dialog hint toast)
  await ev(`window.__resetTelemetry(); document.getElementById('theme-select').value = 'classic'; document.getElementById('theme-select').dispatchEvent(new Event('change')); document.getElementById('export-menu-btn').click(); document.getElementById('print-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  const printCheck = await ev(`({ prints: window.__prints, toasts: window.__toasts })`);
  check(
    'Separate Print button still opens browser print dialog without Save-as-PDF instruction toast',
    printCheck.prints === 1 && !printCheck.toasts.some(t => /Choose “Save as PDF”/i.test(t)),
    JSON.stringify(printCheck)
  );

  // Mobile 390px: Export menu still unclipped
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await new Promise(r => setTimeout(r, 200));
  await ev(`document.querySelector('[data-mobile-tab="preview"]')?.click(); document.getElementById('export-menu-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  const mobPop = await ev(`(() => {
    const pop = document.getElementById('export-popover');
    const r = pop.getBoundingClientRect();
    return { hidden: pop.hidden, left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom) };
  })()`);
  check('Mobile 390px: simplified Export menu is unclipped', !mobPop.hidden && mobPop.left >= 0 && mobPop.right <= 390 && mobPop.bottom <= 844, JSON.stringify(mobPop));

  // Wait: note that the intentional missing-jsPDF error test calls console.error once
  const unexpectedConsoleErrors = consoleErrors.filter(e => !/Plainform PDF Export Error|PDF export libraries/i.test(e));
  check('No unexpected console errors or uncaught exceptions', unexpectedConsoleErrors.length === 0 && pageErrors.length === 0,
    JSON.stringify({ unexpectedConsoleErrors, pageErrors }));

  console.log(`\nSIMPLIFY PDF TEST RESULT: ${passed}/${passed + failed} passed, ${failed} failed.`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  setTimeout(() => { try { fs.rmSync(udir, { recursive: true, force: true }); } catch {} }, 400);
}
