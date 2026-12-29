import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-tfsave-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9483', `--user-data-dir=${udir}`,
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
  await wait('http://127.0.0.1:9483/json/version');
  const t = await (await fetch('http://127.0.0.1:9483/json/new?about:blank', { method: 'PUT' })).json();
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
  await new Promise(r => setTimeout(r, 200));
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

  // Save a real note first
  await ev(`(() => {
    document.getElementById('doc-name').value = 'Protected Note';
    document.getElementById('doc-name').dispatchEvent(new Event('input'));
    document.getElementById('in').value = '# Protected Body';
    document.getElementById('in').dispatchEvent(new Event('input'));
    document.getElementById('ws-save-btn').click();
  })()`);
  await new Promise(r => setTimeout(r, 350));

  // Inject IndexedDB put failure only on 'trash' store (simulates trash write failing during Delete)
  await ev(`(() => {
    window.__origPut = IDBObjectStore.prototype.put;
    window.__origDelete = IDBObjectStore.prototype.delete;
    IDBObjectStore.prototype.put = function(val, key) {
      if (this.name === 'trash') throw new DOMException('QuotaExceededError', 'QuotaExceededError');
      return window.__origPut.call(this, val, key);
    };
  })()`);

  // 1. deleteCurrentNote() when trash.put fails MUST keep note in editor and note list!
  await ev(`document.getElementById('ws-delete-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  await clickDialogBtn('Move to Bin');
  await new Promise(r => setTimeout(r, 300));
  const afterDelCurrent = await ev(`({
    editorVal: document.getElementById('in').value,
    inNotesList: document.getElementById('note-list').textContent.includes('Protected Note'),
    binCount: document.getElementById('bin-count').textContent
  })`);
  check(
    'deleteCurrentNote keeps note when trash write fails',
    afterDelCurrent.editorVal === '# Protected Body' && afterDelCurrent.inNotesList && afterDelCurrent.binCount === '0',
    JSON.stringify(afterDelCurrent)
  );

  // 2. deleteSavedNote() in sidebar via "..." menu when trash.put fails MUST keep note in note list!
  await ev(`document.getElementById('rail-toggle-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  await ev(`document.querySelector('#note-list [data-note-id] .tree-more-btn')?.click(); true;`);
  await new Promise(r => setTimeout(r, 120));
  await ev(`[...document.querySelectorAll('.ctx-menu .ctx-item')].find(b => b.textContent.trim() === 'Delete')?.click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  await clickDialogBtn('Move to Bin');
  await new Promise(r => setTimeout(r, 300));
  const afterDelSaved = await ev(`({
    inNotesList: document.getElementById('note-list').textContent.includes('Protected Note'),
    binCount: document.getElementById('bin-count').textContent
  })`);
  check(
    'deleteSavedNote keeps note when trash write fails',
    afterDelSaved.inNotesList && afterDelSaved.binCount === '0',
    JSON.stringify(afterDelSaved)
  );

  // 3. persistDraft() when notes.put fails (even if kv.put succeeds) MUST keep status 'Failed'
  await ev(`(() => {
    IDBObjectStore.prototype.put = function(val, key) {
      if (this.name === 'notes') throw new DOMException('QuotaExceededError', 'QuotaExceededError');
      return window.__origPut.call(this, val, key);
    };
    const ta = document.getElementById('in');
    ta.value = '# Edited Unsaved';
    ta.dispatchEvent(new Event('input'));
  })()`);
  await new Promise(r => setTimeout(r, 700)); // let autosave fire
  const statusAfterFail = await ev(`document.getElementById('ws-save-label').textContent`);
  check('persistDraft preserves Failed status when notes.put fails', statusAfterFail === 'Failed', `got=${statusAfterFail}`);

  // 4. startNewNote() -> Save first when notes.put fails MUST keep editor text!
  await ev(`document.getElementById('ws-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  await clickDialogBtn('Save first');
  await new Promise(r => setTimeout(r, 250));
  check('startNewNote Save first keeps text on failure', await ev(`document.getElementById('in').value === '# Edited Unsaved'`));

  // 5. restoreFromBin() when notes.put fails MUST keep item in Bin and NOT add ghost copy to notes!
  await ev(`(() => {
    IDBObjectStore.prototype.put = window.__origPut;
    IDBObjectStore.prototype.delete = window.__origDelete;
  })()`);
  // First actually move Protected Note to Bin
  await ev(`document.getElementById('ws-delete-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  await clickDialogBtn('Move to Bin');
  await new Promise(r => setTimeout(r, 300));
  // Now fail notes.put during restore
  await ev(`(() => {
    IDBObjectStore.prototype.put = function(val, key) {
      if (this.name === 'notes') throw new DOMException('QuotaExceededError', 'QuotaExceededError');
      return window.__origPut.call(this, val, key);
    };
    document.getElementById('rail-bin-btn').click();
  })()`);
  await new Promise(r => setTimeout(r, 150));
  await ev(`document.querySelector('#bin-list .bin-act-btn')?.click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  const afterRestoreFail = await ev(`({
    binCount: document.getElementById('bin-count').textContent,
    noteCount: document.getElementById('note-count').textContent
  })`);
  check(
    'restoreFromBin keeps item in Bin when notes.put fails',
    afterRestoreFail.binCount === '1' && afterRestoreFail.noteCount === '0',
    JSON.stringify(afterRestoreFail)
  );

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
