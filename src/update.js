'use strict';
// Looks for a newer version on GitHub and installs it. Only the version number is read; nothing is sent.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require('./store');

const REPO = 'Pithak-3561/mywidget';
const CHANNEL = 'stable'; // GitHub moves this branch to a commit of main once its tests have passed
const VERSION_URL = `https://raw.githubusercontent.com/${REPO}/${CHANNEL}/package.json`;
const current = require('../package.json').version;
const resultFile = () => path.join(S.home(), 'update.json'); // there only while the last try has failed
const logFile = () => path.join(S.home(), 'update.log');

const parts = v => (/^\d+\.\d+\.\d+$/.test(v) ? v.split('.').map(Number) : null);
function newer(a, b) {
  const x = parts(a), y = parts(b);
  if (!x || !y) return false;
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
}

async function released(fetch) {
  const r = await fetch(VERSION_URL, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  return (await r.json()).version;
}
// the newer version, or '' when there is none
async function check(fetch, have = current) {
  const version = await released(fetch);
  return newer(version, have) ? version : '';
}
// a copy that is ahead of the released one, such as a trial build, is not put back
const ahead = (fetch, have = current) => released(fetch).then(v => newer(have, v), () => false);

const failed = () => !!S.readJson(resultFile()).failed;

// Started by the button. It runs apart from the widget, because the widget has to close while its files are replaced.
function begin() {
  fs.mkdirSync(S.home(), { recursive: true });
  const log = fs.openSync(logFile(), 'w'), env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const node = env.MYWIDGET_NODE || 'node'; // set by launch.js: apps on a Mac may not find node on their own
  const p = spawn(node, [path.join(__dirname, '..', 'bin', 'mywidget.js'), 'update', '--hidden'], { detached: true, stdio: ['ignore', log, log], cwd: os.homedir(), env, windowsHide: true });
  fs.closeSync(log);
  p.unref();
  return p;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function run({ hidden } = {}) {
  if (await ahead(fetch)) return null;
  const { open } = require('./launch'), win = process.platform === 'win32';
  const env = { ...process.env, PATH: path.dirname(process.execPath) + path.delimiter + (process.env.PATH || '') };
  const opts = { stdio: 'inherit', env, windowsHide: !!hidden, cwd: os.homedir() };
  const git = spawnSync('git', ['--version'], { ...opts, stdio: 'ignore' }).status === 0;
  const from = git ? `github:${REPO}#${CHANNEL}` : `https://github.com/${REPO}/archive/refs/heads/${CHANNEL}.tar.gz`;
  open({ quit: true }); // Windows cannot replace a program that is running
  let code = 1;
  for (let i = 0; i < 3 && code !== 0; i++) {
    await sleep(3000);
    code = spawnSync('npm', ['install', '-g', from], { ...opts, shell: win }).status ?? 1;
  }
  if (code === 0) fs.rmSync(resultFile(), { force: true }); else S.writeJson(resultFile(), { failed: true });
  // a new process, so the new version finds (or downloads) its own window engine
  const again = spawnSync(process.execPath, [path.join(__dirname, '..', 'bin', 'mywidget.js'), 'start'], opts).status ?? 1;
  return code || again;
}

module.exports = { VERSION_URL, check, ahead, newer, current, failed, begin, run, logFile };
