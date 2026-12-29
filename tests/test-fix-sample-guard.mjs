import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-tsample-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9482', `--user-data-dir=${udir}`,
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
  await wait('http://127.0.0.1:9482/json/version');
  const t = await (await fetch('http://127.0.0.1:9482/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let seq = 0; const p = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } });
  const send = (m, pa = {}) => new Promise(r => { const id = ++seq; p.set(id, r); ws.send(JSON.stringify({ id, method: m, params: pa })); });
  const ev = expr => send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }).then(r => {
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result?.result?.value;
  });

  const loadClean = async () => {
    await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
    await new Promise(r => setTimeout(r, 900));
    await ev(`document.getElementById('intro-veil')?.click(); true;`);
    await new Promise(r => setTimeout(r, 200));
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await loadClean();

  // Enter blank workspace
  await ev(`document.getElementById('enter-top').click(); true;`);
  await new Promise(r => setTimeout(r, 350));
  await ev(`document.getElementById('launch-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));

  const clickDialogBtn = label => ev(`(() => {
    const btn = [...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent.trim() === ${JSON.stringify(label)});
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  const hasDialog = () => ev(`!document.getElementById('confirm-dialog').hidden`);
  const dialogLabels = () => ev(`[...document.querySelectorAll('#confirm-actions button')].map(b => b.textContent.trim())`);

  // 1. Toolbar #sample-btn with unsaved text -> Cancel keeps text
  await ev(`(() => {
    const ta = document.getElementById('in');
    ta.value = 'UNSAVED TOOLBAR TEXT';
    ta.dispatchEvent(new Event('input'));
  })()`);
  await ev(`document.getElementById('sample-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  const d1 = await hasDialog();
  const l1 = await dialogLabels();
  check('Toolbar Sample asks Cancel/Discard/Save first', d1 && l1.includes('Cancel') && l1.includes('Discard') && l1.includes('Save first'), JSON.stringify(l1));
  if (d1) { await clickDialogBtn('Cancel'); await new Promise(r => setTimeout(r, 100)); }
  check('Toolbar Sample Cancel keeps unsaved text', await ev(`document.getElementById('in').value === 'UNSAVED TOOLBAR TEXT'`));

  // 2. Toolbar #sample-btn -> Save first saves note then loads sample
  await ev(`document.getElementById('sample-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  if (await hasDialog()) { await clickDialogBtn('Save first'); await new Promise(r => setTimeout(r, 350)); }
  const savedAfter = await ev(`({
    isSample: document.getElementById('in').value.includes('Northstar Coffee'),
    savedTitle: document.getElementById('note-list').textContent.includes('UNSAVED TOOLBAR TEXT')
  })`);
  check('Toolbar Sample Save first preserves text and loads sample', savedAfter.isSample && savedAfter.savedTitle, JSON.stringify(savedAfter));

  // 3. Popup #launch-sample-btn with unsaved text -> Cancel keeps text
  await ev(`document.getElementById('ws-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  if (await hasDialog()) { await clickDialogBtn('Discard'); await new Promise(r => setTimeout(r, 150)); }
  await ev(`(() => {
    const ta = document.getElementById('in');
    ta.value = 'UNSAVED POPUP TEXT';
    ta.dispatchEvent(new Event('input'));
  })()`);
  await ev(`document.getElementById('ws-recent-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  await ev(`document.getElementById('launch-sample-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  const d3 = await hasDialog();
  check('Popup Sample asks confirmation on unsaved text', d3);
  if (d3) { await clickDialogBtn('Cancel'); await new Promise(r => setTimeout(r, 100)); }
  check('Popup Sample Cancel keeps unsaved text', await ev(`document.getElementById('in').value === 'UNSAVED POPUP TEXT'`));

  // 4. Empty page #empty-sample-btn with unsaved IMAGE-ONLY note
  await ev(`document.getElementById('ws-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  if (await hasDialog()) { await clickDialogBtn('Discard'); await new Promise(r => setTimeout(r, 200)); }
  await ev(`(() => {
    const dt = new DataTransfer();
    const svg = new File(['<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>'], 'pic.svg', { type: 'image/svg+xml' });
    dt.items.add(svg);
    const fi = document.getElementById('file-input');
    fi.files = dt.files;
    fi.dispatchEvent(new Event('change'));
  })()`);
  await new Promise(r => setTimeout(r, 350));
  // Clear text only so empty state returns while image chip stays attached!
  await ev(`(() => {
    const ta = document.getElementById('in');
    ta.value = '';
    ta.dispatchEvent(new Event('input'));
  })()`);
  await new Promise(r => setTimeout(r, 300));
  const hasEmptyBtn = await ev(`Boolean(document.getElementById('empty-sample-btn'))`);
  if (hasEmptyBtn) {
    await ev(`document.getElementById('empty-sample-btn').click(); true;`);
    await new Promise(r => setTimeout(r, 150));
    const d4 = await hasDialog();
    check('Empty-page Sample asks confirmation for image-only note', d4);
    if (d4) { await clickDialogBtn('Cancel'); await new Promise(r => setTimeout(r, 100)); }
    check('Empty-page Sample Cancel keeps image', await ev(`document.getElementById('asset-list').textContent.includes('pic.svg')`));
  } else {
    check('Empty-page Sample button present for image-only note', false);
  }

  // 5. Landing page [data-enter="sample"] with unsaved text -> asks first
  await ev(`(() => {
    const ta = document.getElementById('in');
    ta.value = 'UNSAVED LANDING TEXT';
    ta.dispatchEvent(new Event('input'));
  })()`);
  await ev(`document.getElementById('overview-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  await ev(`document.querySelector('[data-enter="sample"]').click(); true;`);
  await new Promise(r => setTimeout(r, 450));
  const d5 = await hasDialog();
  check('Landing Sample asks confirmation on unsaved text', d5);
  if (d5) { await clickDialogBtn('Cancel'); await new Promise(r => setTimeout(r, 100)); }
  check('Landing Sample Cancel keeps unsaved text', await ev(`document.getElementById('in').value === 'UNSAVED LANDING TEXT'`));

  // 6. Toolbar Sample with Save first when IDB put FAILS -> keeps unsaved text!
  await ev(`(() => {
    IDBObjectStore.prototype.put = function() { throw new DOMException('QuotaExceededError', 'QuotaExceededError'); };
    const ta = document.getElementById('in');
    ta.value = 'KEEP ON FAILED SAVE';
    ta.dispatchEvent(new Event('input'));
  })()`);
  await ev(`document.getElementById('sample-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  if (await hasDialog()) { await clickDialogBtn('Save first'); await new Promise(r => setTimeout(r, 250)); }
  check('Sample Save first aborts on IDB failure', await ev(`document.getElementById('in').value === 'KEEP ON FAILED SAVE'`));

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
