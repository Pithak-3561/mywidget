'use strict';
// Types into a real terminal: a hidden console on Windows, tmux elsewhere, and Terminal.app when MYWIDGET_TEST_TERMINAL is set.
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { windows, unix } = require('../src/answer');
const { reply } = require('../src/question');

const box = fs.mkdtempSync(path.join(os.tmpdir(), 'mywidget-answer-')), text = reply('yes', 'ให้ผม push "main" เลยไหมครับ?');
const reader = path.join(box, 'claude-reader.js'); // stands in for a session: writes its number, then the line it is given
fs.writeFileSync(reader, `const fs=require('fs');fs.writeFileSync(process.argv[2]+'.pid',String(process.pid));require('readline').createInterface({input:process.stdin}).once('line',l=>{fs.writeFileSync(process.argv[2],l);process.exit()});setTimeout(()=>process.exit(1),30000)`);
test.after(() => fs.rmSync(box, { recursive: true, force: true }));
async function until(file) {
  for (let i = 0; i < 100; i++) { try { const s = fs.readFileSync(file, 'utf8'); if (s) return s; } catch { /* not yet */ } await new Promise(r => setTimeout(r, 200)); }
  throw new Error('nothing arrived in ' + path.basename(file));
}
const has = c => { try { execFileSync(c, ['-V'], { stdio: 'ignore' }); return true; } catch { return false; } };

test('Windows console', { skip: process.platform !== 'win32' }, async () => {
  const out = path.join(box, 'win');
  // a console of its own, which spawn cannot give
  const [pid, born] = execFileSync('powershell.exe', ['-NoProfile', '-Command', '$p = Start-Process -PassThru -WindowStyle Hidden -FilePath $env:N -ArgumentList $env:A; "$($p.Id) $($p.StartTime.ToFileTimeUtc())"'], { env: { ...process.env, N: process.execPath, A: `"${reader}" "${out}"` } }).toString().trim().split(' ');
  await until(out + '.pid');
  await assert.rejects(windows({ pid, procStart: '1' }, text)); // another process with the same number
  await windows({ pid, procStart: born }, text);
  assert.equal(await until(out), text);
});
test('tmux', { skip: process.platform === 'win32' || !has('tmux') }, async () => {
  const out = path.join(box, 'tmux');
  execFileSync('tmux', ['new-session', '-d', '-s', 'mywidget-test', `"${process.execPath}" "${reader}" "${out}"`]);
  const pid = Number(await until(out + '.pid'));
  await new Promise(r => setTimeout(r, 500));
  await unix({ pid }, text);
  assert.equal(await until(out), text);
});
test('Terminal.app', { skip: process.platform !== 'darwin' || !process.env.MYWIDGET_TEST_TERMINAL }, async () => {
  const out = path.join(box, 'terminal');
  execFileSync('osascript', ['-e', 'on run a', '-e', 'tell application "Terminal" to do script (item 1 of a)', '-e', 'end run', `'${process.execPath}' '${reader}' '${out}'`], { timeout: 60000 });
  const pid = Number(await until(out + '.pid'));
  await new Promise(r => setTimeout(r, 1000));
  await unix({ pid }, text);
  assert.equal(await until(out), text);
});
