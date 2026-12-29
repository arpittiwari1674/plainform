import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ART = 'C:\\Users\\DR ARUN\\.gemini\\antigravity\\brain\\1165f9ea-98ff-4802-b8ed-c466cfb36d7c';
const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-sbl-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9492', `--user-data-dir=${udir}`,
  '--disable-gpu', '--window-size=1920,1080', 'about:blank'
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
  await wait('http://127.0.0.1:9492/json/version');
  const t = await (await fetch('http://127.0.0.1:9492/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let seq = 0; const p = new Map();
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params?.exceptionDetails?.text || 'exc');
    if (m.method === 'Log.entryAdded' && m.params?.entry?.level === 'error') {
      const txt = m.params.entry.text || '';
      if (!txt.includes('favicon') && !txt.includes('fonts.googleapis')) errors.push(txt);
    }
    if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); }
  });
  const send = (m, pa = {}) => new Promise(r => { const id = ++seq; p.set(id, r); ws.send(JSON.stringify({ id, method: m, params: pa })); });
  const ev = expr => send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }).then(r => {
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result?.result?.value;
  });
  const shot = async file => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(ART, file), Buffer.from(s.result.data, 'base64'));
  };

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');

  // === PART A: Restored 251125c landing page at 1920, 1280, 390 ===
  const loadLanding = async (w, h, mobile = false) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile });
    await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
    await new Promise(r => setTimeout(r, 700));
    await ev(`document.getElementById('intro-veil')?.click(); true;`);
    for (let i = 0; i < 40; i++) {
      if (await ev(`Boolean(window.MathJax && window.MathJax.tex2svg)`)) break;
      await new Promise(r => setTimeout(r, 150));
    }
    await ev(`document.getElementById('replay')?.click(); true;`);
    await new Promise(r => setTimeout(r, 2400)); // let scan animation settle on Composed
  };

  await loadLanding(1920, 1080, false);
  const lp1920 = await ev(`({
    eyebrow: document.querySelector('.hero-eyebrow')?.textContent.trim(),
    h1: document.getElementById('hero-heading')?.innerText.replace(/\\s+/g,' ').trim(),
    emGold: Boolean(document.querySelector('.hero-title em')),
    lead: document.querySelector('.hero-lead')?.textContent.trim(),
    btn1: document.querySelector('[data-enter]:not([data-enter="sample"])')?.textContent.trim(),
    btn2: document.querySelector('[data-enter="sample"]')?.textContent.trim(),
    phases: [...document.querySelectorAll('#t-phases span')].map(s => s.textContent.trim()),
    singleCard: !document.getElementById('transform-frame').classList.contains('is-side-by-side'),
    hasGaussian: document.querySelector('.t-raw pre')?.textContent.includes('Gaussian integral'),
    hasMathSvg: Boolean(document.querySelector('#hero-eq svg')),
    overflow: document.getElementById('cover').scrollWidth > window.innerWidth + 1
  })`);
  check('Landing 1920px matches 251125c single card + requested copy',
    lp1920.eyebrow === 'The publishing instrument' &&
    lp1920.h1 === 'Study, your way.' &&
    lp1920.emGold &&
    lp1920.lead === 'Organise, edit and export your study notes in one place.' &&
    lp1920.btn1 === 'Open notes' &&
    lp1920.btn2 === 'Try a sample' &&
    lp1920.phases.join(',') === 'Raw,Interpret,Refine,Composed' &&
    lp1920.singleCard && lp1920.hasGaussian && lp1920.hasMathSvg && !lp1920.overflow,
    JSON.stringify(lp1920)
  );
  await shot('restored-251125c-landing-1920.png');

  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await new Promise(r => setTimeout(r, 250));
  const ov1280 = await ev(`document.getElementById('cover').scrollWidth > window.innerWidth + 1`);
  check('Landing 1280px zero horizontal overflow', !ov1280);
  await shot('restored-251125c-landing-1280.png');

  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await new Promise(r => setTimeout(r, 300));
  const ov390 = await ev(`document.getElementById('cover').scrollWidth > window.innerWidth + 1`);
  check('Landing 390px zero horizontal overflow', !ov390);
  await shot('restored-251125c-landing-390.png');

  // === PART B: Sidebar actions at 1920px ===
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await new Promise(r => setTimeout(r, 200));
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 350));

  // Verify 3 tabs (Library | Recent | Bin) and NO bottom rail-bin-btn
  const tabs = await ev(`({
    tabIds: [...document.querySelectorAll('[data-rail-tab]')].map(b => b.dataset.railTab),
    hasBinCount: Boolean(document.getElementById('bin-count')),
    noBottomBinRow: !document.getElementById('rail-bin-btn')
  })`);
  check('3 tabs (Library | Recent | Bin) with count & bottom Bin row removed',
    tabs.tabIds.join(',') === 'notes,recent,bin' && tabs.hasBinCount && tabs.noBottomBinRow,
    JSON.stringify(tabs)
  );

  // Test New note with NO notes -> immediately creates Untitled, highlights it, focuses #in, enables header Delete
  await ev(`document.getElementById('new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  const nn1 = await ev(`({
    count: document.getElementById('note-count').textContent,
    activeTitle: document.querySelector('#note-list .note-item.active .note-title')?.textContent,
    focused: document.activeElement?.id === 'in',
    delEnabled: !document.getElementById('ws-delete-btn').disabled
  })`);
  check('New note immediately creates Untitled, highlights it, focuses editor, enables Delete',
    nn1.count === '1' && nn1.activeTitle === 'Untitled' && nn1.focused && nn1.delEnabled,
    JSON.stringify(nn1)
  );

  // Clicking New note & FILES + again reuses existing empty Untitled (no duplicate!)
  await ev(`document.getElementById('ws-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  await ev(`document.getElementById('files-new-note-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  check('Clicking New note & FILES + reuses existing empty Untitled (no duplicates)',
    await ev(`document.getElementById('note-count').textContent === '1'`)
  );

  // Typing first line renames Untitled immediately in sidebar
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# Linear Algebra\\n\\nEigenvalues.'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 650));
  check('Typing first line updates Untitled name automatically in sidebar',
    await ev(`document.querySelector('#note-list .note-item.active .note-title')?.textContent === 'Linear Algebra'`)
  );

  // Landing Try a sample must NOT overwrite unsaved note!
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# Keep Unsaved\\n\\nDo not overwrite.'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 50));
  await ev(`document.getElementById('overview-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`document.querySelector('[data-enter="sample"]').click(); true;`);
  await new Promise(r => setTimeout(r, 400));
  const sampleGuard = await ev(`!document.getElementById('confirm-dialog').hidden`);
  check('Landing Try a sample asks confirmation before overwriting unsaved note', sampleGuard);
  if (sampleGuard) {
    await ev(`[...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent === 'Cancel').click(); true;`);
    await new Promise(r => setTimeout(r, 150));
  }
  await ev(`document.getElementById('ws-save-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));

  // Create folder "Probability and statistics" and click its "+" twice (reuse empty Untitled inside folder!)
  await ev(`document.getElementById('sidebar-new-folder-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 120));
  await ev(`(() => { const i = document.querySelector('#confirm-message input'); i.value = 'Probability and statistics'; [...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent === 'Create').click(); })()`);
  await new Promise(r => setTimeout(r, 250));
  // Collapse it first to confirm "+" expands it!
  await ev(`document.querySelector('[data-folder-id] .tree-label-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 280));
  await ev(`document.querySelector('[data-folder-id] .tree-add-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 220));
  await ev(`document.querySelector('[data-folder-id] .tree-add-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 220));
  const foldNew = await ev(`({
    count: document.getElementById('note-count').textContent,
    activeInFolder: document.querySelector('#note-list .note-item.active .note-title')?.textContent,
    expanded: document.getElementById('note-list').textContent.includes('Untitled'),
    hasTrashBtn: Boolean(document.querySelector('#note-list .note-item.active .tree-del-btn'))
  })`);
  check('Folder + expands folder, creates Untitled inside, reuses empty Untitled, shows trash btn',
    foldNew.count === '2' && foldNew.activeInFolder === 'Untitled' && foldNew.expanded && foldNew.hasTrashBtn,
    JSON.stringify(foldNew)
  );
  await shot('sidebar-fixed-1920.png');

  // Header Delete button works on empty selected Untitled note -> moves straight to Bin with Undo toast & opens next note!
  await ev(`document.getElementById('ws-delete-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 300));
  const afterDel = await ev(`({
    noteCount: document.getElementById('note-count').textContent,
    binCount: document.getElementById('bin-count').textContent,
    openedNext: document.querySelector('#note-list .note-item.active .note-title')?.textContent,
    hasUndoToast: document.getElementById('toast-region').textContent.includes('Undo')
  })`);
  check('Header Delete moves empty Untitled to Bin with Undo & opens next note',
    afterDel.noteCount === '1' && afterDel.binCount === '1' && afterDel.openedNext === 'Keep Unsaved' && afterDel.hasUndoToast,
    JSON.stringify(afterDel)
  );

  // Switch to Bin tab -> shows Restore & Delete forever (with confirmation dialog!)
  await ev(`document.getElementById('rail-tab-bin').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  const binUi = await ev(`({
    tabsVisible: !document.querySelector('.rail-view-tabs').hidden && document.querySelector('.rail-view-tabs').getBoundingClientRect().height > 0,
    hasRestore: document.getElementById('bin-list').textContent.includes('Restore'),
    hasDeleteForever: document.getElementById('bin-list').textContent.includes('Delete forever')
  })`);
  check('Bin tab shows Restore & Delete forever while keeping 3-tab bar visible',
    binUi.tabsVisible && binUi.hasRestore && binUi.hasDeleteForever,
    JSON.stringify(binUi)
  );
  await shot('sidebar-bin-1920.png');

  // Click Delete forever -> confirm dialog MUST appear -> Cancel keeps item in Bin
  await ev(`document.querySelector('#bin-list .is-del').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  const permDialog = await ev(`!document.getElementById('confirm-dialog').hidden`);
  check('Delete forever asks confirmation first', permDialog);
  if (permDialog) {
    await ev(`[...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent === 'Cancel').click(); true;`);
    await new Promise(r => setTimeout(r, 120));
  }
  // Restore from Bin -> returns to Library & updates counts immediately
  await ev(`document.querySelector('#bin-list .bin-act-btn:not(.is-del)').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  check('Restore returns note and updates counts immediately',
    await ev(`document.getElementById('note-count').textContent === '2' && document.getElementById('bin-count').textContent === '0'`)
  );

  // Click Recent tab & verify row trash button moves note to Bin
  await ev(`document.getElementById('rail-tab-recent').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`document.querySelector('#recent-list .tree-del-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  check('Recent row trash button moves note to Bin immediately',
    await ev(`document.getElementById('note-count').textContent === '1' && document.getElementById('bin-count').textContent === '1'`)
  );

  // Reload check: folders, notes, Bin persist across reload!
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 700));
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 400));
  const reloaded = await ev(`({
    folderPersists: document.getElementById('note-list').textContent.includes('Probability and statistics'),
    noteCount: document.getElementById('note-count').textContent,
    binCount: document.getElementById('bin-count').textContent
  })`);
  check('Reload preserves folders, notes, and Bin count',
    reloaded.folderPersists && reloaded.noteCount === '1' && reloaded.binCount === '1',
    JSON.stringify(reloaded)
  );

  check('Zero console/runtime errors', errors.length === 0, JSON.stringify(errors));
  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
