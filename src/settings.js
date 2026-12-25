'use strict';
// Adds and removes the widget's hooks in Claude Code's settings.json, leaving everything else as it is.
const fs = require('fs');
const path = require('path');
const { claudeDir, writeJson } = require('./store');

const EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'Notification', 'Stop', 'SubagentStart', 'SubagentStop', 'SessionEnd'];
const HOOK = path.join(__dirname, 'hook.js').replace(/\\/g, '/');
// Windows finds node on the PATH; on a Mac, apps may not see a node installed by nvm or Homebrew, so its full path is used
const command = () => `${process.platform === 'win32' ? 'node' : `"${process.execPath}"`} "${HOOK}"`;
const ours = h => typeof h?.command === 'string' && /mywidget|widget-next/.test(h.command) && /src\/hook\.js"?$/.test(h.command);
const old = h => typeof h?.command === 'string' && /^python3? .*widget[\\/]hook\.py"?$/.test(h.command); // the first, Windows-only widget

const file = () => path.join(claudeDir(), 'settings.json');
function read() {
  let text;
  try { text = fs.readFileSync(file(), 'utf8').replace(/^\uFEFF/, ''); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; }
  let s;
  try { s = JSON.parse(text); } catch (e) { throw new Error(`${file()} อ่านไม่ได้ (${e.message}) จึงไม่ได้แก้ไขอะไร`); }
  if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Error(`${file()} ไม่ใช่รูปแบบที่รู้จัก จึงไม่ได้แก้ไขอะไร`);
  return s;
}

function without(hooks, drop) {
  const out = {};
  for (const [ev, groups] of Object.entries(hooks || {})) {
    if (!Array.isArray(groups)) { out[ev] = groups; continue; }
    const left = groups.map(g => (Array.isArray(g?.hooks) && g.hooks.some(drop) ? { ...g, hooks: g.hooks.filter(h => !drop(h)) } : g)).filter(g => !Array.isArray(g?.hooks) || g.hooks.length);
    if (left.length) out[ev] = left;
  }
  return out;
}

function write(s) {
  let f = file(), backup = '';
  try { f = fs.realpathSync(f); } catch { /* a new file */ }
  if (fs.existsSync(f)) { backup = `${f}.bak-mywidget`; fs.copyFileSync(f, backup); }
  writeJson(f, s, 2);
  return backup;
}

function install({ replaceOld } = {}) {
  const s = read(), hooks = without(s.hooks, h => ours(h) || (replaceOld && old(h)));
  for (const ev of EVENTS) (hooks[ev] ??= []).push({ hooks: [{ type: 'command', command: command(), timeout: 15, ...(ev === 'SessionEnd' ? {} : { async: true }) }] });
  return write({ ...s, hooks });
}
function uninstall() {
  const s = read(), hooks = without(s.hooks, ours);
  if (Object.keys(hooks).length) s.hooks = hooks; else delete s.hooks;
  return write(s);
}
function status() {
  const all = Object.entries(read().hooks || {}).flatMap(([ev, g]) => (Array.isArray(g) ? g : []).flatMap(x => x?.hooks || []).map(h => [ev, h]));
  return { installed: new Set(all.filter(x => ours(x[1])).map(x => x[0])).size, of: EVENTS.length, current: all.some(x => x[1].command === command()), old: all.some(x => old(x[1])) };
}
module.exports = { install, uninstall, status, file, EVENTS };
