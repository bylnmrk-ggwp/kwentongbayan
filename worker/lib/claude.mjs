// Runs Claude Code headless on this PC. The prompt goes in on stdin, so its length and quoting don't matter.
import { spawn, execFile } from 'node:child_process';

// What Claude may do in each stage. Writing the script means reading pages from the web, so that stage gets no shell
// and can write only its draft: a page with hidden instructions can't run anything on this PC. Making the video needs
// the shell (voiceover, animation, ffmpeg), so the render stage runs with full rights, as the design chose.
const SCRIPT_TOOLS = ['Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch', 'Write', 'Edit'];
const SCRIPT_ALLOWED = ['Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch', 'Edit(./reels/_drafts/**)'];
// Deny beats allow: the keys in worker/.env and web/.env.local stay unreadable, so a page can't get them sent out.
const SCRIPT_DENIED = ['Read(./**/.env)', 'Read(./**/.env.*)'];
// The nightly page report needs only the numbers in its prompt: no shell and no web, and it can write only its report.
const REPORT_TOOLS = ['Read', 'Glob', 'Grep', 'Write', 'Edit'];
const REPORT_ALLOWED = ['Read', 'Glob', 'Grep', 'Edit(./reels/_reports/**)'];

export function claudeArgs(stage) {
  const base = ['-p', '--output-format', 'json'];
  if (stage === 'script') {
    return [...base, '--permission-mode', 'dontAsk', '--tools', SCRIPT_TOOLS.join(','), '--allowedTools', SCRIPT_ALLOWED.join(','),
      '--disallowedTools', SCRIPT_DENIED.join(',')];
  }
  if (stage === 'report') {
    return [...base, '--permission-mode', 'dontAsk', '--tools', REPORT_TOOLS.join(','), '--allowedTools', REPORT_ALLOWED.join(','),
      '--disallowedTools', SCRIPT_DENIED.join(',')];
  }
  if (stage === 'render') return [...base, '--permission-mode', 'bypassPermissions'];
  throw new Error(`unknown stage "${stage}"`);
}

// Claude gets this PC's environment minus the worker's own Supabase credentials and Facebook page token. The render
// stage, with full rights, could still read worker/.env from disk: that is the price of the design's full-rights render.
export const childEnv = () =>
  Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('SUPABASE_') && !k.startsWith('FB_')));

export function runClaude(prompt, { cwd, stage, timeoutMs = 3_600_000 } = {}) {
  const args = claudeArgs(stage);
  return new Promise(resolve => {
    const child = spawn('claude', args,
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
