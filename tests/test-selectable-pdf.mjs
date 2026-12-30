import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { CHROME_PATH, SHOTS_DIR } from './_env.mjs';

const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-selpdf-'));
const PORT = 9489;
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

/**
 * Pure-Node PDF text extractor (zero external dependencies).
 * Inflates FlateDecode streams, builds Unicode maps from /ToUnicode CMaps,
 * and decodes literal (...) and hex <...> strings inside BT...ET text blocks.
 */
function extractPdfInfo(buf) {
  const raw = buf.toString('latin1');
  const pageMatches = raw.match(/\/Type\s*\/Page\b(?!s)/g) || [];
  const hasFont = /\/Type\s*\/Font\b/.test(raw);
  const streams = [];
  let pos = 0;
  while (true) {
    const sIdx = raw.indexOf('stream', pos);
    if (sIdx === -1) break;
    let dataStart = sIdx + 6;
    if (raw[dataStart] === '\r' && raw[dataStart + 1] === '\n') dataStart += 2;
    else if (raw[dataStart] === '\n') dataStart += 1;
    else { pos = sIdx + 6; continue; }
    const eIdx = raw.indexOf('endstream', dataStart);
    if (eIdx === -1) break;
    const rawSlice = buf.subarray(dataStart, eIdx);
    pos = eIdx + 9;
    let decoded = null;
    try {
      decoded = zlib.inflateSync(rawSlice);
    } catch {
      try {
        decoded = zlib.inflateSync(rawSlice.subarray(0, rawSlice.length - 1));
      } catch {
        try {
          decoded = zlib.inflateSync(rawSlice.subarray(0, rawSlice.length - 2));
        } catch {
          decoded = rawSlice;
        }
      }
    }
    streams.push(decoded.toString('latin1'));
  }

  function hexToUtf16(hex) {
    let out = '';
    for (let i = 0; i + 3 < hex.length; i += 4) {
      out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
    }
    return out;
  }

  function decodeHexString(hex, map) {
    const clean = hex.toUpperCase().replace(/\s+/g, '');
    if (map && clean.length > 0) {
      // Support both 1-byte (<00>..<FF>) and 2-byte (<0000>..<FFFF>) ToUnicode CMaps
      if (clean.length % 2 === 0) {
        let out = '', matched = 0;
        for (let i = 0; i + 1 < clean.length; i += 2) {
          const k = clean.slice(i, i + 2);
          if (map.has(k)) { out += map.get(k); matched++; }
        }
        if (matched > 0) return out;
      }
      if (clean.length % 4 === 0) {
        let out = '', matched = 0;
        for (let i = 0; i + 3 < clean.length; i += 4) {
          const k = clean.slice(i, i + 4);
          if (map.has(k)) { out += map.get(k); matched++; }
        }
        if (matched > 0) return out;
      }
    }
    let asc = '';
    for (let i = 0; i + 1 < clean.length; i += 2) {
      const b = parseInt(clean.slice(i, i + 2), 16);
      if (b >= 32 && b <= 126) asc += String.fromCharCode(b);
    }
    return asc;
  }

  // Build exact byte-offset object map so "4 0 obj" never collides with "14 0 obj"
  const objMap = new Map();
  const objOffsetMap = new Map();
  const objRe = /(?:^|[\r\n])(\d+)\s+0\s+obj\b/g;
  let om;
  while ((om = objRe.exec(raw))) {
    const num = Number(om[1]);
    const bodyStart = om.index + om[0].length;
    const endIdx = raw.indexOf('endobj', bodyStart);
    if (endIdx === -1) continue;
    objMap.set(num, raw.slice(bodyStart, endIdx));
    objOffsetMap.set(num, { start: bodyStart, end: endIdx });
  }

  function inflateObjStream(num) {
    const off = objOffsetMap.get(num);
    if (!off) return null;
    const sIdx = raw.indexOf('stream', off.start);
    if (sIdx === -1 || sIdx >= off.end) return null;
    let bStart = sIdx + 6;
    if (raw[bStart] === '\r' && raw[bStart + 1] === '\n') bStart += 2;
    else if (raw[bStart] === '\n') bStart += 1;
    const bEnd = raw.indexOf('endstream', bStart);
    if (bEnd === -1 || bEnd > off.end) return null;
    const slice = buf.subarray(bStart, bEnd);
    for (const trim of [0, 1, 2]) {
      try { return zlib.inflateSync(trim ? slice.subarray(0, slice.length - trim) : slice).toString('latin1'); } catch {}
    }
    return slice.toString('latin1');
  }

  function parseCmapText(dec) {
    const m = new Map();
    for (const blk of dec.match(/beginbfchar([\s\S]*?)endbfchar/g) || []) {
      const r2 = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
      let mm;
      while ((mm = r2.exec(blk))) m.set(mm[1].toUpperCase(), hexToUtf16(mm[2]));
    }
    for (const blk of dec.match(/beginbfrange([\s\S]*?)endbfrange/g) || []) {
      const r2 = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([^\]]+)\])/g;
      let mm;
      while ((mm = r2.exec(blk))) {
        const st = parseInt(mm[1], 16), en = parseInt(mm[2], 16), w = mm[1].length;
        if (mm[3]) {
          let code = parseInt(mm[3], 16);
          for (let g = st; g <= en; g++, code++) {
            m.set(g.toString(16).toUpperCase().padStart(w, '0'), String.fromCodePoint(code));
          }
        } else if (mm[4]) {
          (mm[4].match(/<([0-9A-Fa-f]+)>/g) || []).forEach((v, i) => {
            m.set((st + i).toString(16).toUpperCase().padStart(w, '0'), hexToUtf16(v.slice(1, -1)));
          });
        }
      }
    }
    return m;
  }

  const fontToCmap = new Map();
  for (const [objNum, body] of objMap) {
    const tu = body.match(/\/ToUnicode\s+(\d+)\s+0\s+R/);
    if (!tu) continue;
    const dec = inflateObjStream(Number(tu[1]));
    if (!dec) continue;
    const cm = parseCmapText(dec);
    if (cm.size > 0) fontToCmap.set(objNum, cm);
  }

  // Decode each /Page's own /Contents stream with that page's own /Resources /Font map
  let hasTextOperator = false;
  const exactParts = [];
  for (const [, body] of objMap) {
    if (!/\/Type\s*\/Page\b(?!s)/.test(body)) continue;
    const cRef = body.match(/\/Contents\s+(\d+)\s+0\s+R/);
    if (!cRef) continue;
    const pageStream = inflateObjStream(Number(cRef[1]));
    if (!pageStream) continue;
    const pageFonts = new Map();
    const fBlock = body.match(/\/Font\s*<<([\s\S]*?)>>/);
    if (fBlock) {
      const fRe = /\/(F\d+)\s+(\d+)\s+0\s+R/g;
      let fm;
      while ((fm = fRe.exec(fBlock[1]))) {
        const cm = fontToCmap.get(Number(fm[2]));
        if (cm) pageFonts.set(fm[1], cm);
      }
    }
    let curFont = null;
    for (const b of pageStream.match(/BT[\s\S]*?ET/g) || []) {
      if (/\b(Tj|TJ)\b/.test(b)) hasTextOperator = true;
      const opRe = /\/(F\d+)\s+[\d.]+\s+Tf|\[([\s\S]*?)\]\s*TJ|<([0-9A-Fa-f]+)>\s*Tj|\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
      let m;
      while ((m = opRe.exec(b))) {
        if (m[1]) curFont = pageFonts.get(m[1]) || null;
        else if (m[2]) {
          for (const hx of m[2].match(/<([0-9A-Fa-f]+)>/g) || []) {
            exactParts.push(decodeHexString(hx.slice(1, -1), curFont));
          }
          for (const lt of m[2].match(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g) || []) {
            exactParts.push(lt.slice(1, -1));
          }
        } else if (m[3]) exactParts.push(decodeHexString(m[3], curFont));
        else if (m[4]) exactParts.push(m[4]);
      }
      exactParts.push(' ');
    }
  }
  const unifiedText = exactParts.join('');

  return {
    bytes: buf.length,
    pageCount: pageMatches.length,
    hasFont,
    hasTextOperator,
    cmapCount: fontToCmap.size,
    mappedFonts: fontToCmap.size,
    textJoined: unifiedText,
    allFontTexts: [unifiedText],
    unifiedText,
    sample: unifiedText.replace(/\s+/g, ' ').trim().slice(0, 180)
  };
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
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  for (let i = 0; i < 40; i++) {
    if (await ev(`Boolean(window.MathJax && window.MathJax.tex2svgPromise)`)) break;
    await new Promise(r => setTimeout(r, 200));
  }
  await ev(`document.getElementById('enter-top').click(); true;`);
  await new Promise(r => setTimeout(r, 400));

  // Build rich test document: unique token, matrix, wide equation, long 45-row table, embedded image
  const longTableRows = Array.from({ length: 45 }, (_, i) => `| Row ${i + 1} | Metric_${i + 1} | ${(i * 1.5 + 10).toFixed(1)}% |`).join('\n');
  const richDoc = `# Quarterly Review 2026

Executive Summary containing UNIQUE_SEARCHABLE_TOKEN_2026 for text extraction verification.

Inline matrix check: $A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}$ right inside prose.

Wide equation check:

$$f(x) = \\int_0^\\infty e^{-x^2}\\,dx + \\sum_{k=1}^{12} \\frac{\\alpha_k + \\beta_k + \\gamma_k + \\delta_k}{k^2 + 1} + \\sqrt{\\frac{a^2 + b^2 + c^2 + d^2}{e^2 + f^2}}$$

## Multi-Page Financial Table

| ID | Indicator | Value |
| --- | --- | --- |
${longTableRows}
`;

  // Inject text + attach a real PNG image via paste event onto #in
  await ev(`(async () => {
    const ta = document.getElementById('in');
    ta.value = ${JSON.stringify(richDoc)};
    ta.dispatchEvent(new Event('input'));
    const c = document.createElement('canvas');
    c.width = 160; c.height = 60;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2D5F8A'; ctx.fillRect(0, 0, 160, 60);
    ctx.fillStyle = '#FFFFFF'; ctx.font = 'bold 16px sans-serif'; ctx.fillText('TEST IMG', 42, 36);
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const file = new File([blob], 'chart.png', { type: 'image/png' });
    const dt = new DataTransfer();
    dt.items.add(file);
    ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    return true;
  })()`);
  await new Promise(r => setTimeout(r, 900));

  // Verify title auto-derived & content rendered (with image)
  const docState = await ev(`({
    title: document.getElementById('doc-name').value,
    hasImg: document.querySelectorAll('#out img').length,
    mathCount: document.querySelectorAll('#out mjx-container').length,
    tableRows: document.querySelectorAll('#out tbody tr').length
  })`);
  check('Rich document rendered with matrix, equation, 45-row table, and image',
    docState.hasImg >= 1 && docState.mathCount >= 2 && docState.tableRows === 45,
    JSON.stringify(docState));

  // 1. Verify Export popover layout: Save as PDF (selectable text) first/main + hint + Image PDF
  await ev(`document.getElementById('export-menu-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  const popoverInfo = await ev(`(() => {
    const pop = document.getElementById('export-popover');
    const items = [...pop.querySelectorAll('.popover-item')].map(el => ({
      id: el.id,
      text: el.querySelector('span')?.textContent?.trim(),
      isMain: el.classList.contains('is-main')
    }));
    const hint = pop.querySelector('.popover-hint')?.textContent?.trim() || '';
    const r = pop.getBoundingClientRect();
    return { hidden: pop.hidden, items, hint, rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom } };
  })()`);
  check(
    'Export menu puts "Save as PDF (selectable text)" first with main highlight & hint, and "Image PDF" second',
    !popoverInfo.hidden &&
      popoverInfo.items[0]?.id === 'print-btn' &&
      /Save as PDF.*selectable text/i.test(popoverInfo.items[0]?.text || '') &&
      popoverInfo.items[0]?.isMain === true &&
      /Save as PDF/i.test(popoverInfo.hint) &&
      popoverInfo.items[1]?.id === 'pdf-btn' &&
      popoverInfo.items[1]?.text === 'Image PDF',
    JSON.stringify(popoverInfo.items.slice(0, 2))
  );
  const deskShot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOTS_DIR, 'export-popover-desktop.png'), Buffer.from(deskShot.result.data, 'base64'));

  // 2. Verify saveSelectablePDF() sets suggested filename (document.title), @page size, toast, calls window.print(), restores title
  await ev(`(() => {
    window.__printCalls = [];
    window.__origPrint = window.print;
    window.print = () => {
      const styleEl = document.getElementById('dynamic-print-page');
      window.__printCalls.push({
        titleDuringPrint: document.title,
        pageRule: styleEl ? styleEl.textContent.match(/@page\\s*\\{[^}]+\\}/)?.[0] || '' : '',
        toasts: [...document.querySelectorAll('#toast-region .toast')].map(t => t.textContent.trim()).join(' | ')
      });
      window.dispatchEvent(new Event('afterprint'));
    };
    return true;
  })()`);
  await ev(`document.getElementById('print-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 300));
  const printCheck = await ev(`({
    calls: window.__printCalls,
    titleAfter: document.title
  })`);
  check(
    'saveSelectablePDF sets sanitized note name as document.title, sets A4 @page, shows Save as PDF toast, restores title',
    printCheck.calls.length === 1 &&
      printCheck.calls[0].titleDuringPrint === 'Quarterly-Review-2026' &&
      printCheck.calls[0].pageRule.includes('210mm 297mm') &&
      /Save as PDF/i.test(printCheck.calls[0].toasts) &&
      printCheck.titleAfter.startsWith('Plainform.'),
    JSON.stringify(printCheck)
  );

  // 3. Test paper size & orientation (A5 Landscape -> 210mm 148mm)
  await ev(`(() => {
    window.__printCalls = [];
    const ps = document.getElementById('page-size');
    ps.value = 'A5';
    ps.dispatchEvent(new Event('change'));
    document.querySelector('[data-orient="landscape"]').click();
    return true;
  })()`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`document.getElementById('export-menu-btn').click(); document.getElementById('print-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  const a5Check = await ev(`window.__printCalls[0]?.pageRule || ''`);
  check('A5 Landscape updates @page size to 210mm 148mm', a5Check.includes('210mm 148mm'), a5Check);

  // Switch back to A4 Portrait & test font size stepper (+2 clicks)
  const expectedFs = await ev(`(() => {
    const ps = document.getElementById('page-size');
    ps.value = 'A4';
    ps.dispatchEvent(new Event('change'));
    document.querySelector('[data-orient="portrait"]').click();
    document.getElementById('fs-inc').click();
    document.getElementById('fs-inc').click();
    return Number(document.getElementById('fs-menu-btn').textContent.trim()) + 'px';
  })()`);
  await new Promise(r => setTimeout(r, 200));

  // 4. Test real PDF generation & text extraction via CDP Page.printToPDF (Classic)
  const classicPdfRes = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true });
  const classicPdfBuf = Buffer.from(classicPdfRes.result.data, 'base64');
  fs.writeFileSync(path.join(SHOTS_DIR, 'selectable-classic.pdf'), classicPdfBuf);
  const classicInfo = extractPdfInfo(classicPdfBuf);
  const norm = s => s.replace(/\s+/g, '');
  const searchableOk =
    classicInfo.hasFont &&
    classicInfo.hasTextOperator &&
    classicInfo.pageCount >= 2 &&
    (norm(classicInfo.unifiedText).includes('UNIQUE_SEARCHABLE_TOKEN_2026') ||
      classicInfo.allFontTexts.some(t => norm(t).includes('UNIQUE_SEARCHABLE_TOKEN_2026')));
  const hasRow45 =
    norm(classicInfo.unifiedText).includes('Metric_45') ||
    classicInfo.allFontTexts.some(t => norm(t).includes('Metric_45'));
  const hasExec =
    norm(classicInfo.unifiedText).includes('ExecutiveSummary') ||
    classicInfo.allFontTexts.some(t => norm(t).includes('ExecutiveSummary'));
  check(
    'Real Page.printToPDF output has searchable, extractable text across multiple pages',
    searchableOk && hasExec && hasRow45,
    JSON.stringify({
      bytes: classicInfo.bytes,
      pages: classicInfo.pageCount,
      hasFont: classicInfo.hasFont,
      hasTextOp: classicInfo.hasTextOperator,
      cmaps: classicInfo.cmapCount,
      mappedFonts: classicInfo.mappedFonts,
      hasToken: searchableOk,
      hasExec,
      hasRow45,
      sample: classicInfo.sample
    })
  );

  // 5. Verify ALL 6 themes in print media + print rules (bg, text, font-size, Graph grid, breakInside, thead repeat)
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  const expectedThemes = {
    classic: { bg: 'rgb(248, 244, 234)', graph: false },
    'dark-classic': { bg: 'rgb(0, 0, 0)', graph: false },
    essential: { bg: 'rgb(255, 255, 255)', graph: false },
    sepia: { bg: 'rgb(243, 231, 206)', graph: false },
    graph: { bg: 'rgb(249, 251, 252)', graph: true },
    sage: { bg: 'rgb(237, 243, 236)', graph: false }
  };
  for (const [theme, exp] of Object.entries(expectedThemes)) {
    await ev(`(() => {
      const sel = document.getElementById('theme-select');
      sel.value = ${JSON.stringify(theme)};
      sel.dispatchEvent(new Event('change'));
      return true;
    })()`);
    await new Promise(r => setTimeout(r, 150));
    const st = await ev(`(() => {
      const paper = document.getElementById('out');
      const cs = getComputedStyle(paper);
      const mathBlock = paper.querySelector('.math-block');
      const img = paper.querySelector('img');
      const thead = paper.querySelector('thead');
      const tr = paper.querySelector('tbody tr');
      return {
        bg: cs.backgroundColor,
        hasGrid: cs.backgroundImage.includes('linear-gradient'),
        fontSize: cs.fontSize,
        color: cs.color,
        mathBreak: mathBlock ? getComputedStyle(mathBlock).breakInside : 'none',
        imgBreak: img ? getComputedStyle(img).breakInside : 'none',
        trBreak: tr ? getComputedStyle(tr).breakInside : 'none',
        theadDisplay: thead ? getComputedStyle(thead).display : 'none',
        toolbarHidden: getComputedStyle(document.querySelector('.doc-toolbar')).display === 'none'
      };
    })()`);
    const ok = st.bg === exp.bg &&
      st.hasGrid === exp.graph &&
      st.fontSize === expectedFs &&
      st.mathBreak === 'avoid' &&
      st.imgBreak === 'avoid' &&
      st.trBreak === 'avoid' &&
      st.theadDisplay === 'table-header-group' &&
      st.toolbarHidden;
    check(`Theme "${theme}" in print media preserves bg/grid/fontSize/breaks/thead`, ok, JSON.stringify(st));
  }

  // Export Dark Classic PDF (reset media emulation so Page.printToPDF uses print media!)
  await send('Emulation.setEmulatedMedia', { media: '' });
  await ev(`(() => {
    const sel = document.getElementById('theme-select');
    sel.value = 'dark-classic';
    sel.dispatchEvent(new Event('change'));
    window.__printCalls = [];
    window.print = () => {
      window.__printCalls.push({
        paperClass: document.getElementById('out').className,
        printBg: getComputedStyle(document.documentElement).getPropertyValue('--print-page-bg').trim()
      });
    };
    return true;
  })()`);
  await new Promise(r => setTimeout(r, 150));

  // Click Keep Dark Classic
  await ev(`document.getElementById('export-menu-btn').click(); document.getElementById('print-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  const dcChoiceKeep = await ev(`(() => {
    const btns = [...document.querySelectorAll('#confirm-dialog button')];
    const keep = btns.find(b => b.textContent.includes('Keep Dark Classic'));
    if (!keep) return false;
    keep.click();
    return true;
  })()`);
  await new Promise(r => setTimeout(r, 250));
  const dcKeepState = await ev(`window.__printCalls[0]`);
  const dcPdfRes = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true });
  fs.writeFileSync(path.join(SHOTS_DIR, 'selectable-dark-classic.pdf'), Buffer.from(dcPdfRes.result.data, 'base64'));
  await ev(`window.dispatchEvent(new Event('afterprint')); true;`);
  await new Promise(r => setTimeout(r, 150));
  check('Dark Classic "Keep Dark Classic" preserves pure black #000000 PDF bg',
    dcChoiceKeep && dcKeepState?.paperClass?.includes('dark-classic') && dcKeepState?.printBg === '#000000',
    JSON.stringify(dcKeepState));

  // Click Save light & verify temporary white + restore back to Dark Classic
  await ev(`window.__printCalls = []; document.getElementById('export-menu-btn').click(); document.getElementById('print-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  await ev(`(() => {
    const btns = [...document.querySelectorAll('#confirm-dialog button')];
    btns.find(b => b.textContent.includes('Save light'))?.click();
    return true;
  })()`);
  await new Promise(r => setTimeout(r, 250));
  const dcLightState = await ev(`window.__printCalls[0]`);
  await ev(`window.dispatchEvent(new Event('afterprint')); true;`);
  await new Promise(r => setTimeout(r, 150));
  const dcAfterLight = await ev(`({
    paperClass: document.getElementById('out').className,
    printBg: getComputedStyle(document.documentElement).getPropertyValue('--print-page-bg').trim()
  })`);
  check('Dark Classic "Save light" switches temporarily to white and restores afterwards',
    dcLightState?.paperClass === 'paper essential' &&
      dcLightState?.printBg === '#FFFFFF' &&
      dcAfterLight.paperClass.includes('dark-classic') &&
      dcAfterLight.printBg === '#000000',
    JSON.stringify({ during: dcLightState, after: dcAfterLight }));

  // Capture Graph PDF too
  await ev(`(() => {
    const sel = document.getElementById('theme-select');
    sel.value = 'graph';
    sel.dispatchEvent(new Event('change'));
    return true;
  })()`);
  await new Promise(r => setTimeout(r, 150));
  const graphPdfRes = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true });
  fs.writeFileSync(path.join(SHOTS_DIR, 'selectable-graph.pdf'), Buffer.from(graphPdfRes.result.data, 'base64'));
  const graphInfo = extractPdfInfo(Buffer.from(graphPdfRes.result.data, 'base64'));
  check('Graph theme selectable PDF builds multi-page PDF with font & text operators',
    graphInfo.hasFont && graphInfo.hasTextOperator && graphInfo.pageCount >= 2,
    JSON.stringify({ bytes: graphInfo.bytes, pages: graphInfo.pageCount }));

  // 6. Test mobile width (390x844): Export popover unclipped & print view shows paper even from Edit tab
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await new Promise(r => setTimeout(r, 250));
  await ev(`document.querySelector('[data-mobile-tab="preview"]')?.click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`document.getElementById('export-menu-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  const mobPop = await ev(`(() => {
    const pop = document.getElementById('export-popover');
    const r = pop.getBoundingClientRect();
    const tb = document.querySelector('.doc-toolbar').getBoundingClientRect();
    const tbOv = getComputedStyle(document.querySelector('.doc-toolbar')).overflowY;
    return { hidden: pop.hidden, left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), tbBottom: Math.round(tb.bottom), tbOv };
  })()`);
  const mobShot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOTS_DIR, 'export-popover-390.png'), Buffer.from(mobShot.result.data, 'base64'));
  check('Mobile 390px: Export popover is visible and unclipped inside viewport',
    !mobPop.hidden && mobPop.left >= 0 && mobPop.right <= 390 && mobPop.bottom <= 844 && mobPop.tbOv !== 'auto' && mobPop.tbOv !== 'hidden',
    JSON.stringify(mobPop));

  // Switch to Edit tab on mobile, then verify @media print STILL shows preview paper with no overflow
  await ev(`document.getElementById('export-menu-btn').click(); document.querySelector('[data-mobile-tab="edit"]')?.click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  await new Promise(r => setTimeout(r, 150));
  const mobPrint = await ev(`(() => {
    const pane = document.getElementById('preview-pane');
    const paper = document.getElementById('out');
    return {
      paneDisplay: getComputedStyle(pane).display,
      paperDisplay: getComputedStyle(paper).display,
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
    };
  })()`);
  check('Mobile 390px print media from Edit tab still renders preview paper cleanly',
    mobPrint.paneDisplay === 'block' && mobPrint.paperDisplay === 'block' && !mobPrint.overflowX,
    JSON.stringify(mobPrint));

  // 7. Zero console / page errors
  check('No console errors or uncaught exceptions', consoleErrors.length === 0 && pageErrors.length === 0,
    JSON.stringify({ consoleErrors, pageErrors }));

  console.log(`\nSELECTABLE PDF TEST RESULT: ${passed}/${passed + failed} passed, ${failed} failed.`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  setTimeout(() => { try { fs.rmSync(udir, { recursive: true, force: true }); } catch {} }, 400);
}
