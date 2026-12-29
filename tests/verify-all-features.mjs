import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ART_DIR = 'C:\\Users\\DR ARUN\\.gemini\\antigravity\\brain\\1165f9ea-98ff-4802-b8ed-c466cfb36d7c';
const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-vall-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9487', `--user-data-dir=${udir}`,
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
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log('PASS:', name, detail); }
  else { failed++; console.log('FAIL:', name, detail); }
}

const errors = [];

try {
  await wait('http://127.0.0.1:4173/api/health');
  await wait('http://127.0.0.1:9487/json/version');
  const t = await (await fetch('http://127.0.0.1:9487/json/new?about:blank', { method: 'PUT' })).json();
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

  // Seed legacy IDB v2 database with 1 old note + 1 bin item BEFORE loading the app!
  await send('Page.navigate', { url: 'http://127.0.0.1:4173/favicon.svg' });
  await new Promise(r => setTimeout(r, 300));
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
      tx.objectStore('notes').put({ id: 'legacy_1', title: 'Old Saved Name', source: '# Different Body Heading\\n\\nLegacy content here.', createdAt: 1000, updatedAt: Date.now() - 3600000 });
      tx.objectStore('trash').put({ id: 'legacy_bin', title: 'Old Bin Note', source: 'Bin text', createdAt: 1000, updatedAt: 1000, deletedAt: Date.now() - 120000 });
      tx.oncomplete = () => { db.close(); res(true); };
      tx.onerror = () => rej(tx.error);
    };
  })`);

  // Load app at 1280px (Hero)
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 820, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 900));
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  for (let i = 0; i < 40; i++) {
    if (await ev(`Boolean(window.MathJax && window.MathJax.tex2svgPromise)`)) break;
    await new Promise(r => setTimeout(r, 200));
  }
  await new Promise(r => setTimeout(r, 1200));

  // HERO COPY & CONTRAST CHECK
  const hero = await ev(`(() => {
    const parseRgb = s => { const m = s.match(/\\d+(\\.\\d+)?/g); return m ? m.slice(0,3).map(Number) : [0,0,0]; };
    const lum = ([r,g,b]) => [r,g,b].map(v => { v/=255; return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055,2.4); }).reduce((a,v,i)=>a+v*[0.2126,0.7152,0.0722][i],0);
    const cr = (c1, c2) => { const l1=lum(parseRgb(c1)), l2=lum(parseRgb(c2)); return +((Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05)).toFixed(2); };
    const phase = document.querySelector('#t-phases span:not(.on)');
    const rawHead = document.querySelector('.t-raw .t-head');
    const tokDim = document.querySelector('.tok-dim');
    return {
      eyebrow: document.querySelector('.hero-eyebrow')?.textContent.trim(),
      h1: document.querySelector('#hero-heading')?.textContent.replace(/\\s+/g,' ').trim(),
      lead: document.querySelector('.hero-lead')?.textContent.trim(),
      btn1: document.querySelector('[data-enter]:not([data-enter="sample"])')?.textContent.trim(),
      btn2: document.querySelector('[data-enter="sample"]')?.textContent.trim(),
      note: document.querySelector('.hero-note')?.textContent.trim(),
      hasKicker: Boolean(document.querySelector('.t-doc-kicker')),
      docP: document.querySelector('.t-doc p')?.textContent.trim(),
      crPhase: cr(getComputedStyle(phase).color, 'rgb(11, 11, 13)'),
      crRawHead: cr(getComputedStyle(rawHead).color, 'rgb(16, 16, 19)'),
      crTokDim: cr(getComputedStyle(tokDim).color, 'rgb(16, 16, 19)'),
      frameCols: getComputedStyle(document.getElementById('transform-frame')).gridTemplateColumns
    };
  })()`);
  check('Hero eyebrow/headline/subtext/buttons/note match spec',
    hero.eyebrow === 'From AI chat to document' &&
    hero.h1 === 'Paste messy text. Get a clean document.' &&
    hero.btn1 === 'Open workspace' &&
    hero.btn2 === 'Try a sample' &&
    hero.note === 'No account needed. Your notes stay in your browser.',
    JSON.stringify(hero)
  );
  check('Demo card removes Analysis kicker & uses updated lead text', !hero.hasKicker && hero.docP === 'The area under this curve is:', hero.docP);
  check('Hero faint text meets WCAG AA (>= 4.5:1)', hero.crPhase >= 4.5 && hero.crRawHead >= 4.5 && hero.crTokDim >= 4.5, JSON.stringify({ crPhase: hero.crPhase, crRawHead: hero.crRawHead, crTokDim: hero.crTokDim }));
  check('Demo card is side-by-side at 1280px', hero.frameCols.split(' ').length === 2, hero.frameCols);

  // Capture hero-after screenshots at 1280, 1920, 768, 390
  for (const [w, h, fname] of [
    [1280, 820, 'hero-after-1280.png'],
    [1920, 960, 'hero-after-1920.png'],
    [768, 1024, 'hero-after-768.png'],
    [390, 844, 'hero-after-390.png']
  ]) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w <= 500 });
    await new Promise(r => setTimeout(r, 250));
    const ov = await ev(`document.getElementById('cover').scrollWidth > window.innerWidth + 1`);
    check(`Hero has zero horizontal overflow at ${w}px`, !ov);
    const sc = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(ART_DIR, fname), Buffer.from(sc.result.data, 'base64'));
  }

  // Test Hero "Open workspace" button & IDB v2 -> v3 migration!
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1000, deviceScaleFactor: 1, mobile: false });
  await new Promise(r => setTimeout(r, 200));
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 400));
  await ev(`document.getElementById('launch-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  await ev(`document.getElementById('rail-toggle-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 300));

  const migrated = await ev(`({
    dbStores: indexedDB.databases ? 'check' : 'n/a',
    noteText: document.getElementById('note-list').textContent,
    noteCount: document.getElementById('note-count').textContent,
    binCount: document.getElementById('bin-count').textContent,
    viewLayout: document.getElementById('ws-body').dataset.mobileView
  })`);
  check('IDB v2 -> v3 upgrade keeps old note & bin item', migrated.noteText.includes('Old Saved Name') && migrated.binCount === '1', JSON.stringify(migrated));
  check('Desktop defaults to Both view', migrated.viewLayout === 'both', migrated.viewLayout);

  // Open old note, edit body -> old name MUST stay locked!
  await ev(`[...document.querySelectorAll('#note-list .note-open')].find(b => b.textContent.includes('Old Saved Name')).click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# Completely New Heading\\n\\nEdited body'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 300));
  check('Old note keeps its locked name after editing heading', await ev(`document.getElementById('doc-name').value === 'Old Saved Name'`));

  // New note auto-tracks first heading until renamed via dblclick
  await ev(`document.getElementById('ws-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  await ev(`[...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent === 'Discard')?.click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# Auto Title Alpha\\n\\nSome body text.'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 150));
  check('New note name auto-follows first heading', await ev(`document.getElementById('doc-name').value === 'Auto Title Alpha'`));

  // Double-click top title -> rename -> Enter -> locks!
  await ev(`(() => {
    const dn = document.getElementById('doc-name');
    dn.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    dn.value = 'My Custom File';
    dn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  })()`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# Changed Heading Inside\\n\\nBody text stays.'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 200));
  check('Renamed file stays locked & does not change body heading', await ev(`document.getElementById('doc-name').value === 'My Custom File' && document.getElementById('in').value.startsWith('# Changed Heading Inside')`));

  // Test Edit & Preview full-width modes at 1920px
  await ev(`document.querySelector('[data-mobile-tab="edit"]').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  const editW = await ev(`Math.round(document.getElementById('editor-pane').getBoundingClientRect().width)`);
  check('Edit mode uses full width on desktop', editW >= 1500, `width=${editW}`);
  await ev(`document.querySelector('[data-mobile-tab="preview"]').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  const prevW = await ev(`Math.round(document.getElementById('preview-pane').getBoundingClientRect().width)`);
  check('Preview mode uses full width on desktop', prevW >= 1500, `width=${prevW}`);
  await ev(`document.querySelector('[data-mobile-tab="both"]').click(); true;`);
  await new Promise(r => setTimeout(r, 200));

  // Test 3-level folder creation via UI
  await ev(`document.getElementById('new-folder-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 100));
  await ev(`(() => { const i = document.querySelector('#confirm-message input'); i.value = 'Semester 4'; [...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent === 'Create').click(); })()`);
  await new Promise(r => setTimeout(r, 200));
  // Screenshot workspace with explorer folder tree at 1920px
  const wsShot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ART_DIR, 'workspace-explorer-1920.png'), Buffer.from(wsShot.result.data, 'base64'));

  // Test Recent tab with larger rows
  await ev(`document.getElementById('rail-tab-recent').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  const rcInfo = await ev(`({
    cards: document.querySelectorAll('#recent-list .rc-row').length,
    hasSnippet: Boolean(document.querySelector('#recent-list .rc-preview')?.textContent.trim()),
    hasFolder: Boolean(document.querySelector('#recent-list .rc-folder')?.textContent.trim()),
    rowH: Math.round(document.querySelector('#recent-list .rc-row')?.getBoundingClientRect().height || 0)
  })`);
  check('Recent tab shows larger padded cards with snippet & folder', rcInfo.cards >= 2 && rcInfo.hasSnippet && rcInfo.hasFolder && rcInfo.rowH >= 68, JSON.stringify(rcInfo));
  const rcShot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ART_DIR, 'workspace-recent-1920.png'), Buffer.from(rcShot.result.data, 'base64'));

  // Switch back to Files tab for reload persistence test
  await ev(`document.getElementById('rail-tab-notes').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`(() => { localStorage.removeItem('plainform.prefs.v2'); })()`);

  // Reload at 390px phone width -> default view MUST be 'edit', zero horizontal overflow!
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 800));
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 350));
  await ev(`document.getElementById('launch-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  const phoneCheck = await ev(`({
    view: document.getElementById('ws-body').dataset.mobileView,
    overflow: document.documentElement.scrollWidth > window.innerWidth + 1
  })`);
  check('Phone (390px) defaults to Edit view with zero overflow', phoneCheck.view === 'edit' && !phoneCheck.overflow, JSON.stringify(phoneCheck));
  const phShot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ART_DIR, 'workspace-phone-390.png'), Buffer.from(phShot.result.data, 'base64'));

  check('Zero uncaught runtime exceptions', errors.length === 0, JSON.stringify(errors));
  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
