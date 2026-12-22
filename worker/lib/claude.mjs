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

// The owner's choice (2026-12-23): Opus 5.6 writes the script; Fable makes the video, its animation and its people. The
// other stages use this PC's default model.
const SCRIPT_MODEL = 'claude-opus-5-6';
const RENDER_MODEL = 'claude-fable-5-2';

// The Code page (lib/code.mjs): the owner's own change to the repo, in its own copy, with full rights like the render.
// It streams each step as one JSON line, so the website can show the work as it happens; `resume` carries on the
// conversation's Claude session.
export function claudeArgs(stage, { resume } = {}) {
  const base = ['-p', '--output-format', 'json'];
  if (stage === 'script') {
    return [...base, '--model', SCRIPT_MODEL, '--permission-mode', 'dontAsk', '--tools', SCRIPT_TOOLS.join(','), '--allowedTools', SCRIPT_ALLOWED.join(','),
      '--disallowedTools', SCRIPT_DENIED.join(',')];
  }
  if (stage === 'report') {
    return [...base, '--permission-mode', 'dontAsk', '--tools', REPORT_TOOLS.join(','), '--allowedTools', REPORT_ALLOWED.join(','),
      '--disallowedTools', SCRIPT_DENIED.join(',')];
  }
  if (stage === 'render') return [...base, '--model', RENDER_MODEL, '--permission-mode', 'bypassPermissions'];
  if (stage === 'code') {
    return ['-p', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'bypassPermissions',
      ...(resume ? ['--resume', resume] : [])];
  }
  throw new Error(`unknown stage "${stage}"`);
}

// Claude gets this PC's environment minus the worker's own Supabase credentials and Facebook page token. The render
// stage, with full rights, could still read worker/.env from disk: that is the price of the design's full-rights render.
export const childEnv = () =>
  Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('SUPABASE_') && !k.startsWith('FB_')));

// With `onLine`, each line Claude writes goes to it as it comes and `output` keeps only what it wrote to stderr (a
// streamed session is long). `signal` stops Claude (and every process it started) as the timeout does; the code is
// then 130.
export function runClaude(prompt, { cwd, stage, resume, timeoutMs = 3_600_000, onLine, signal } = {}) {
  const args = claudeArgs(stage, { resume });
  return new Promise(resolve => {
    const child = spawn('claude', args,
      { cwd, env: childEnv(), windowsHide: true, shell: false });
    let output = '', partial = '', timedOut = false, stopped = false;
    const kill = () => {
      if (process.platform === 'win32') execFile('taskkill', ['/pid', String(child.pid), '/t', '/f'], () => {});
      else child.kill('SIGKILL');
    };
    child.stdout.on('data', d => {
      if (!onLine) { output += d; return; }
      const lines = (partial + d).split('\n');
      partial = lines.pop();
      for (const line of lines) if (line.trim()) onLine(line);
    });
    child.stderr.on('data', d => { output += d; });
    const timer = setTimeout(() => {
      timedOut = true;
      output += `\n[stopped after ${Math.round(timeoutMs / 60000)} minutes]`;
      kill();
    }, timeoutMs);
    const onAbort = () => { stopped = true; kill(); };
    if (signal?.aborted) onAbort();
    else signal?.addEventListener('abort', onAbort, { once: true });
    const done = result => { clearTimeout(timer); signal?.removeEventListener('abort', onAbort); resolve(result); };
    child.on('error', e => done({ code: 127, output: `could not start claude: ${e.message}` }));
    child.on('close', code => {
      if (onLine && partial.trim()) onLine(partial);
      done({ code: stopped ? 130 : timedOut ? 124 : code ?? 1, output });
    });
    child.stdin.end(prompt);
  });
}
