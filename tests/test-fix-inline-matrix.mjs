import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const udir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-tmatrix-'));
const br = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=9484', `--user-data-dir=${udir}`,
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
  await wait('http://127.0.0.1:9484/json/version');
  const t = await (await fetch('http://127.0.0.1:9484/json/new?about:blank', { method: 'PUT' })).json();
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
  for (let i = 0; i < 40; i++) {
    if (await ev(`Boolean(window.MathJax && window.MathJax.tex2svgPromise)`)) break;
    await new Promise(r => setTimeout(r, 200));
  }
  await ev(`document.getElementById('enter-top').click(); true;`);
  await new Promise(r => setTimeout(r, 350));
  await ev(`document.getElementById('launch-new-btn').click(); true;`);
  await new Promise(r => setTimeout(r, 200));

  const renderAndInspect = async src => {
    await ev(`(() => {
      const ta = document.getElementById('in');
      ta.value = ${JSON.stringify(src)};
      ta.dispatchEvent(new Event('input'));
    })()`);
    await new Promise(r => setTimeout(r, 550));
    return ev(`(() => {
      const out = document.getElementById('out');
      return {
        text: out.innerText,
        pCount: out.querySelectorAll('p').length,
        displayCount: out.querySelectorAll('.math-block').length,
        inlineCount: out.querySelectorAll('mjx-container:not([display="true"])').length,
        merrorCount: out.querySelectorAll('[data-mml-node="merror"], .math-error').length,
        tableCount: out.querySelectorAll('table').length
      };
    })()`);
  };

  // 1. Inline pmatrix in $...$
  const r1 = await renderAndInspect('Matrix: $A=\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}$ end.');
  check(
    'Inline pmatrix stays one line with no stray $',
    r1.pCount === 1 && r1.displayCount === 0 && r1.inlineCount === 1 && !r1.text.includes('$') && r1.merrorCount === 0,
    JSON.stringify(r1)
  );

  // 2. Inline bmatrix in $...$
  const r2 = await renderAndInspect('Inline: $B=\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}$ done.');
  check(
    'Inline bmatrix stays one line with no stray $',
    r2.pCount === 1 && r2.displayCount === 0 && r2.inlineCount === 1 && !r2.text.includes('$') && r2.merrorCount === 0,
    JSON.stringify(r2)
  );

  // 3. Inline matrix in \(...\)
  const r3 = await renderAndInspect('Vector: \\(\\begin{pmatrix}1\\\\2\\end{pmatrix}\\) ok.');
  check(
    'Inline \\(...\\) matrix stays one line',
    r3.pCount === 1 && r3.displayCount === 0 && r3.inlineCount === 1 && r3.merrorCount === 0,
    JSON.stringify(r3)
  );

  // 4. Standalone display matrix still renders as display block
  const r4 = await renderAndInspect('\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}');
  check(
    'Standalone display matrix still renders as .math-block',
    r4.displayCount === 1 && r4.inlineCount === 0 && r4.merrorCount === 0,
    JSON.stringify(r4)
  );

  // 5. Currency "$5 and $10" stays plain text
  const r5 = await renderAndInspect('The price is $5 and $10 today.');
  check(
    'Currency "$5 and $10" stays plain text',
    r5.text.includes('$5') && r5.text.includes('$10') && r5.inlineCount === 0 && r5.displayCount === 0,
    JSON.stringify(r5)
  );

  // 6. Table with math still renders cleanly
  const r6 = await renderAndInspect('| Expr | Value |\n|---|---|\n| $x^2$ | 4 |\n| $P(X=1)$ | $\\frac{1}{2}$ |');
  check(
    'Table with inline math renders cleanly',
    r6.tableCount === 1 && r6.inlineCount === 3 && r6.merrorCount === 0,
    JSON.stringify(r6)
  );

  // 7. Display math containing nested \begin{cases} still works
  const r7 = await renderAndInspect('\\[\nf(x) = \\begin{cases} x, & x \\ge 0 \\\\[4pt] -x, & x < 0 \\end{cases}\n\\]');
  check(
    'Display \\[...\\] with cases and \\[4pt] renders cleanly',
    r7.displayCount === 1 && r7.merrorCount === 0,
    JSON.stringify(r7)
  );

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} finally {
  br.kill();
  await new Promise(r => setTimeout(r, 200));
  try { fs.rmSync(udir, { recursive: true, force: true }); } catch {}
}
