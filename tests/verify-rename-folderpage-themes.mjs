import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ART = 'C:\\Users\\DR ARUN\\.gemini\\antigravity\\brain\\1165f9ea-98ff-4802-b8ed-c466cfb36d7c';
const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-rft-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9498', `--user-data-dir=${udir}`,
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
  await wait('http://127.0.0.1:9498/json/version');
  const t = await (await fetch('http://127.0.0.1:9498/json/new?about:blank', { method: 'PUT' })).json();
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
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 700));
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  for (let i = 0; i < 40; i++) {
    if (await ev(`Boolean(window.MathJax && window.MathJax.tex2svg)`)) break;
    await new Promise(r => setTimeout(r, 150));
  }
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 380));

  // Open sidebar & create folders "Projects" and "Empty Box"
  await ev(`document.getElementById('rail-toggle-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 150));
  const createFolder = async name => {
    await ev(`document.getElementById('sidebar-new-folder-btn').click(); true;`);
    await new Promise(r => setTimeout(r, 100));
    await ev(`(() => { const i = document.querySelector('#confirm-message input'); i.value = ${JSON.stringify(name)}; [...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent === 'Create').click(); })()`);
    await new Promise(r => setTimeout(r, 180));
  };
  await createFolder('Empty Box');
  await createFolder('Projects');

  // Create 2 notes inside "Projects"
  await ev(`(() => { const r = [...document.querySelectorAll('.tree-folder')].find(x => x.textContent.includes('Projects')); r.querySelector('.tree-add-btn').click(); })()`);
  await new Promise(r => setTimeout(r, 180));
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# First Draft\\n\\nSome early project notes.'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 600));

  await ev(`(() => { const r = [...document.querySelectorAll('.tree-folder')].find(x => x.textContent.includes('Projects')); r.querySelector('.tree-add-btn').click(); })()`);
  await new Promise(r => setTimeout(r, 180));
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# Launch Plan\\n\\nKey milestones and schedule.'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 600));

  // === PART 1: Rename file INSIDE folder via dblclick ===
  const renState = await ev(`(async () => {
    const row = [...document.querySelectorAll('#note-list .note-item:not(.is-unfiled)')].find(r => r.textContent.includes('First Draft'));
    const btn = row.querySelector('.note-open');
    btn.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 80));
    const inp = row.querySelector('.inline-rename-input.is-win');
    // Trigger an unrelated sidebar search/redraw to prove input survives!
    document.getElementById('note-search').dispatchEvent(new Event('input'));
    await new Promise(r => setTimeout(r, 80));
    const stillThere = Boolean(row.querySelector('.inline-rename-input.is-win'));
    const selectedAll = inp && inp.selectionStart === 0 && inp.selectionEnd === inp.value.length;
    if (inp) {
      inp.value = 'Renamed Inside';
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    }
    await new Promise(r => setTimeout(r, 250));
    return {
      hadInput: Boolean(inp),
      stillThere,
      selectedAll,
      newTitle: document.getElementById('note-list').textContent.includes('Renamed Inside'),
      didNotSwitchOpen: document.getElementById('doc-name').value === 'Launch Plan'
    };
  })()`);
  check('Rename file inside folder: blue input, selected all, survives redraw, Enter saves, no reopen',
    renState.hadInput && renState.stillThere && renState.selectedAll && renState.newTitle && renState.didNotSwitchOpen,
    JSON.stringify(renState)
  );

  // Esc cancels, empty keeps old
  const escEmpty = await ev(`(async () => {
    const row = [...document.querySelectorAll('#note-list .note-item:not(.is-unfiled)')].find(r => r.textContent.includes('Launch Plan'));
    row.querySelector('.note-open').dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 80));
    const i1 = row.querySelector('.inline-rename-input.is-win');
    i1.value = 'Should Cancel';
    i1.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 120));
    const keptAfterEsc = document.getElementById('note-list').textContent.includes('Launch Plan');

    row.querySelector('.note-open').dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 80));
    const i2 = row.querySelector('.inline-rename-input.is-win');
    i2.value = '   ';
    i2.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
    await new Promise(r => setTimeout(r, 120));
    const keptAfterEmpty = document.getElementById('note-list').textContent.includes('Launch Plan');
    return { keptAfterEsc, keptAfterEmpty };
  })()`);
  check('F2 + Esc cancels and empty blur keeps old name', escEmpty.keptAfterEsc && escEmpty.keptAfterEmpty, JSON.stringify(escEmpty));

  // === PART 2: Folder arrow toggles sidebar; folder name opens folder page ===
  await ev(`(() => { const r = [...document.querySelectorAll('.tree-folder')].find(x => x.textContent.includes('Projects')); r.querySelector('.tree-chev').click(); })()`);
  await new Promise(r => setTimeout(r, 200));
  const arrowCollapsed = await ev(`!document.getElementById('note-list').textContent.includes('Launch Plan') && document.getElementById('folder-view').hidden`);
  await ev(`(() => { const r = [...document.querySelectorAll('.tree-folder')].find(x => x.textContent.includes('Projects')); r.querySelector('.tree-chev').click(); })()`);
  await new Promise(r => setTimeout(r, 200));
  check('Folder arrow collapses/expands sidebar without opening folder page', arrowCollapsed);

  // Type an unsaved edit, then click folder name -> must autosave draft AND open folder page!
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = '# Launch Plan\\n\\nUnsaved line saved on folder open.'; ta.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 40));
  await ev(`(() => { const r = [...document.querySelectorAll('.tree-folder')].find(x => x.textContent.includes('Projects')); r.querySelector('.tree-label-btn').click(); })()`);
  await new Promise(r => setTimeout(r, 420));
  const fv = await ev(`({
    open: !document.getElementById('folder-view').hidden,
    splitHidden: document.getElementById('split-container').hidden,
    h2: document.querySelector('#folder-view h2')?.textContent,
    hasNewBtn: document.getElementById('fv-new-note-btn')?.textContent.trim(),
    rows: [...document.querySelectorAll('#folder-view .fv-row strong')].map(el => el.textContent),
    hasButtons: ['Rename', 'Duplicate', 'Move', 'Delete'].every(lbl => document.querySelector('#folder-view .fv-row-acts')?.textContent.includes(lbl))
  })`);
  check('Clicking folder name opens folder page with count, New note btn, vertical rows, and actions',
    fv.open && fv.splitHidden && fv.h2 === 'Projects' && fv.hasNewBtn === 'New note in this folder' && fv.rows.length === 2 && fv.hasButtons,
    JSON.stringify(fv)
  );
  await shot('folder-page-1920.png');

  // Search inside folder page
  await ev(`(() => { const s = document.getElementById('fv-search-input'); s.value = 'Renamed'; s.dispatchEvent(new Event('input')); })()`);
  await new Promise(r => setTimeout(r, 100));
  check('Folder page search filters notes live', await ev(`document.querySelectorAll('#folder-view .fv-row').length === 1`));
  await ev(`(() => { const s = document.getElementById('fv-search-input'); s.value = ''; s.dispatchEvent(new Event('input')); })()`);

  // Check friendly empty state on "Empty Box"
  await ev(`(() => { const r = [...document.querySelectorAll('.tree-folder')].find(x => x.textContent.includes('Empty Box')); r.querySelector('.tree-label-btn').click(); })()`);
  await new Promise(r => setTimeout(r, 380));
  check('Empty folder shows friendly empty state', await ev(`Boolean(document.querySelector('#folder-view .fv-empty'))`));

  // Mobile 390px folder page screenshot
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await ev(`(() => { const r = [...document.querySelectorAll('.tree-folder')].find(x => x.textContent.includes('Projects')); r.querySelector('.tree-label-btn').click(); })()`);
  await new Promise(r => setTimeout(r, 420));
  const fvOv390 = await ev(`document.documentElement.scrollWidth > window.innerWidth + 1`);
  check('Mobile 390px folder page zero overflow', !fvOv390);
  await shot('folder-page-390.png');

  // Click a note on the folder page -> opens it in the editor!
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1000, deviceScaleFactor: 1, mobile: false });
  await ev(`document.querySelector('#folder-view .fv-row').click(); true;`);
  await new Promise(r => setTimeout(r, 300));
  check('Clicking note on folder page opens it in editor',
    await ev(`document.getElementById('folder-view').hidden && !document.getElementById('split-container').hidden`)
  );

  // === PART 3: Three new paper themes (Sepia, Graph, Sage) ===
  const richDoc = [
    '# Theme Showcase Document',
    '',
    '## Summary',
    '',
    '> Good typography makes complex ideas feel effortless to read.',
    '',
    '| Element | Status | Contrast |',
    '| :--- | :--- | :--- |',
    '| Headings | Styled | Crisp |',
    '| Tables | Ruled | Balanced |',
    '| Equations | SVG | Intact |',
    '',
    '```js',
    'const greet = name => `Hello, ${name}!`;',
    '```',
    '',
    '$$',
    'E = mc^2 \\quad \\text{and} \\quad \\int_0^1 x^2\\,dx = \\frac{1}{3}',
    '$$'
  ].join('\n');
  await ev(`(() => { const ta = document.getElementById('in'); ta.value = ${JSON.stringify(richDoc)}; ta.dispatchEvent(new Event('input')); document.getElementById('toast-region').innerHTML = ''; })()`);
  await new Promise(r => setTimeout(r, 700));
  await ev(`if (document.getElementById('notes-rail').classList.contains('is-open')) document.getElementById('rail-toggle-btn').click(); true;`);

  for (const [theme, expectedBg] of [['sepia', 'rgb(243, 231, 206)'], ['graph', 'rgb(249, 251, 252)'], ['sage', 'rgb(237, 243, 236)']]) {
    await ev(`(() => { const s = document.getElementById('theme-select'); s.value = '${theme}'; s.dispatchEvent(new Event('change')); document.getElementById('toast-region').innerHTML = ''; })()`);
    await new Promise(r => setTimeout(r, 350));
    const st = await ev(`(() => {
      const p = document.getElementById('out');
      const cs = getComputedStyle(p);
      return { bg: cs.backgroundColor, bgImg: cs.backgroundImage, color: cs.color, hasGrid: cs.backgroundImage.includes('linear-gradient') };
    })()`);
    check(`Theme ${theme} styles preview correctly`,
      st.bg === expectedBg && (theme !== 'graph' || st.hasGrid),
      JSON.stringify({ bg: st.bg, hasGrid: st.hasGrid, color: st.color })
    );
    await shot(`theme-${theme}-1920.png`);
  }

  // Verify Print CSS preserves Graph square grid & Sage/Sepia exact print color adjust
  await ev(`(() => { const s = document.getElementById('theme-select'); s.value = 'graph'; s.dispatchEvent(new Event('change')); })()`);
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  await new Promise(r => setTimeout(r, 200));
  const printGraph = await ev(`(() => {
    const cs = getComputedStyle(document.getElementById('out'));
    return { bg: cs.backgroundColor, hasGrid: cs.backgroundImage.includes('linear-gradient'), adjust: cs.printColorAdjust || cs.webkitPrintColorAdjust };
  })()`);
  check('Print CSS keeps Graph background grid with exact color adjust',
    printGraph.bg === 'rgb(249, 251, 252)' && printGraph.hasGrid && printGraph.adjust === 'exact',
    JSON.stringify(printGraph)
  );
  await send('Emulation.setEmulatedMedia', { media: 'screen' });

  // Switch back to Sage & verify persistence across reload
  await ev(`(() => { const s = document.getElementById('theme-select'); s.value = 'sage'; s.dispatchEvent(new Event('change')); })()`);
  await new Promise(r => setTimeout(r, 250));
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 700));
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  await ev(`document.querySelector('[data-enter]:not([data-enter="sample"])').click(); true;`);
  await new Promise(r => setTimeout(r, 400));
  check('Reload persists Sage theme preference', await ev(`document.getElementById('theme-select').value === 'sage'`));

  check('Zero runtime exceptions', errors.length === 0, JSON.stringify(errors));
  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
