import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-ent-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9496', `--user-data-dir=${udir}`,
  '--disable-gpu', '--window-size=1920,1000', 'about:blank'
], { stdio: 'ignore' });

const wait = async u => {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(u); if (r.ok) return r.json(); } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  throw new Error('timeout ' + u);
};

let passed = 0, failed = 0;
const errors = [];
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log('PASS:', name, detail); }
  else { failed++; console.log('FAIL:', name, detail); }
}

try {
  await wait('http://127.0.0.1:4173/api/health');
  await wait('http://127.0.0.1:9496/json/version');
  const t = await (await fetch('http://127.0.0.1:9496/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let seq = 0; const p = new Map();
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params?.exceptionDetails?.text || 'exc');
    if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); }
  });
  const send = (m, pa = {}) => new Promise(r => { const id = ++seq; p.set(id, r); ws.send(JSON.stringify({ id, method: m, params: pa })); });
  const ev = expr => send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }).then(r => {
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result?.result?.value;
  });

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 700));
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  await new Promise(r => setTimeout(r, 2500)); // let first pass settle on Composed

  // 1. Landing animation loops automatically again!
  const beforeLoop = await ev(`document.getElementById('transform-frame').classList.contains('is-settled')`);
  await new Promise(r => setTimeout(r, 1750)); // crosses 3900ms loop point -> resets to Raw/playing!
  const afterLoop = await ev(`({
    playing: document.getElementById('transform-frame').classList.contains('is-playing'),
    settled: document.getElementById('transform-frame').classList.contains('is-settled'),
    h1: document.getElementById('hero-heading').innerText.replace(/\\s+/g,' ').trim()
  })`);
  check('Landing animation loops automatically & text untouched',
    beforeLoop && afterLoop.playing && !afterLoop.settled && afterLoop.h1 === 'Nothing lost. Everything refined.',
    JSON.stringify({ beforeLoop, afterLoop })
  );

  // 2. Enter WITHOUT draft (desktop 1920px): blank, editor focused, sidebar CLOSED, 0 files!
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 380));
  const e1 = await ev(`({
    railClosed: !document.getElementById('notes-rail').classList.contains('is-open'),
    editorEmpty: document.getElementById('in').value === '',
    editorFocused: document.activeElement?.id === 'in',
    count: document.getElementById('note-count').textContent
  })`);
  check('Desktop entry: blank editor focused, sidebar CLOSED, 0 files created',
    e1.railClosed && e1.editorEmpty && e1.editorFocused && e1.count === '0',
    JSON.stringify(e1)
  );

  // 3. Enter FIVE times without typing -> still 0 files, sidebar closed every time!
  for (let i = 0; i < 5; i++) {
    await ev(`document.getElementById('overview-btn').click(); true;`);
    await new Promise(r => setTimeout(r, 120));
    await ev(`document.getElementById('enter-top').click(); true;`);
    await new Promise(r => setTimeout(r, 300));
  }
  const e5 = await ev(`({
    railClosed: !document.getElementById('notes-rail').classList.contains('is-open'),
    count: document.getElementById('note-count').textContent
  })`);
  check('Entering 5 times without typing creates 0 files & keeps sidebar closed',
    e5.railClosed && e5.count === '0',
    JSON.stringify(e5)
  );

  // 4. Type text -> saved ONCE (no duplicates)
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# First Typed Note\\n\\nHello.'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 700));
  check('Typing creates exactly 1 saved note (no duplicates)',
    await ev(`document.getElementById('note-count').textContent === '1'`)
  );

  // 5. Enter WITH an unsaved previous draft -> saves it first, opens blank editor & closed sidebar!
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# Second Unsaved Draft\\n\\nSave me before leaving.'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 40)); // before autosave fires
  await ev(`document.getElementById('overview-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 120));
  await ev(`document.getElementById('footer-open-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 380));
  const withDraft = await ev(`({
    editorBlank: document.getElementById('in').value === '',
    railClosed: !document.getElementById('notes-rail').classList.contains('is-open'),
    hasSavedDraft: document.getElementById('note-list').textContent.includes('Second Unsaved Draft'),
    count: document.getElementById('note-count').textContent
  })`);
  check('Entering with unsaved draft saves it first, opens blank page & closed sidebar',
    withDraft.editorBlank && withDraft.railClosed && withDraft.hasSavedDraft && withDraft.count === '1',
    JSON.stringify(withDraft)
  );

  // 6. Enter WITH a failing save -> keeps draft ON SCREEN and shows error toast!
  await ev(`(() => {
    window.__origPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(val, key) {
      if (this.name === 'notes') throw new DOMException('QuotaExceededError', 'QuotaExceededError');
      return window.__origPut.call(this, val, key);
    };
    const ta = document.getElementById('in');
    ta.value = '# Protected Failed Draft\\n\\nMust stay on screen!';
    ta.dispatchEvent(new Event('input'));
  })()`);
  await new Promise(r => setTimeout(r, 40));
  await ev(`document.getElementById('overview-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 120));
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 380));
  const failKeep = await ev(`({
    keptText: document.getElementById('in').value.includes('Protected Failed Draft'),
    hasErrToast: document.getElementById('toast-region').textContent.includes('Could not save your previous draft'),
    railClosed: !document.getElementById('notes-rail').classList.contains('is-open')
  })`);
  check('If save fails on entry, draft stays on screen with error toast',
    failKeep.keptText && failKeep.hasErrToast && failKeep.railClosed,
    JSON.stringify(failKeep)
  );
  // Restore IDB put and save the protected draft so subsequent tests start clean
  await ev(`IDBObjectStore.prototype.put = window.__origPut; document.getElementById('ws-save-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));

  // 7. Folder delete button -> deletes immediately, moves note to Unfiled, Undo restores folder + note!
  await ev(`document.getElementById('rail-toggle-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 180));
  await ev(`document.getElementById('sidebar-new-folder-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 100));
  await ev(`(() => { const i = document.querySelector('#confirm-message input'); i.value = 'Delete Me Folder'; [...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent === 'Create').click(); })()`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`document.querySelector('[data-folder-id] .tree-add-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 180));
  const beforeFDel = await ev(`({
    hasFolder: Boolean(document.querySelector('[data-folder-id]')),
    folderCount: document.querySelector('[data-folder-id] .tree-count')?.textContent,
    hasFolderTrash: Boolean(document.querySelector('[data-folder-id] .tree-del-btn'))
  })`);
  await ev(`document.querySelector('[data-folder-id] .tree-del-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  const afterFDel = await ev(`({
    noFolder: !document.querySelector('[data-folder-id]'),
    notesKept: document.getElementById('note-count').textContent,
    hasUndo: document.getElementById('toast-region').textContent.includes('Undo')
  })`);
  // Click Undo on the latest toast
  await ev(`(() => { const btns = [...document.querySelectorAll('#toast-region .toast-action')]; btns[btns.length - 1]?.click(); })()`);
  await new Promise(r => setTimeout(r, 280));
  const afterFUndo = await ev(`({
    folderRestored: Boolean(document.querySelector('[data-folder-id]')),
    noteBackInFolder: document.querySelector('[data-folder-id] .tree-count')?.textContent
  })`);
  check('Folder trash button deletes without modal, keeps notes, Undo restores folder + note',
    beforeFDel.hasFolder && beforeFDel.hasFolderTrash && beforeFDel.folderCount === '1' &&
    afterFDel.noFolder && Number(afterFDel.notesKept) >= 2 && afterFDel.hasUndo &&
    afterFUndo.folderRestored && afterFUndo.noteBackInFolder === '1',
    JSON.stringify({ beforeFDel, afterFDel, afterFUndo })
  );

  // 8. Open with sample loads sample with sidebar CLOSED
  await ev(`document.getElementById('overview-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 120));
  await ev(`document.querySelector('[data-enter="sample"]').click(); true;`);
  await new Promise(r => setTimeout(r, 450));
  const samp = await ev(`({
    isSample: document.getElementById('in').value.includes('Northstar Coffee'),
    railClosed: !document.getElementById('notes-rail').classList.contains('is-open')
  })`);
  check('Open with sample loads sample with sidebar closed', samp.isSample && samp.railClosed, JSON.stringify(samp));

  // 9. Reload check at 390px: sidebar closed on entry, notes + restored folder persist!
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 700));
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 400));
  const phone = await ev(`({
    railClosed: !document.getElementById('notes-rail').classList.contains('is-open'),
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    hasFolder: document.getElementById('note-list').textContent.includes('Delete Me Folder'),
    noteCount: document.getElementById('note-count').textContent
  })`);
  check('Phone 390px reload: sidebar closed on entry, notes & folder persist, zero overflow',
    phone.railClosed && !phone.overflow && phone.hasFolder && Number(phone.noteCount) >= 2,
    JSON.stringify(phone)
  );

  check('Zero runtime exceptions', errors.length === 0, JSON.stringify(errors));
  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
