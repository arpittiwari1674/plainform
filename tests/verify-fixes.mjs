import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const OUT_DIR = path.join(import.meta.dirname, 'out');
const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-fix-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9488', `--user-data-dir=${udir}`,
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
  await wait('http://127.0.0.1:9488/json/version');
  const t = await (await fetch('http://127.0.0.1:9488/json/new?about:blank', { method: 'PUT' })).json();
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
  await ev(`document.querySelector('[data-enter]').click(); true;`);
  await new Promise(r => setTimeout(r, 400));

  // Switch to Dark Classic to match user's screenshot
  await ev(`document.getElementById('theme-select').value='dark-classic'; document.getElementById('theme-select').dispatchEvent(new Event('change')); true;`);

  // Test 1: EXACT user cases formula with \\[4pt]
  const casesTex = String.raw`\[
\boxed{
p_X(x) = \begin{cases}
\frac{5}{8}, & x = 1, \\[4pt]
\frac{5}{16}, & x = 3, \\[4pt]
\frac{1}{16}, & x = 5, \\[4pt]
0, & \text{otherwise.}
\end{cases}
}
\]`;

  const res1 = await ev(`(async () => {
    const ta = document.getElementById('in');
    ta.value = ${JSON.stringify(casesTex)};
    ta.dispatchEvent(new Event('input'));
    await new Promise(r => setTimeout(r, 600));
    const errs = document.querySelectorAll('#out [data-mml-node="merror"], #out merror').length;
    const red = document.querySelectorAll('#out [fill="red"], #out [color="red"]').length;
    const svg = document.querySelector('#out svg');
    const aria = svg ? svg.getAttribute('aria-label') : '';
    return { errs, red, hasSvg: Boolean(svg), has4ptText: aria.includes('4pt') };
  })()`);
  console.log('TEST 1 (valid \\\\[4pt]):', JSON.stringify(res1));

  // Test 2: Already-corrupted single-backslash \[4pt] repair!
  const corruptedTex = casesTex.replace(/\\\\\[4pt\]/g, '\\[4pt]');
  const res2 = await ev(`(async () => {
    const ta = document.getElementById('in');
    ta.value = ${JSON.stringify(corruptedTex)};
    ta.dispatchEvent(new Event('input'));
    await new Promise(r => setTimeout(r, 600));
    const errs = document.querySelectorAll('#out [data-mml-node="merror"], #out merror').length;
    const red = document.querySelectorAll('#out [fill="red"], #out [color="red"]').length;
    const svg = document.querySelector('#out svg');
    const aria = svg ? svg.getAttribute('aria-label') : '';
    return { errs, red, hasSvg: Boolean(svg), has4ptText: aria.includes('4pt') };
  })()`);
  console.log('TEST 2 (corrupted \\[4pt] auto-repair):', JSON.stringify(res2));

  // Save screenshot of rendered cases box in Dark Classic!
  await new Promise(r => setTimeout(r, 250));
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT_DIR, 'fix-cases-and-controls.png'), Buffer.from(shot.result.data, 'base64'));

  // Test 3: Ctrl+A, Undo, Redo, Clear, Reset buttons!
  const res3 = await ev(`(async () => {
    const ta = document.getElementById('in');
    // Load sample first (sets resetPoint)
    document.getElementById('sample-btn').click();
    await new Promise(r => setTimeout(r, 300));
    const sampleLen = ta.value.length;

    // Test Select All button
    document.getElementById('select-all-btn').click();
    const selBtnLen = ta.selectionEnd - ta.selectionStart;

    // Test Ctrl+A keydown inside textarea
    ta.setSelectionRange(0, 0);
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true, cancelable: true }));
    const ctrlALen = ta.selectionEnd - ta.selectionStart;

    // Test Clear -> Undo -> Redo
    document.getElementById('clear-btn').click();
    await new Promise(r => setTimeout(r, 150));
    const afterClear = ta.value.length;

    document.getElementById('undo-btn').click();
    await new Promise(r => setTimeout(r, 150));
    const afterUndo = ta.value.length;

    document.getElementById('redo-btn').click();
    await new Promise(r => setTimeout(r, 150));
    const afterRedo = ta.value.length;

    // Test Reset button (should restore sample from resetPoint!)
    document.getElementById('reset-btn').click();
    await new Promise(r => setTimeout(r, 150));
    const afterReset = ta.value.length;

    return {
      sampleLen,
      selBtnOk: selBtnLen === sampleLen,
      ctrlAOk: ctrlALen === sampleLen,
      afterClear,
      afterUndo,
      afterRedo,
      afterReset,
      allOk: selBtnLen === sampleLen && ctrlALen === sampleLen && afterClear === 0 && afterUndo === sampleLen && afterRedo === 0 && afterReset === sampleLen
    };
  })()`);
  console.log('TEST 3 (Ctrl+A / Undo / Redo / Clear / Reset):', JSON.stringify(res3));

  const pass = res1.errs === 0 && res1.red === 0 && !res1.has4ptText && res2.errs === 0 && res2.red === 0 && !res2.has4ptText && res3.allOk;
  console.log(pass ? 'ALL CHECKS PASSED!' : 'SOME CHECK FAILED!');
  if (!pass) process.exitCode = 1;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
