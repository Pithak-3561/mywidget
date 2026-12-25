'use strict';
const { spawn } = require('child_process');
const os = require('os');
const path = require('path');

// the widget may have been opened by a Claude hook: programs it starts must not inherit that session
function cleanEnv(more = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDECODE|CLAUDE_CODE_.*|CLAUDE_PROJECT_DIR|CLAUDE_ENV_FILE|ELECTRON_RUN_AS_NODE|MYWIDGET_NODE)$/.test(k)));
  if (process.platform !== 'win32') env.PATH = [...new Set([...(env.PATH || '').split(':'), '/usr/local/bin', '/opt/homebrew/bin', path.join(os.homedir(), '.local/bin'), ...(process.env.MYWIDGET_NODE ? [path.dirname(process.env.MYWIDGET_NODE)] : [])])].join(':');
  return { ...env, ...more };
}

// text a program prints, or null when it failed (unless `any`)
function read(file, args, { timeout = 10000, env, cwd = os.homedir(), any } = {}) {
  return new Promise(ok => {
    let out = '', p;
    try { p = spawn(file, args, { env: cleanEnv(env), cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ok(null); }
    const t = setTimeout(() => p.kill(), timeout);
    p.stdout.setEncoding('utf8').on('data', d => { out += d; });
    p.on('error', () => { clearTimeout(t); ok(null); });
    p.on('close', code => { clearTimeout(t); ok(code === 0 || any ? out : null); });
  });
}

// a PowerShell script that stays open and prints one JSON object a line; returns the way to end it
function script(file, got) {
  const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, file), '-Parent', String(process.pid)], { env: cleanEnv(), cwd: os.homedir(), windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  p.on('error', () => {});
  require('readline').createInterface({ input: p.stdout }).on('line', l => { let v; try { v = JSON.parse(l); } catch { return; } got(v); });
  return () => p.kill();
}
module.exports = { cleanEnv, read, script };
