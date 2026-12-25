'use strict';
// Jobs shown in the widget: one small JSON file each. Everything stays on this computer.
const fs = require('fs');
const os = require('os');
const path = require('path');

const home = () => process.env.MYWIDGET_HOME || path.join(os.homedir(), '.mywidget');
const tasksDir = () => path.join(home(), 'tasks');
const teamDir = () => path.join(tasksDir(), 'team');
const claudeDir = () => process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const now = () => Date.now() / 1000;
const safe = (id, n = 80) => String(id).replace(/[^\p{L}\p{N}_.-]/gu, '_').slice(0, n);
const taskFile = id => path.join(tasksDir(), safe(id) + '.json');

function readJson(file, fallback = {}) {
  try {
    const v = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    return v && typeof v === 'object' ? v : fallback;
  } catch { return fallback; }
}

function writeJson(file, value, indent) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, indent));
  for (let i = 0; ; i++) {
    try { fs.renameSync(tmp, file); return; } catch (e) {
      // Windows refuses while another process reads the file
      if (i >= 20 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) { fs.rmSync(tmp, { force: true }); throw e; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  }
}

const load = id => readJson(taskFile(id));

function save(id, changes) {
  const t = load(id);
  for (const [k, v] of Object.entries(changes)) if (v !== undefined && v !== null) t[k] = v;
  t.started ??= now(); t.status ??= 'run'; t.title ??= String(id); t.updated = now();
  if (t.status === 'done' || t.status === 'fail') t.ended ??= now(); else delete t.ended;
  writeJson(taskFile(id), t);
  return t;
}

const remove = id => fs.rmSync(taskFile(id), { force: true });

function list(dir) {
  try { return fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => path.join(dir, f)); } catch { return []; }
}

// helpers of a job (agents, MCP servers, commands): one file each, so parallel hooks never overwrite one another
function mate(job, kind, id, changes, add = 0) {
  const file = path.join(teamDir(), safe(`${job}-${kind}-${id}`, 120) + '.json');
  const t = readJson(file, { job, kind, id: `${kind}-${id}`, started: now(), status: 'run' });
  for (const [k, v] of Object.entries(changes)) if (v) t[k] = v;
  t.count = (t.count || 0) + add; t.updated = now();
  writeJson(file, t);
}

const configFile = () => path.join(home(), 'config.json');
const config = () => readJson(configFile());
const saveConfig = changes => writeJson(configFile(), { ...config(), ...changes }, 2);

module.exports = { home, tasksDir, teamDir, claudeDir, taskFile, readJson, writeJson, load, save, remove, list, mate, config, saveConfig, configFile, now, safe };
