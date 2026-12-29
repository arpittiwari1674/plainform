import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const OUT_DIR = path.join(import.meta.dirname, 'out');
const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-ws-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9485', `--user-data-dir=${udir}`,
  '--disable-gpu', '--window-size=1440,900', 'about:blank'
], { stdio: 'ignore' });

const wait = async u => {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(u); if (r.ok) return r.json(); } catch {}
    await new Promise(r => setTimeout(r, 120));
  }
  throw new Error('timeout');
};

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${detail ? ` (${detail})` : ''}`);
};

try {
  await wait('http://127.0.0.1:4173/api/health');
  await wait('http://127.0.0.1:9485/json/version');
  const t = await (await fetch('http://127.0.0.1:9485/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let seq = 0; const p = new Map();
  const errs = [];
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); }
    else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails?.text || 'exc');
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
  await send('Page.navigate', { url: 'http://127.0.0.1:4173' });
  await new Promise(r => setTimeout(r, 1200));
  // Click intro veil to skip
  await ev(`document.getElementById('intro-veil')?.click(); true;`);
  await new Promise(r => setTimeout(r, 300));

  // 1. Click Open workspace -> Launch popup opens!
  await ev(`document.getElementById('enter-top').click(); true;`);
  await new Promise(r => setTimeout(r, 500));
  const launcherOpen1 = await ev(`!document.getElementById('workspace-launcher').hidden`);
  check('Workspace launcher pops up on Open workspace', launcherOpen1);

  // Dismiss launcher, save 2 notes
  await ev(`document.getElementById('launch-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`
    document.getElementById('doc-name').value = 'Linear Algebra Midterm Notes';
    document.getElementById('doc-name').dispatchEvent(new Event('input'));
    document.getElementById('in').value = '# Eigenvalues\\n\\n**Definition:** \\\\(Av = \\\\lambda v\\\\).';
    document.getElementById('in').dispatchEvent(new Event('input'));
    document.getElementById('save-btn').click();
    true;
  `);
  await new Promise(r => setTimeout(r, 350));

  // Click header New note button
  await ev(`document.getElementById('ws-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  await ev(`
    document.getElementById('doc-name').value = 'Q4 Marketing Plan';
    document.getElementById('doc-name').dispatchEvent(new Event('input'));
    document.getElementById('in').value = '# Q4 Plan\\n\\nLaunch referral program across retail stores.';
    document.getElementById('in').dispatchEvent(new Event('input'));
    document.getElementById('save-btn').click();
    true;
  `);
  await new Promise(r => setTimeout(r, 350));

  // Return to Overview, then click Open workspace again -> see Continue draft + Previous work!
  await ev(`document.getElementById('overview-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 350));
  await ev(`document.getElementById('enter-top').click(); true;`);
  await new Promise(r => setTimeout(r, 500));
  const launcherState = await ev(`({
    open: !document.getElementById('workspace-launcher').hidden,
    contVisible: !document.getElementById('launch-continue-btn').hidden,
    recentVisible: !document.getElementById('launcher-recent-wrap').hidden,
    recentCount: document.querySelectorAll('#launcher-recent-list li').length
  })`);
  check('Launcher shows Continue draft + Previous work', launcherState.open && launcherState.contVisible && launcherState.recentVisible && launcherState.recentCount === 2, JSON.stringify(launcherState));
  await shot('workspace-launcher.png');

  // Dismiss launcher, click header Delete button -> confirm dialog asks ONCE!
  await ev(`document.getElementById('launch-continue-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  await ev(`document.getElementById('ws-delete-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  const confirmState = await ev(`({
    open: !document.getElementById('confirm-dialog').hidden,
    title: document.getElementById('confirm-title').textContent,
    msg: document.getElementById('confirm-message').textContent
  })`);
  check('Delete button asks once via confirmation dialog', confirmState.open && /delete/i.test(confirmState.title) && /Recovery Bin/i.test(confirmState.msg), confirmState.title);

  // Confirm Move to Bin
  await ev(`[...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent.includes('Move to Bin')).click(); true;`);
  await new Promise(r => setTimeout(r, 350));
  await ev(`document.getElementById('rail-toggle-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  await ev(`document.getElementById('rail-tab-bin').click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  const binState = await ev(`({
    notesCount: document.getElementById('note-count').textContent,
    binCount: document.getElementById('bin-count').textContent,
    binItem: document.querySelector('#bin-list .note-title')?.textContent
  })`);
  check('Deleted note moved to Recovery Bin', binState.notesCount === '1' && binState.binCount === '1' && binState.binItem === 'Q4 Marketing Plan', JSON.stringify(binState));
  await shot('workspace-recovery-bin.png');

  // Restore from Recovery Bin!
  await ev(`document.querySelector('#bin-list .bin-act-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 300));
  const afterRestore = await ev(`({
    notesCount: document.getElementById('note-count').textContent,
    binCount: document.getElementById('bin-count').textContent
  })`);
  check('Restore returns note from Bin to Notes', afterRestore.notesCount === '2' && afterRestore.binCount === '0', JSON.stringify(afterRestore));

  // Delete permanently from Bin (asks once)
  await ev(`document.getElementById('rail-tab-notes').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`document.querySelector('#note-list .note-del').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`[...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent.includes('Move to Bin')).click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  await ev(`document.getElementById('rail-tab-bin').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  await ev(`document.querySelector('#bin-list .is-del').click(); true;`);
  await new Promise(r => setTimeout(r, 200));
  const permOpen = await ev(`!document.getElementById('confirm-dialog').hidden && /permanently/i.test(document.getElementById('confirm-title').textContent)`);
  check('Permanent delete asks once', permOpen);
  await ev(`[...document.querySelectorAll('#confirm-actions button')].find(b => b.textContent.includes('Delete forever')).click(); true;`);
  await new Promise(r => setTimeout(r, 250));
  const finalBin = await ev(`document.getElementById('bin-count').textContent`);
  check('Permanent delete removes from Bin', finalBin === '0', finalBin);

  check('Zero uncaught exceptions', errs.length === 0, errs.join('; '));
  const failed = results.filter(r => !r.ok).length;
  console.log(`\nSummary: ${results.length - failed}/${results.length} passed.`);
  if (failed) process.exitCode = 1;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
