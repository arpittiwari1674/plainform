import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-order-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9494', `--user-data-dir=${udir}`,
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
const errors = [];
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log('PASS:', name, detail); }
  else { failed++; console.log('FAIL:', name, detail); }
}

try {
  await wait('http://127.0.0.1:4173/api/health');
  await wait('http://127.0.0.1:9494/json/version');
  const t = await (await fetch('http://127.0.0.1:9494/json/new?about:blank', { method: 'PUT' })).json();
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
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 700));
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 350));

  const createFolder = async name => {
    await ev(`document.getElementById('sidebar-new-folder-btn').click(); true;`);
    await new Promise(r => setTimeout(r, 100));
    await ev(`(() => { const i = document.querySelector('#confirm-message input'); i.value = ${JSON.stringify(name)}; [...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent === 'Create').click(); })()`);
    await new Promise(r => setTimeout(r, 180));
  };
  await createFolder('Alpha');
  await createFolder('Beta');

  // Create 3 unfiled files A, B, C -> new files go at top: C, B, A!
  for (const name of ['File A', 'File B', 'File C']) {
    await ev(`document.getElementById('files-new-note-btn').click(); true;`);
    await new Promise(r => setTimeout(r, 100));
    await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# ${name}\\n\\nBody.'; ta.dispatchEvent(new Event('input')); })()`);
    await new Promise(r => setTimeout(r, 550));
  }
  const initialOrder = await ev(`[...document.querySelectorAll('#note-list .note-item.is-unfiled .note-title')].map(el => el.textContent)`);
  check('New files go at top of FILES (C, B, A)', initialOrder.join(',') === 'File C,File B,File A', JSON.stringify(initialOrder));

  // Edit File A -> Recent puts File A first, Library keeps C, B, A!
  await ev(`(() => { const rows = [...document.querySelectorAll('#note-list .note-item.is-unfiled')]; rows.find(r => r.textContent.includes('File A')).querySelector('.note-open').click(); })()`);
  await new Promise(r => setTimeout(r, 280));
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# File A\\n\\nEdited body!'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 600));
  const afterEditLib = await ev(`[...document.querySelectorAll('#note-list .note-item.is-unfiled .note-title')].map(el => el.textContent)`);
  await ev(`document.getElementById('rail-tab-recent').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  const afterEditRec = await ev(`[...document.querySelectorAll('#recent-list .rc-title')].map(el => el.textContent)`);
  await ev(`document.getElementById('rail-tab-notes').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  check('Editing File A does NOT move it in Library; Recent puts it first',
    afterEditLib.join(',') === 'File C,File B,File A' && afterEditRec[0] === 'File A',
    JSON.stringify({ lib: afterEditLib, rec: afterEditRec })
  );

  // Move up via "..." menu on File A -> C, A, B
  await ev(`(() => {
    const r = [...document.querySelectorAll('#note-list .note-item.is-unfiled')].find(x => x.textContent.includes('File A'));
    r.querySelector('.tree-more-btn').click();
  })()`);
  await new Promise(r => setTimeout(r, 120));
  await ev(`[...document.querySelectorAll('.ctx-menu .ctx-item')].find(b => b.textContent.trim() === 'Move up').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  const afterMoveUp = await ev(`[...document.querySelectorAll('#note-list .note-item.is-unfiled .note-title')].map(el => el.textContent)`);
  check('Move up in "..." menu moves File A up (C, A, B)', afterMoveUp.join(',') === 'File C,File A,File B', JSON.stringify(afterMoveUp));

  // Drag File B before File C -> verify .is-drop-before line class & final order B, C, A!
  const dragNote = await ev(`(async () => {
    const src = [...document.querySelectorAll('#note-list .note-item.is-unfiled')].find(x => x.textContent.includes('File B'));
    const dst = [...document.querySelectorAll('#note-list .note-item.is-unfiled')].find(x => x.textContent.includes('File C'));
    const dt = new DataTransfer();
    src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    const rect = dst.getBoundingClientRect();
    dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, clientY: rect.top + 2, dataTransfer: dt }));
    const hadBeforeClass = dst.classList.contains('is-drop-before');
    dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, clientY: rect.top + 2, dataTransfer: dt }));
    await new Promise(r => setTimeout(r, 200));
    return {
      hadBeforeClass,
      order: [...document.querySelectorAll('#note-list .note-item.is-unfiled .note-title')].map(el => el.textContent)
    };
  })()`);
  check('Drag File B before File C shows drop-before line and reorders to B, C, A',
    dragNote.hadBeforeClass && dragNote.order.join(',') === 'File B,File C,File A',
    JSON.stringify(dragNote)
  );

  // Move folder Alpha down via "..." menu -> Alpha, Beta (since new folders go at top: Beta, Alpha!)
  const foldersBefore = await ev(`[...document.querySelectorAll('#note-list .tree-folder .tree-label')].map(el => el.textContent)`);
  await ev(`(() => {
    const r = [...document.querySelectorAll('#note-list .tree-folder')].find(x => x.textContent.includes('Beta'));
    r.querySelector('.tree-more-btn').click();
  })()`);
  await new Promise(r => setTimeout(r, 120));
  await ev(`[...document.querySelectorAll('.ctx-menu .ctx-item')].find(b => b.textContent.trim() === 'Move down').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  const foldersAfter = await ev(`[...document.querySelectorAll('#note-list .tree-folder .tree-label')].map(el => el.textContent)`);
  check('Move down reorders folders (Beta, Alpha -> Alpha, Beta)',
    foldersBefore.join(',') === 'Beta,Alpha' && foldersAfter.join(',') === 'Alpha,Beta',
    JSON.stringify({ foldersBefore, foldersAfter })
  );

  // Drag File B into folder Alpha, then back out to FILES header!
  const moveRoundTrip = await ev(`(async () => {
    const src = [...document.querySelectorAll('#note-list .note-item.is-unfiled')].find(x => x.textContent.includes('File B'));
    const alpha = [...document.querySelectorAll('#note-list .tree-folder')].find(x => x.textContent.includes('Alpha'));
    const dt1 = new DataTransfer();
    src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt1 }));
    const r1 = alpha.getBoundingClientRect();
    alpha.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, clientY: r1.top + r1.height / 2, dataTransfer: dt1 }));
    alpha.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, clientY: r1.top + r1.height / 2, dataTransfer: dt1 }));
    await new Promise(r => setTimeout(r, 220));
    const inAlpha = [...document.querySelectorAll('#note-list .tree-folder')].find(x => x.textContent.includes('Alpha')).querySelector('.tree-count').textContent;

    const moved = [...document.querySelectorAll('#note-list .note-item:not(.is-unfiled)')].find(x => x.textContent.includes('File B'));
    const filesHead = [...document.querySelectorAll('#note-list .cgpt-sec-head')].find(x => x.textContent.includes('Files'));
    const dt2 = new DataTransfer();
    moved.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt2 }));
    filesHead.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt2 }));
    filesHead.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt2 }));
    await new Promise(r => setTimeout(r, 220));
    const unfiled = [...document.querySelectorAll('#note-list .note-item.is-unfiled .note-title')].map(el => el.textContent);
    return { inAlpha, unfiled };
  })()`);
  check('Drag file into folder Alpha, then back out to FILES',
    moveRoundTrip.inAlpha === '1' && moveRoundTrip.unfiled.join(',') === 'File B,File C,File A',
    JSON.stringify(moveRoundTrip)
  );

  // Prevent moving a folder into itself
  const selfDrop = await ev(`(async () => {
    const alpha = [...document.querySelectorAll('#note-list .tree-folder')].find(x => x.textContent.includes('Alpha'));
    const dt = new DataTransfer();
    alpha.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
    const r = alpha.getBoundingClientRect();
    alpha.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, clientY: r.top + r.height / 2, dataTransfer: dt }));
    alpha.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, clientY: r.top + r.height / 2, dataTransfer: dt }));
    await new Promise(r => setTimeout(r, 200));
    return [...document.querySelectorAll('#note-list .tree-folder .tree-label')].map(el => el.textContent);
  })()`);
  check('Dragging folder into itself is blocked', selfDrop.join(',') === 'Alpha,Beta', JSON.stringify(selfDrop));

  // Reload and confirm BOTH file order and folder order persisted in IndexedDB!
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 700));
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 400));
  const reloaded = await ev(`({
    folders: [...document.querySelectorAll('#note-list .tree-folder .tree-label')].map(el => el.textContent),
    files: [...document.querySelectorAll('#note-list .note-item.is-unfiled .note-title')].map(el => el.textContent),
    hasOrderField: false
  })`);
  check('Custom file order and folder order survive reload',
    reloaded.folders.join(',') === 'Alpha,Beta' && reloaded.files.join(',') === 'File B,File C,File A',
    JSON.stringify(reloaded)
  );

  check('Zero runtime exceptions', errors.length === 0, JSON.stringify(errors));
  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
