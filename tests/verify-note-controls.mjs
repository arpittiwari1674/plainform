/* ============================================================================
   E2E Test Matrix for New note (#ws-new-btn), Delete (#ws-delete-btn),
   Recent (#ws-recent-btn), Save (#ws-save-btn), Duplicate note, Autosave,
   and Recovery Bin across all 5 states + full page reload persistence!
   ============================================================================ */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const OUT_DIR = path.join(import.meta.dirname, 'out');
fs.mkdirSync(OUT_DIR, { recursive: true });
const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-nc-'));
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

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${detail ? ` (${detail})` : ''}`);
};

try {
  await wait('http://127.0.0.1:4173/api/health');
  await wait('http://127.0.0.1:9483/json/version');
  const t = await (await fetch('http://127.0.0.1:9483/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let seq = 0; const p = new Map();
  const errs = [];
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails?.text || 'exc');
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errs.push(m.params.args.map(a => a.value ?? a.description).join(' '));
    }
  });
  const send = (m, pa = {}) => new Promise(r => { const id = ++seq; p.set(id, r); ws.send(JSON.stringify({ id, method: m, params: pa })); });
  const ev = expr => send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }).then(r => {
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result?.result?.value;
  });
  const shot = async file => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT_DIR, file), Buffer.from(s.result.data, 'base64'));
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  const openWorkspace = async () => {
    await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
    await new Promise(r => setTimeout(r, 900));
    await ev(`document.getElementById('intro-veil')?.click(); true;`);
    await new Promise(r => setTimeout(r, 250));
    await ev(`document.getElementById('enter-top').click(); true;`);
    await new Promise(r => setTimeout(r, 400));
  };

  // --- STATE 1: EMPTY NOTE ---
  await openWorkspace();
  const s1 = await ev(`({
    launcherOpen: !document.getElementById('workspace-launcher').hidden,
    emptyText: document.getElementById('launcher-empty').textContent.trim(),
    emptyVisible: !document.getElementById('launcher-empty').hidden,
    delDisabled: document.getElementById('ws-delete-btn').disabled,
    delTitle: document.getElementById('ws-delete-btn').title,
    binHidden: document.getElementById('launch-bin-btn').hidden,
    saveText: document.getElementById('ws-save-label').textContent
  })`);
  check('Empty note: Delete is disabled with tooltip', s1.delDisabled && /empty/i.test(s1.delTitle), s1.delTitle);
  check('Empty note: Recent says "No saved notes yet."', s1.emptyVisible && /No saved notes yet/i.test(s1.emptyText), s1.emptyText);
  check('Empty note: Recovery Bin link hidden when empty', s1.binHidden);
  await ev(`document.getElementById('launch-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  const toastNew = await ev(`document.querySelector('#toast-region .toast')?.textContent || ''`);
  check('Empty note: New note shows "New note ready" & focuses editor', toastNew.includes('New note ready') && await ev(`document.activeElement.id === 'in'`), toastNew);

  // --- STATE 2: TYPED TEXT (unsaved immediate + autosave into Recent without pressing Save!) ---
  await ev(`(() => {
    const ta = document.getElementById('in');
    ta.value = '# First Typed Note\\n\\nHello autosave world.';
    ta.dispatchEvent(new Event('input'));
  })()`);
  const s2Immediate = await ev(`({
    saveLabel: document.getElementById('ws-save-label').textContent,
    delDisabled: document.getElementById('ws-delete-btn').disabled
  })`);
  check('Typed text: Save shows Unsaved immediately & Delete enabled', s2Immediate.saveLabel === 'Unsaved' && !s2Immediate.delDisabled, JSON.stringify(s2Immediate));

  // Click New note immediately (before 450ms autosave) -> must prompt Cancel / Discard / Save first!
  await ev(`document.getElementById('ws-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  const promptBtns = await ev(`[...document.querySelectorAll('#confirm-actions button')].map(b => b.textContent.trim())`);
  check('Typed text (unsaved): New note asks Cancel / Discard / Save first', promptBtns.join('|') === 'Cancel|Discard|Save first', promptBtns.join('|'));
  await ev(`[...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent === 'Cancel').click(); true;`);

  // Wait for autosave (never pressing Save!) and edit again to verify NO duplicate!
  await new Promise(r => setTimeout(r, 800));
  const s2Auto = await ev(`({
    saveLabel: document.getElementById('ws-save-label').textContent,
    noteCount: document.getElementById('note-count').textContent
  })`);
  check('Typed text: Autosaves into Recent without pressing Save (1 entry)', s2Auto.saveLabel === 'Saved' && s2Auto.noteCount === '1', JSON.stringify(s2Auto));
  await ev(`(() => {
    const ta = document.getElementById('in');
    ta.value = '# First Typed Note\\n\\nUpdated text in same note.';
    ta.dispatchEvent(new Event('input'));
  })()`);
  await new Promise(r => setTimeout(r, 800));
  const s2NoDup = await ev(`document.getElementById('note-count').textContent`);
  check('Typed text: Editing updates same entry (no duplicate)', s2NoDup === '1', `count=${s2NoDup}`);

  // --- STATE 3: IMAGES ONLY ---
  // Start fresh blank note, attach a tiny PNG via DataTransfer onto #editor-pane
  await ev(`document.getElementById('ws-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`(async () => {
    const b64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const bin = atob(b64); const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const file = new File([arr], 'pixel.png', { type: 'image/png' });
    const dt = new DataTransfer(); dt.items.add(file);
    document.getElementById('editor-pane').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    await new Promise(r => setTimeout(r, 250));
    // Strip the markdown image syntax so ONLY the attached image asset remains!
    document.getElementById('in').value = '';
    document.getElementById('in').dispatchEvent(new Event('input'));
    await new Promise(r => setTimeout(r, 750));
    return true;
  })()`);
  const s3 = await ev(`({
    assets: document.querySelectorAll('#asset-list .asset-chip').length,
    delDisabled: document.getElementById('ws-delete-btn').disabled,
    noteCount: document.getElementById('note-count').textContent
  })`);
  check('Image-only note: Delete enabled & autosaved to Recent', s3.assets === 1 && !s3.delDisabled && s3.noteCount === '2', JSON.stringify(s3));

  // Delete image-only note -> moves to Recovery Bin -> Undo restores it!
  await ev(`document.getElementById('ws-delete-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`[...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent.includes('Move to Bin')).click(); true;`);
  await new Promise(r => setTimeout(r, 350));
  const s3Del = await ev(`({
    notes: document.getElementById('note-count').textContent,
    bin: document.getElementById('bin-count').textContent,
    delDisabled: document.getElementById('ws-delete-btn').disabled
  })`);
  check('Image-only note: Deleted to Bin & editor empty/Delete disabled', s3Del.notes === '1' && s3Del.bin === '1' && s3Del.delDisabled, JSON.stringify(s3Del));

  // Undo toast restores the image-only note!
  await ev(`[...document.querySelectorAll('#toast-region .toast-action')].find(b => b.textContent === 'Undo')?.click(); true;`);
  await new Promise(r => setTimeout(r, 400));
  const s3Undo = await ev(`({
    notes: document.getElementById('note-count').textContent,
    bin: document.getElementById('bin-count').textContent,
    assets: document.querySelectorAll('#asset-list .asset-chip').length
  })`);
  check('Image-only note: Undo restores note & image', s3Undo.notes === '2' && s3Undo.bin === '0' && s3Undo.assets === 1, JSON.stringify(s3Undo));

  // --- STATE 4: SAVED NOTE + DUPLICATE + RECENT SEARCH ---
  await ev(`document.getElementById('ws-recent-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 300));
  await shot('note-controls-recent-hub.png');
  const s4Search = await ev(`(() => {
    const inp = document.getElementById('launcher-search');
    inp.value = 'First Typed';
    inp.dispatchEvent(new Event('input'));
    const cnt = document.querySelectorAll('#launcher-recent-list li').length;
    inp.value = '';
    inp.dispatchEvent(new Event('input'));
    return { filteredCount: cnt, totalCount: document.querySelectorAll('#launcher-recent-list li').length };
  })()`);
  check('Recent search filters saved notes accurately', s4Search.filteredCount === 1 && s4Search.totalCount === 2, JSON.stringify(s4Search));

  // Duplicate current note via Launch Hub
  await ev(`document.getElementById('launch-duplicate-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 400));
  const s4Dup = await ev(`({
    title: document.getElementById('doc-name').value,
    noteCount: document.getElementById('note-count').textContent
  })`);
  check('Duplicate note creates a separate (copy) entry', /\(copy\)/.test(s4Dup.title) && s4Dup.noteCount === '3', JSON.stringify(s4Dup));

  // --- STATE 5: EDITED SAVED NOTE + RELOAD PERSISTENCE ---
  await ev(`
    document.getElementById('doc-name').value = 'Edited Saved Note';
    document.getElementById('doc-name').dispatchEvent(new Event('input'));
    document.getElementById('in').value = '# Edited Saved Note\\n\\nPersisted across reload!';
    document.getElementById('in').dispatchEvent(new Event('input'));
    document.getElementById('ws-save-btn').click();
    true;
  `);
  await new Promise(r => setTimeout(r, 400));

  // Move one note to Bin before reload to confirm Bin link shows after reload too!
  await ev(`document.getElementById('ws-recent-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`[...document.querySelectorAll('#launcher-recent-list button')].find(b => b.textContent.includes('First Typed')).click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  await ev(`document.getElementById('ws-delete-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`[...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent.includes('Move to Bin')).click(); true;`);
  await new Promise(r => setTimeout(r, 350));

  // FULL PAGE RELOAD!
  await openWorkspace();
  const sReload = await ev(`({
    recentTitles: [...document.querySelectorAll('#launcher-recent-list .launcher-recent-title')].map(el => el.textContent),
    binVisible: !document.getElementById('launch-bin-btn').hidden,
    binCount: document.getElementById('launch-bin-count').textContent
  })`);
  check('After reload: Edited note persisted & deleted note in Bin', sReload.recentTitles.includes('Edited Saved Note') && sReload.binVisible && sReload.binCount === '1', JSON.stringify(sReload));
  await shot('note-controls-after-reload.png');

  check('Zero runtime/console errors', errs.length === 0, errs.join('; '));
  const failed = results.filter(r => !r.ok).length;
  console.log(`\nSummary: ${results.length - failed}/${results.length} passed.`);
  if (failed) process.exitCode = 1;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
