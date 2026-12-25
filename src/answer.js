'use strict';
// Type the answer to a yes/no question into the terminal of the Claude Code session that asked it.
const { execFile } = require('child_process');
const path = require('path');
const S = require('./store');
const { reply } = require('./question');

const run = (cmd, args, opt = {}) => new Promise((ok, no) => execFile(cmd, args, { timeout: 15000, windowsHide: true, ...opt }, (e, out) => (e ? no(e) : ok(String(out).trim()))));

// Claude Code keeps one small file per open session
function session(id) {
  if (!id) return null;
  return S.list(path.join(S.claudeDir(), 'sessions')).map(f => S.readJson(f)).find(s => s.sessionId === id && s.entrypoint === 'cli' && s.kind === 'interactive' && Number.isInteger(s.pid)) || null;
}

// The start time tells a reused process number apart; the script checks it before it types anything.
const windows = (s, text) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'answer-win.ps1')], { env: { ...process.env, MYWIDGET_PID: String(s.pid), MYWIDGET_BORN: String(s.procStart || ''), MYWIDGET_TEXT: text } });

const ITERM = `on run argv
tell application "iTerm2"
repeat with w in windows
repeat with t in tabs of w
repeat with s in sessions of t
if tty of s is item 1 of argv then
tell s to write text (item 2 of argv) newline NO
delay 0.5
tell s to write text (character id 13) newline NO
return "sent"
end if
end repeat
end repeat
end repeat
end tell
return "none"
end run`;
const TERMINAL = `on run argv
tell application "Terminal"
repeat with w in windows
repeat with t in tabs of w
if tty of t is item 1 of argv then
do script (item 2 of argv) in t
return "sent"
end if
end repeat
end repeat
end tell
return "none"
end run`;

async function tmux(tty, text) {
  const panes = (await run('tmux', ['list-panes', '-a', '-F', '#{pane_tty} #{pane_id}'])).split('\n').map(l => l.split(' '));
  const pane = panes.find(p => p[0] === tty)?.[1];
  if (!pane) return false;
  await run('tmux', ['send-keys', '-t', pane, '-l', '--', text]);
  await new Promise(r => setTimeout(r, 500));
  await run('tmux', ['send-keys', '-t', pane, 'Enter']);
  return true;
}

// macOS and Linux: find the terminal by its tty, then ask that terminal to type
async function unix(s, text) {
  const [name, comm] = (await run('ps', ['-o', 'tty=,command=', '-p', String(s.pid)])).split(/\s+(.*)/s);
  if (!name || name.startsWith('?') || !/claude/i.test(comm || '')) throw new Error('the session is not in a terminal');
  const tty = '/dev/' + name;
  if (await tmux(tty, text).catch(() => false)) return;
  if (process.platform === 'darwin') {
    const open = await run('ps', ['-axo', 'comm=']).catch(() => '');
    // only a terminal that is already open: asking for another one would start it
    if (/iTerm2?$/m.test(open) && await run('osascript', ['-e', ITERM, tty, text]).catch(() => '') === 'sent') return;
    if (/Terminal\.app\/Contents\/MacOS\/Terminal$/m.test(open) && await run('osascript', ['-e', TERMINAL, tty, text]).catch(() => '') === 'sent') return;
  }
  throw new Error('this terminal cannot be typed into');
}

async function answer(id, say) {
  const t = S.load(id);
  if (!['yes', 'no'].includes(say) || t.status !== 'wait' || !t.ask) return false;
  const lost = 'ส่งไม่ได้ กรุณาตอบใน Claude: ' + t.ask, s = session(t.session);
  if (!s || ['busy', 'waiting'].includes(s.status)) { S.save(id, { ask: '', detail: lost }); return false; }
  S.save(id, { ask: '', detail: 'กำลังส่งคำตอบ…' }); // the buttons go first, so a second click finds nothing to answer
  try { await (process.platform === 'win32' ? windows : unix)(s, reply(say, t.ask)); return true; } catch {
    if (S.load(id).status === 'wait') S.save(id, { detail: lost });
    return false;
  }
}
module.exports = { answer, session, windows, unix };
