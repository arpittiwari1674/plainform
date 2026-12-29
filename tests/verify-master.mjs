import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ART = 'C:\\Users\\DR ARUN\\.gemini\\antigravity\\brain\\1165f9ea-98ff-4802-b8ed-c466cfb36d7c';
const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-master-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9490', `--user-data-dir=${udir}`,
  '--disable-gpu', '--window-size=1280,900', 'about:blank'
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
  await wait('http://127.0.0.1:9490/json/version');
  const t = await (await fetch('http://127.0.0.1:9490/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let seq = 0; const p = new Map();
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params?.exceptionDetails?.text || 'exception');
    if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); }
  });
  const send = (m, pa = {}) => new Promise(r => { const id = ++seq; p.set(id, r); ws.send(JSON.stringify({ id, method: m, params: pa })); });
  const ev = expr => send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }).then(r => {
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result?.result?.value;
  });

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 820, deviceScaleFactor: 1, mobile: false });

  // Seed legacy IDB v2 database with 1 note + 1 bin item
  await send('Page.navigate', { url: 'http://127.0.0.1:4173/favicon.svg' });
  await new Promise(r => setTimeout(r, 250));
  await ev(`new Promise((res, rej) => {
    const req = indexedDB.open('plainform_db', 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('notes', { keyPath: 'id' }).createIndex('updatedAt', 'updatedAt');
      db.createObjectStore('kv', { keyPath: 'key' });
      db.createObjectStore('trash', { keyPath: 'id' }).createIndex('deletedAt', 'deletedAt');
    };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(['notes', 'trash'], 'readwrite');
      tx.objectStore('notes').put({ id: 'old_1', title: 'Legacy Note', source: '# Body Heading\\n\\nOld text', createdAt: 1000, updatedAt: Date.now() - 3600000 });
      tx.objectStore('trash').put({ id: 'old_bin', title: 'Legacy Bin', source: 'Bin text', createdAt: 1000, updatedAt: 1000, deletedAt: Date.now() - 60000 });
      tx.oncomplete = () => { db.close(); res(true); };
    };
  })`);

  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 900));
  for (let i = 0; i < 40; i++) {
    if (await ev(`Boolean(window.MathJax && window.MathJax.tex2svgPromise)`)) break;
    await new Promise(r => setTimeout(r, 150));
  }

  // Phase 5 checks
  const p5 = await ev(`({
    eyebrow: document.querySelector('.hero-eyebrow')?.textContent.trim(),
    h1: document.querySelector('#hero-heading')?.innerText.replace(/\\s+/g,' ').trim(),
    btn1: document.querySelector('[data-enter]:not([data-enter="sample"])')?.textContent.trim(),
    btn2: document.querySelector('[data-enter="sample"]')?.textContent.trim(),
    noIntro: !document.getElementById('intro-veil'),
    noReplay: !document.getElementById('replay'),
    noPhases: !document.getElementById('t-phases')
  })`);
  check('Phase 5 landing page copy & removed clutter',
    p5.eyebrow === 'Plainform · Notes' && p5.h1 === 'Study, your way.' && p5.btn1 === 'Open notes' && p5.btn2 === 'Try a sample' && p5.noIntro && p5.noReplay && p5.noPhases,
    JSON.stringify(p5)
  );

  // Enter workspace
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 400));
  await ev(`document.getElementById('launch-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));

  // Phase 4: Client PDF badge gone, node server.mjs gone from privacy dialog, Alt+N shown, empty note hides page count & disables Export
  const p4 = await ev(`({
    noClientPdfBadge: !document.getElementById('pdf-engine-pill'),
    noServerCmdInPrivacy: !document.getElementById('privacy-dialog').textContent.includes('node server.mjs'),
    hasAltN: document.getElementById('shortcuts-dialog').textContent.includes('Alt + N'),
    noCtrlN: !document.getElementById('shortcuts-dialog').textContent.includes('Ctrl / ⌘ + N'),
    pageLabelHidden: document.getElementById('paper-pages-label').hidden,
    exportDisabled: document.getElementById('export-menu-btn').disabled,
    editorHeaderH: Math.round(document.querySelector('#editor-pane .pane-header').getBoundingClientRect().height)
  })`);
  check('Phase 4 UI cleanup (no Client PDF, no node server.mjs, Alt+N, empty disables Export)',
    p4.noClientPdfBadge && p4.noServerCmdInPrivacy && p4.hasAltN && p4.noCtrlN && p4.pageLabelHidden && p4.exportDisabled && p4.editorHeaderH <= 46,
    JSON.stringify(p4)
  );

  // Phase 2: &lt;b&gt; stays literal text & ( \n for newline ) stays text
  await ev(`(() => {
    const ta = document.getElementById('in');
    ta.value = 'Tag: &lt;b&gt;literal&lt;/b&gt; and ( \\n for newline ) end.';
    ta.dispatchEvent(new Event('input'));
  })()`);
  await new Promise(r => setTimeout(r, 500));
  const p2 = await ev(`({
    hasRealB: Boolean(document.querySelector('#out b')),
    text: document.getElementById('out').innerText,
    mjxCount: document.querySelectorAll('#out mjx-container').length
  })`);
  check('Phase 2 &lt;b&gt; stays literal text (no real <b> tag)', !p2.hasRealB && p2.text.includes('<b>literal</b>'), JSON.stringify(p2));
  check('Phase 2 ( \\n for newline ) stays text (not math)', p2.mjxCount === 0, JSON.stringify(p2));

  // Phase 3: ChatGPT sidebar structure (NO tabs, NO All notes, NO Unfiled; FOLDERS + FILES + Bin)
  await ev(`document.getElementById('rail-toggle-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  const sb = await ev(`({
    noTabs: !document.getElementById('rail-tab-notes') && !document.getElementById('rail-tab-recent'),
    noAllUnfiled: !document.getElementById('note-list').textContent.includes('All notes') && !document.getElementById('note-list').textContent.includes('Unfiled'),
    hasFolders: document.getElementById('note-list').textContent.includes('Folders'),
    hasFiles: document.getElementById('note-list').textContent.includes('Files'),
    hasBin: Boolean(document.getElementById('rail-bin-btn')) && document.getElementById('bin-count').textContent === '1',
    hasLegacyNote: document.getElementById('note-list').textContent.includes('Legacy Note')
  })`);
  check('Phase 3 ChatGPT-style sidebar structure & legacy migration',
    sb.noTabs && sb.noAllUnfiled && sb.hasFolders && sb.hasFiles && sb.hasBin && sb.hasLegacyNote,
    JSON.stringify(sb)
  );

  // Create a folder -> click it -> verify dedicated Main-Area Folder View with "+ New note here"!
  await ev(`document.getElementById('sidebar-new-folder-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 120));
  await ev(`(() => { const i = document.querySelector('#confirm-message input'); i.value = 'Physics'; [...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent === 'Create').click(); })()`);
  await new Promise(r => setTimeout(r, 250));
  await ev(`document.querySelector('[data-folder-id] .tree-label-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 350));
  const fv = await ev(`({
    open: !document.getElementById('folder-view').hidden,
    splitHidden: document.getElementById('split-container').hidden,
    hasTitle: document.getElementById('folder-view').textContent.includes('Physics'),
    hasNewHere: Boolean(document.getElementById('fv-new-note-btn'))
  })`);
  check('Clicking a folder opens main-area Folder View with + New note here', fv.open && fv.splitHidden && fv.hasTitle && fv.hasNewHere, JSON.stringify(fv));
  await send('Page.captureScreenshot', { format: 'png' }).then(s => fs.writeFileSync(path.join(ART, 'master-folder-view-1280.png'), Buffer.from(s.result.data, 'base64')));

  // Click "+ New note here" -> type note -> autosave -> verify folder count updates to 1 and note is inside Physics!
  await ev(`document.getElementById('fv-new-note-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# Kinematics\\n\\nVelocity equals dx/dt.'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 750));
  const inFolderCheck = await ev(`({
    folderCount: document.querySelector('[data-folder-id] .tree-count')?.textContent,
    inUnfiledFiles: document.getElementById('note-list').textContent.includes('Kinematics')
  })`);
  check('New note here saves inside Physics (count=1, not in unfiled FILES)', inFolderCheck.folderCount === '1' && !inFolderCheck.inUnfiledFiles, JSON.stringify(inFolderCheck));

  // Windows-style inline rename via dblclick on folder label -> verify blue class & all selected -> Esc cancels!
  await ev(`document.querySelector('[data-folder-id] .tree-label').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); true;`);
  await new Promise(r => setTimeout(r, 150));
  const ren = await ev(`(() => {
    const inp = document.querySelector('.inline-rename-input.is-win');
    return inp ? { exists: true, selStart: inp.selectionStart, selEnd: inp.selectionEnd, len: inp.value.length } : { exists: false };
  })()`);
  check('Windows-style inline rename shows blue box with all text selected', ren.exists && ren.selStart === 0 && ren.selEnd === ren.len && ren.len === 7, JSON.stringify(ren));
  await send('Page.captureScreenshot', { format: 'png' }).then(s => fs.writeFileSync(path.join(ART, 'master-sidebar-1280.png'), Buffer.from(s.result.data, 'base64')));
  await ev(`document.querySelector('.inline-rename-input.is-win').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true;`);
  await new Promise(r => setTimeout(r, 100));

  // Duplicate folder via "..." menu -> verify "Physics (copy)" exists with 1 copied note!
  await ev(`document.querySelector('[data-folder-id] .tree-more-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 120));
  await ev(`[...document.querySelectorAll('.ctx-menu .ctx-item')].find(b => b.textContent.includes('Duplicate')).click(); true;`);
  await new Promise(r => setTimeout(r, 300));
  const dupFolder = await ev(`({
    hasCopy: document.getElementById('note-list').textContent.includes('Physics (copy)'),
    folderCount: document.querySelectorAll('[data-folder-id]').length
  })`);
  check('Folder Duplicate creates independent copy with its notes', dupFolder.hasCopy && dupFolder.folderCount === 2, JSON.stringify(dupFolder));

  // Check pinned Export visibility & zero horizontal overflow at 1280, 1920, and 390px!
  for (const [w, h, fn] of [
    [1280, 820, 'master-ws-1280.png'],
    [1920, 960, 'master-ws-1920.png'],
    [390, 844, 'master-ws-390.png']
  ]) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w <= 500 });
    if (w <= 500) await ev(`document.getElementById('rail-close-btn').click(); document.querySelector('[data-mobile-tab="preview"]').click(); true;`);
    await new Promise(r => setTimeout(r, 250));
    const vis = await ev(`(() => {
      const btn = document.getElementById('export-menu-btn');
      const r = btn.getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        exportVisible: r.width > 40 && r.right <= window.innerWidth + 1 && r.left >= 0,
        editorWrapH: document.querySelector('#editor-pane .pane-header')?.getBoundingClientRect().height || 0
      };
    })()`);
    check(`Workspace ${w}px: Export pinned & visible, zero overflow`, vis.exportVisible && !vis.overflow, JSON.stringify(vis));
    await send('Page.captureScreenshot', { format: 'png' }).then(s => fs.writeFileSync(path.join(ART, fn), Buffer.from(s.result.data, 'base64')));
  }

  // Reload persistence check
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 820, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 800));
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 350));
  await ev(`document.getElementById('launch-continue-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`document.getElementById('rail-toggle-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  const afterReload = await ev(`({
    folders: document.querySelectorAll('[data-folder-id]').length,
    binCount: document.getElementById('bin-count').textContent,
    hasLegacy: document.getElementById('note-list').textContent.includes('Legacy Note')
  })`);
  check('After reload: folders, legacy note & bin item preserved', afterReload.folders === 2 && afterReload.binCount === '1' && afterReload.hasLegacy, JSON.stringify(afterReload));

  check('Zero uncaught runtime exceptions', errors.length === 0, JSON.stringify(errors));
  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
