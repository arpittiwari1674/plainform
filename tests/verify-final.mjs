import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

import { CHROME_PATH, SHOTS_DIR } from './_env.mjs';

const ART = SHOTS_DIR;
const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-final-'));
const br = spawn(CHROME_PATH, [
  '--headless=new', '--remote-debugging-port=9491', `--user-data-dir=${udir}`,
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
  await wait('http://127.0.0.1:9491/json/version');
  const t = await (await fetch('http://127.0.0.1:9491/json/new?about:blank', { method: 'PUT' })).json();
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
  for (let i = 0; i < 40; i++) {
    if (await ev(`Boolean(window.MathJax && window.MathJax.tex2svgPromise)`)) break;
    await new Promise(r => setTimeout(r, 150));
  }
  await new Promise(r => setTimeout(r, 600));

  // 1. Current original landing page copy
  const land = await ev(`({
    hasStory: Boolean(document.getElementById('story-section')),
    hasClose: Boolean(document.querySelector('.cover-end')),
    h1: document.getElementById('hero-heading')?.innerText.replace(/\\s+/g,' ').trim(),
    lead: document.querySelector('.hero-lead')?.textContent.trim(),
    btn1: document.querySelector('[data-enter]:not([data-enter="sample"])')?.textContent.trim(),
    btn2: document.querySelector('[data-enter="sample"]')?.textContent.trim(),
    overflow: document.getElementById('cover').scrollWidth > window.innerWidth + 1
  })`);
  check('Current original landing page text & sections intact',
    land.hasStory && land.hasClose && land.h1 === 'Nothing lost. Everything refined.' &&
    land.lead === 'Turn copied AI responses into calm, organized documents — headings, tables, charts, images, and equations kept intact.' &&
    land.btn1 === 'Open workspace' && land.btn2 === 'Open with sample' && !land.overflow,
    JSON.stringify(land)
  );
  await send('Page.captureScreenshot', { format: 'png' }).then(s => fs.writeFileSync(path.join(ART, 'final-landing-1920.png'), Buffer.from(s.result.data, 'base64')));

  // 2. Entry with NO notes (desktop 1920px): NO popup, blank editor focused, sidebar CLOSED by default, NO file created yet!
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 400));
  const entry = await ev(`({
    noLauncher: !document.getElementById('workspace-launcher'),
    hasFolderPage: Boolean(document.getElementById('folder-view')) && document.getElementById('folder-view').hidden,
    railClosed: !document.getElementById('notes-rail').classList.contains('is-open'),
    editorVal: document.getElementById('in').value,
    editorFocused: document.activeElement?.id === 'in',
    noteCount: document.getElementById('note-count').textContent
  })`);
  check('Desktop Open workspace: no popup, blank editor focused, sidebar closed by default, 0 files created',
    entry.noLauncher && entry.hasFolderPage && entry.railClosed && entry.editorVal === '' && entry.editorFocused && entry.noteCount === '0',
    JSON.stringify(entry)
  );
  // Open sidebar for folder / note checks
  await ev(`document.getElementById('rail-toggle-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));

  // 3. Create 2 folders & test "+" on FILES heading and "+" on folder row
  await ev(`document.getElementById('sidebar-new-folder-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 100));
  await ev(`(() => { const i = document.querySelector('#confirm-message input'); i.value = 'Maths'; [...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent === 'Create').click(); })()`);
  await new Promise(r => setTimeout(r, 200));

  // Click "+" on Maths folder row -> type note -> autosave
  await ev(`document.querySelector('[data-folder-id] .tree-add-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# Calculus Notes\\n\\nDerivatives and integrals.'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 700));

  // Click "+" on FILES heading -> create unfiled notes (test newest-first ordering!)
  await ev(`document.getElementById('files-new-note-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# Older Unfiled\\n\\nFirst unfiled note.'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 700));

  await ev(`document.getElementById('files-new-note-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# Newer Unfiled\\n\\nMost recent note.'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 700));

  // Verify clicking Maths folder arrow collapses/expands its files right underneath (without opening folder page!)
  const expandedBefore = await ev(`document.getElementById('note-list').textContent.includes('Calculus Notes')`);
  await ev(`document.querySelector('[data-folder-id] .tree-chev').click(); true;`);
  await new Promise(r => setTimeout(r, 320));
  const afterCollapse = await ev(`document.getElementById('note-list').textContent.includes('Calculus Notes')`);
  await ev(`document.querySelector('[data-folder-id] .tree-chev').click(); true;`);
  await new Promise(r => setTimeout(r, 320));
  const afterExpand = await ev(`document.getElementById('note-list').textContent.includes('Calculus Notes')`);
  check('Clicking folder arrow toggles dropdown files inline (folder page stays hidden)',
    expandedBefore && !afterCollapse && afterExpand && await ev(`document.getElementById('folder-view').hidden`),
    JSON.stringify({ expandedBefore, afterCollapse, afterExpand })
  );

  // Verify newest-first order in FILES & open note highlighted
  const filesOrder = await ev(`(() => {
    const items = [...document.querySelectorAll('#note-list [data-note-id]')].map(el => ({ title: el.textContent.trim(), active: el.classList.contains('active') }));
    return items;
  })()`);
  check('FILES puts newest edited note first & highlights open note',
    filesOrder[1]?.title === 'Newer Unfiled' && filesOrder[1]?.active,
    JSON.stringify(filesOrder)
  );
  await send('Page.captureScreenshot', { format: 'png' }).then(s => fs.writeFileSync(path.join(ART, 'final-ws-1920.png'), Buffer.from(s.result.data, 'base64')));

  // Verify Recent tab & header Recent button
  await ev(`document.getElementById('ws-recent-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  const rc = await ev(`({
    recentVisible: !document.getElementById('recent-list').hidden,
    titles: [...document.querySelectorAll('#recent-list .rc-title')].map(el => el.textContent),
    folders: [...document.querySelectorAll('#recent-list .rc-folder')].map(el => el.textContent),
    firstActive: document.querySelector('#recent-list .rc-row')?.classList.contains('active')
  })`);
  check('Recent tab shows all notes newest first with folder name & active highlight',
    rc.recentVisible && rc.titles.length === 3 && rc.titles[0] === 'Newer Unfiled' && rc.folders.includes('Maths') && rc.firstActive,
    JSON.stringify(rc)
  );
  await send('Page.captureScreenshot', { format: 'png' }).then(s => fs.writeFileSync(path.join(ART, 'final-recent-1920.png'), Buffer.from(s.result.data, 'base64')));

  // Verify unsaved draft is saved when clicking Overview -> Open notes!
  await ev(`(() => {
    document.getElementById('files-new-note-btn').click();
  })()`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`(() => {
    const ta = document.getElementById('in');
    ta.value = '# Unsaved Draft Saved On Entry\\n\\nShould persist in sidebar.';
    ta.dispatchEvent(new Event('input'));
  })()`);
  await new Promise(r => setTimeout(r, 60)); // before autosave timer fires!
  await ev(`document.getElementById('overview-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 450));
  await ev(`document.getElementById('rail-toggle-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  const afterEntryDraft = await ev(`({
    editorBlank: document.getElementById('in').value === '',
    draftInSidebar: document.getElementById('note-list').textContent.includes('Unsaved Draft Saved On Entry')
  })`);
  check('Open workspace saves unsaved draft into sidebar before opening blank note',
    afterEntryDraft.editorBlank && afterEntryDraft.draftInSidebar,
    JSON.stringify(afterEntryDraft)
  );

  // Verify Export visible & zero overflow at 1920px and 390px (sidebar closed by default on phone!)
  const exp1920 = await ev(`(() => { const r = document.getElementById('export-menu-btn').getBoundingClientRect(); return { ok: r.width > 40 && r.right <= window.innerWidth + 1, ov: document.documentElement.scrollWidth > window.innerWidth + 1 }; })()`);
  check('Export button unclipped & zero overflow at 1920px', exp1920.ok && !exp1920.ov, JSON.stringify(exp1920));

  // Verify many notes (add 10 more -> 14 total) + Recent search + zero page overflow
  for (let i = 1; i <= 10; i++) {
    await ev(`document.getElementById('files-new-note-btn').click(); true;`);
    await new Promise(r => setTimeout(r, 100));
    await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# Note ${i}\\n\\nBody text for note ${i}.'; ta.dispatchEvent(new Event('input')); })()`);
    await new Promise(r => setTimeout(r, 650));
  }
  await ev(`document.getElementById('ws-recent-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  const manyCheck = await ev(`(() => {
    const total = document.querySelectorAll('#recent-list .rc-row').length;
    const search = document.getElementById('note-search');
    search.value = 'Calculus';
    search.dispatchEvent(new Event('input'));
    const filtered = document.querySelectorAll('#recent-list .rc-row').length;
    const firstTitle = document.querySelector('#recent-list .rc-title')?.textContent;
    search.value = '';
    search.dispatchEvent(new Event('input'));
    const ov = document.documentElement.scrollWidth > window.innerWidth + 1;
    return { total, filtered, firstTitle, ov };
  })()`);
  check('Many notes (14 total): Recent lists all, search filters cleanly, zero overflow',
    manyCheck.total >= 14 && manyCheck.filtered === 1 && manyCheck.firstTitle === 'Calculus Notes' && !manyCheck.ov,
    JSON.stringify(manyCheck)
  );

  // Phone 390px reload -> sidebar closed by default, Export unclipped, folders persist!
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 700));
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 400));
  const phone = await ev(`({
    railClosed: !document.getElementById('notes-rail').classList.contains('is-open'),
    editorBlank: document.getElementById('in').value === '',
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
    hasMathsAfterReload: document.getElementById('note-list').textContent.includes('Maths'),
    mathsExpandedAfterReload: document.getElementById('note-list').textContent.includes('Calculus Notes')
  })`);
  check('Phone 390px reload: sidebar closed by default, folders & open state persisted, zero overflow',
    phone.railClosed && phone.editorBlank && !phone.overflow && phone.hasMathsAfterReload && phone.mathsExpandedAfterReload,
    JSON.stringify(phone)
  );
  await ev(`document.querySelector('[data-mobile-tab="preview"]').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  const exp390 = await ev(`(() => { const r = document.getElementById('export-menu-btn').getBoundingClientRect(); return { ok: r.width > 40 && r.right <= window.innerWidth + 1, ov: document.documentElement.scrollWidth > window.innerWidth + 1 }; })()`);
  check('Phone 390px: Export button unclipped & zero overflow', exp390.ok && !exp390.ov, JSON.stringify(exp390));
  await send('Page.captureScreenshot', { format: 'png' }).then(s => fs.writeFileSync(path.join(ART, 'final-phone-390.png'), Buffer.from(s.result.data, 'base64')));

  check('Zero uncaught runtime exceptions', errors.length === 0, JSON.stringify(errors));
  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
