import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ART = 'C:\\Users\\DR ARUN\\.gemini\\antigravity\\brain\\1165f9ea-98ff-4802-b8ed-c466cfb36d7c';
const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-hier-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9493', `--user-data-dir=${udir}`,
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
  await wait('http://127.0.0.1:9493/json/version');
  const t = await (await fetch('http://127.0.0.1:9493/json/new?about:blank', { method: 'PUT' })).json();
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
  const shot = async file => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(ART, file), Buffer.from(s.result.data, 'base64'));
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 700));
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 400));

  // Create 2 root folders: "Probability" and "Physics"
  const createFolder = async name => {
    await ev(`document.getElementById('sidebar-new-folder-btn').click(); true;`);
    await new Promise(r => setTimeout(r, 100));
    await ev(`(() => { const i = document.querySelector('#confirm-message input'); i.value = ${JSON.stringify(name)}; [...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent === 'Create').click(); })()`);
    await new Promise(r => setTimeout(r, 180));
  };
  await createFolder('Probability');
  await createFolder('Physics');

  // Create subfolder "Distributions" inside "Probability" via its "..." menu
  await ev(`(() => {
    const probRow = [...document.querySelectorAll('.tree-folder')].find(r => r.textContent.includes('Probability'));
    probRow.querySelector('.tree-more-btn').click();
  })()`);
  await new Promise(r => setTimeout(r, 120));
  await ev(`[...document.querySelectorAll('.ctx-menu .ctx-item')].find(b => b.textContent.includes('New subfolder')).click(); true;`);
  await new Promise(r => setTimeout(r, 100));
  await ev(`(() => { const i = document.querySelector('#confirm-message input'); i.value = 'Distributions'; [...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent === 'Create').click(); })()`);
  await new Promise(r => setTimeout(r, 200));

  // Add 10 files to "Probability" via its "+" button
  for (let i = 0; i < 10; i++) {
    await ev(`(() => {
      const probRow = [...document.querySelectorAll('.tree-folder')].find(r => r.textContent.includes('Probability'));
      probRow.querySelector('.tree-add-btn').click();
    })()`);
    await new Promise(r => setTimeout(r, 90));
  }

  // Add 1 file to subfolder "Distributions" and give it a very long name to verify truncation + subfolder indent!
  await ev(`(() => {
    const subRow = [...document.querySelectorAll('.tree-folder')].find(r => r.textContent.includes('Distributions'));
    subRow.querySelector('.tree-add-btn').click();
  })()`);
  await new Promise(r => setTimeout(r, 120));
  await ev(`(() => {
    const ta = document.getElementById('in');
    ta.value = '# Very Long Study Note About Conditional Probability Distributions And Expectation Theorems';
    ta.dispatchEvent(new Event('input'));
  })()`);
  await new Promise(r => setTimeout(r, 600));

  // Add 5 files to FILES via its "+" button
  for (let i = 0; i < 5; i++) {
    await ev(`document.getElementById('files-new-note-btn').click(); true;`);
    await new Promise(r => setTimeout(r, 90));
  }

  // Wait for final draft save
  await new Promise(r => setTimeout(r, 500));

  const metrics = await ev(`(() => {
    const probRow = [...document.querySelectorAll('.tree-folder')].find(r => r.textContent.includes('Probability'));
    const subRow = [...document.querySelectorAll('.tree-folder')].find(r => r.textContent.includes('Distributions'));
    const probBranch = probRow.nextElementSibling;
    const probFile = [...probBranch.children].find(el => el.classList.contains('note-item'));
    const subBranch = subRow.nextElementSibling;
    const subFile = [...subBranch.children].find(el => el.classList.contains('note-item'));
    const unfiled = document.querySelector('#note-list .note-item.is-unfiled');
    const filesLbl = [...document.querySelectorAll('.cgpt-sec-toggle')].find(el => el.textContent.trim() === 'Files');
    const noteList = document.getElementById('note-list');
    const titles = [...document.querySelectorAll('#note-list .note-title')].map(el => el.textContent);
    const active = document.querySelector('#note-list .note-item.active');
    const activeTitle = active?.querySelector('.note-title')?.textContent;
    const activeBarBg = active ? getComputedStyle(active, '::before').backgroundColor : '';
    const probName = probRow.querySelector('.tree-label');
    const probIco = probRow.querySelector('.tree-ico');
    const probFileLabel = probFile.querySelector('.tree-label');
    const probFileIco = probFile.querySelector('.tree-ico');
    const subFileLabel = subFile.querySelector('.tree-label');
    const subName = subRow.querySelector('.tree-label');
    const longTrunc = subFileLabel.scrollWidth > subFileLabel.clientWidth && getComputedStyle(subFileLabel).textOverflow === 'ellipsis';
    const actRect = active.getBoundingClientRect();
    const trashRect = active.querySelector('.tree-del-btn').getBoundingClientRect();
    return {
      totalNotes: document.getElementById('note-count').textContent,
      probCount: probRow.querySelector('.tree-count').textContent,
      hasUntitled10: titles.includes('Untitled 10'),
      uniqueTitles: new Set(titles).size === titles.length,
      activeTitle,
      editorFocused: document.activeElement?.id === 'in',
      folderNameLeft: Math.round(probName.getBoundingClientRect().left),
      probFileLabelLeft: Math.round(probFileLabel.getBoundingClientRect().left),
      subNameLeft: Math.round(subName.getBoundingClientRect().left),
      subFileLabelLeft: Math.round(subFileLabel.getBoundingClientRect().left),
      indentDiffRoot: Math.round(probFileLabel.getBoundingClientRect().left - probName.getBoundingClientRect().left),
      subfolderStep: Math.round(subName.getBoundingClientRect().left - probName.getBoundingClientRect().left),
      indentDiffSub: Math.round(subFileLabel.getBoundingClientRect().left - subName.getBoundingClientRect().left),
      unfiledLeft: Math.round(unfiled.querySelector('.tree-ico').getBoundingClientRect().left),
      filesHeadingLeft: Math.round(filesLbl.getBoundingClientRect().left),
      folderWeight: getComputedStyle(probName).fontWeight,
      folderColor: getComputedStyle(probName).color,
      folderIcoColor: getComputedStyle(probIco).color,
      fileColor: getComputedStyle(probFileLabel).color,
      fileIcoColor: getComputedStyle(probFileIco).color,
      activeBarBg,
      hasGuideLine: probBranch.classList.contains('tree-children') && getComputedStyle(probBranch, '::before').width === '1px',
      longTrunc,
      scrolls: noteList.scrollHeight > noteList.clientHeight,
      trashInsideRow: trashRect.right <= actRect.right + 1 && trashRect.width > 0
    };
  })()`);

  check('Created 10 in Probability + 1 in Distributions + 5 in FILES = 16 unique notes',
    metrics.totalNotes === '16' && metrics.probCount === '11' && metrics.hasUntitled10 && metrics.uniqueTitles,
    JSON.stringify({ totalNotes: metrics.totalNotes, probCount: metrics.probCount, hasUntitled10: metrics.hasUntitled10, uniqueTitles: metrics.uniqueTitles })
  );
  check('Hierarchy: file indented 24px past folder name, subfolder +16px',
    Math.abs(metrics.indentDiffRoot - 24) <= 1 && Math.abs(metrics.subfolderStep - 16) <= 1 && Math.abs(metrics.indentDiffSub - 24) <= 1,
    JSON.stringify({ indentDiffRoot: metrics.indentDiffRoot, subfolderStep: metrics.subfolderStep, indentDiffSub: metrics.indentDiffSub })
  );
  check('Guide line present under open folder & unfiled aligns under FILES',
    metrics.hasGuideLine && Math.abs(metrics.unfiledLeft - (metrics.filesHeadingLeft + 4)) <= 6,
    JSON.stringify({ hasGuideLine: metrics.hasGuideLine, unfiledLeft: metrics.unfiledLeft, filesHeadingLeft: metrics.filesHeadingLeft })
  );
  check('Contrast: semi-bold bright folder + gold icon, softer readable file + grey icon, gold active bar',
    Number(metrics.folderWeight) >= 600 &&
    metrics.folderColor === 'rgb(242, 240, 235)' &&
    metrics.folderIcoColor === 'rgb(198, 168, 107)' &&
    metrics.fileColor === 'rgb(200, 196, 188)' &&
    metrics.fileIcoColor === 'rgb(138, 134, 128)' &&
    metrics.activeBarBg === 'rgb(198, 168, 107)',
    JSON.stringify({ fw: metrics.folderWeight, fc: metrics.folderColor, fi: metrics.folderIcoColor, nc: metrics.fileColor, ni: metrics.fileIcoColor, bar: metrics.activeBarBg })
  );
  check('Long name truncates, sidebar scrolls, new file focused, row buttons fit',
    metrics.longTrunc && metrics.scrolls && metrics.editorFocused && metrics.trashInsideRow,
    JSON.stringify({ longTrunc: metrics.longTrunc, scrolls: metrics.scrolls, editorFocused: metrics.editorFocused, trashInsideRow: metrics.trashInsideRow })
  );

  await shot('hier-1920.png');

  // Reload and confirm all 16 files persist!
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 700));
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 450));
  const afterReload = await ev(`({
    total: document.getElementById('note-count').textContent,
    folders: [...document.querySelectorAll('.tree-folder .tree-label')].map(el => el.textContent),
    probCount: [...document.querySelectorAll('.tree-folder')].find(r => r.textContent.includes('Probability'))?.querySelector('.tree-count')?.textContent
  })`);
  check('All 16 files (10+1 in folders, 5 in FILES) persist after reload',
    afterReload.total === '16' && afterReload.probCount === '11' && afterReload.folders.includes('Probability') && afterReload.folders.includes('Distributions'),
    JSON.stringify(afterReload)
  );

  // Mobile 390px screenshot with sidebar open
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await new Promise(r => setTimeout(r, 250));
  await ev(`if (!document.getElementById('notes-rail').classList.contains('is-open')) document.getElementById('rail-toggle-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 300));
  const ov390 = await ev(`document.documentElement.scrollWidth > window.innerWidth + 1`);
  check('Mobile 390px sidebar open has zero horizontal overflow', !ov390);
  await shot('hier-390.png');

  check('Zero runtime exceptions', errors.length === 0, JSON.stringify(errors));
  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
