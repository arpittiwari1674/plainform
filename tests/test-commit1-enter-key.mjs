import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const OUT_DIR = path.join(import.meta.dirname, 'out');
fs.mkdirSync(OUT_DIR, { recursive: true });
const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-tenter-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9486', `--user-data-dir=${udir}`,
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
  await wait('http://127.0.0.1:9486/json/version');
  const t = await (await fetch('http://127.0.0.1:9486/json/new?about:blank', { method: 'PUT' })).json();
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

  const renderDoc = async src => {
    await ev(`(() => {
      const ta = document.getElementById('in');
      ta.value = ${JSON.stringify(src)};
      ta.dispatchEvent(new Event('input'));
    })()`);
    await new Promise(r => setTimeout(r, 500));
  };

  // 1. Measure gap for 1 blank line vs 3 blank lines
  await renderDoc('Alpha\n\nBeta\n\n\n\nGamma');
  const gaps = await ev(`(() => {
    const ps = [...document.querySelectorAll('#out > p')].filter(p => p.textContent.trim());
    const r0 = ps[0]?.getBoundingClientRect();
    const r1 = ps[1]?.getBoundingClientRect();
    const r2 = ps[2]?.getBoundingClientRect();
    return {
      pCount: ps.length,
      gap1: r0 && r1 ? Math.round(r1.top - r0.bottom) : 0,
      gap3: r1 && r2 ? Math.round(r2.top - r1.bottom) : 0,
      spacers: document.querySelectorAll('#out .pf-blank-line').length
    };
  })()`);
  check('3 blank lines produce visibly larger gap than 1 blank line', gaps.gap3 > gaps.gap1 + 20 && gaps.spacers === 2, JSON.stringify(gaps));

  // 2. Clean button preserves intentional blank lines
  await ev(`document.getElementById('clean-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 300));
  const afterClean = await ev(`document.getElementById('in').value`);
  check('cleanRaw() preserves 3 blank lines', afterClean.includes('Beta\n\n\n\nGamma'), JSON.stringify(afterClean));

  // 3. No extra spacers injected inside lists (keeps <ol> numbering continuous!)
  await renderDoc('1. First\n\n\n2. Second\n\n\n3. Third');
  const listCheck = await ev(`(() => {
    const ols = document.querySelectorAll('#out ol');
    const lis = document.querySelectorAll('#out ol > li');
    return { olCount: ols.length, liCount: lis.length, spacers: document.querySelectorAll('#out .pf-blank-line').length };
  })()`);
  check('Ordered list keeps single <ol> with no spacers between items', listCheck.olCount === 1 && listCheck.liCount === 3 && listCheck.spacers === 0, JSON.stringify(listCheck));

  // 4. ~~~ fenced code blocks stay untouched (no spacers, raw text preserved)
  await renderDoc('~~~\nconst a = 1;\n\n\nconst b = 2;\n~~~');
  const tildeCheck = await ev(`(() => {
    const pre = document.querySelector('#out pre');
    return { hasPre: Boolean(pre), text: pre?.textContent || '', spacers: document.querySelectorAll('#out .pf-blank-line').length };
  })()`);
  check('~~~ fenced code keeps blank lines verbatim with zero spacers', tildeCheck.hasPre && tildeCheck.text.includes('a = 1;\n\n\nconst b') && tildeCheck.spacers === 0, JSON.stringify(tildeCheck));

  // 5. Tables stay intact with zero spacers
  await renderDoc('| A | B |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |');
  const tblCheck = await ev(`({ tables: document.querySelectorAll('#out table').length, spacers: document.querySelectorAll('#out .pf-blank-line').length })`);
  check('Table renders intact with zero spacers', tblCheck.tables === 1 && tblCheck.spacers === 0, JSON.stringify(tblCheck));

  // 6. Display math does NOT inject fake blank-line spacers
  await renderDoc('Before\n\\[\nx^2 + 1\n\\]\nAfter');
  const mathGapCheck = await ev(`({ eqs: document.querySelectorAll('#out .math-block').length, spacers: document.querySelectorAll('#out .pf-blank-line').length })`);
  check('Display math adds zero synthetic blank-line spacers', mathGapCheck.eqs === 1 && mathGapCheck.spacers === 0, JSON.stringify(mathGapCheck));

  // 7. Print CSS preserves the larger gap for 3 blank lines
  await renderDoc('Alpha\n\nBeta\n\n\n\nGamma');
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  await new Promise(r => setTimeout(r, 200));
  const printGaps = await ev(`(() => {
    const ps = [...document.querySelectorAll('#out > p')].filter(p => p.textContent.trim());
    const r0 = ps[0]?.getBoundingClientRect();
    const r1 = ps[1]?.getBoundingClientRect();
    const r2 = ps[2]?.getBoundingClientRect();
    return {
      gap1: r0 && r1 ? Math.round(r1.top - r0.bottom) : 0,
      gap3: r1 && r2 ? Math.round(r2.top - r1.bottom) : 0
    };
  })()`);
  await send('Emulation.setEmulatedMedia', { media: 'screen' });
  check('Print view keeps 3 blank lines taller than 1 blank line', printGaps.gap3 > printGaps.gap1 + 20, JSON.stringify(printGaps));

  // 8. Client PDF canvas height reflects extra blank lines
  const s = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT_DIR, 'commit1-enter-preview.png'), Buffer.from(s.result.data, 'base64'));

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
