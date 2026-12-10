// Runs Claude Code headless on this PC. The prompt goes in on stdin, so its length and quoting don't matter.
import { spawn, execFile } from 'node:child_process';

// Claude gets this PC's environment minus the worker's own Supabase credentials: a script it writes has no use for them.
const childEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('SUPABASE_')));

export function runClaude(prompt, { cwd, timeoutMs = 3_600_000 } = {}) {
  return new Promise(resolve => {
    const child = spawn('claude', ['-p', '--permission-mode', 'bypassPermissions', '--output-format', 'json'],
      { cwd, env: childEnv(), windowsHide: true, shell: false });
    let output = '', timedOut = false;
    child.stdout.on('data', d => { output += d; });
    child.stderr.on('data', d => { output += d; });
    const timer = setTimeout(() => {
      timedOut = true;
      output += `\n[stopped after ${Math.round(timeoutMs / 60000)} minutes]`;
      if (process.platform === 'win32') execFile('taskkill', ['/pid', String(child.pid), '/t', '/f'], () => {});
      else child.kill('SIGKILL');
    }, timeoutMs);
    child.on('error', e => { clearTimeout(timer); resolve({ code: 127, output: `could not start claude: ${e.message}` }); });
    child.on('close', code => { clearTimeout(timer); resolve({ code: timedOut ? 124 : code ?? 1, output }); });
    child.stdin.end(prompt);
  });
}
