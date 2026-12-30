import { spawn } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const TESTS = [
  'tests/test-fix-sample-guard.mjs',
  'tests/test-fix-failed-save.mjs',
  'tests/test-fix-inline-matrix.mjs',
  'tests/test-fix-invalid-latex.mjs',
  'tests/test-commit1-enter-key.mjs',
  'tests/test-selectable-pdf.mjs',
  'tests/verify-final.mjs'
];

async function isServerUp() {
  try {
    const r = await fetch('http://127.0.0.1:4173/api/health');
    return r.ok;
  } catch {
    return false;
  }
}

let serverProc = null;
try {
  if (!(await isServerUp())) {
    serverProc = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, stdio: 'ignore' });
    for (let i = 0; i < 60; i++) {
      if (await isServerUp()) break;
      await new Promise(r => setTimeout(r, 150));
    }
  }

  let failed = 0;
  for (const script of TESTS) {
    console.log(`\n=== Running ${script} ===`);
    const code = await new Promise(resolve => {
      const p = spawn(process.execPath, [script], { cwd: ROOT, stdio: 'inherit' });
      p.on('close', resolve);
    });
    if (code !== 0) failed++;
  }

  console.log(`\nMASTER TEST RUN: ${TESTS.length - failed}/${TESTS.length} suites passed.`);
  process.exitCode = failed ? 1 : 0;
} finally {
  if (serverProc) serverProc.kill();
}
