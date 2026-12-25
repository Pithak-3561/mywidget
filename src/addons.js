'use strict';
// What is added to Claude Code (MCP servers, plugins, skills), what is new among it, and taking it out again. Claude's own commands do the removing.
// Commands, arguments and headers can hold keys, so only names, hosts and package names leave this file.
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require('./store');
const { read } = require('./child');
const { claude } = require('./quota');

const WEB = { connectors: 'https://claude.ai/settings/connectors', skills: 'https://claude.ai/settings/capabilities', chrome: 'https://chromewebstore.google.com/detail/claude/fcoeoabgfenejglbffodgkkbkcdhcgfn' };
const F = fs.promises; // a folder on a lost network drive must not hold up the window
const isDir = d => F.stat(d).then(s => s.isDirectory(), () => false);
// Claude writes the same folder as D:\\x and D:/x; both are one
const fold = d => { if (!d) return ''; const p = path.resolve(d); return process.platform === 'win32' ? p.toLowerCase() : p; };
const hostOf = u => { try { return new URL(u).hostname; } catch { return ''; } };
const text = f => F.readFile(f, 'utf8').then(t => t.replace(/^\uFEFF/, ''), e => (['ENOENT', 'ENOTDIR'].includes(e.code) ? undefined : null));
// {} when there is no such file, null when it cannot be read just now: an empty one is just being written
async function json(f) { const t = await text(f); if (t === undefined) return {}; if (!t) return null; try { const v = JSON.parse(t); return v && typeof v === 'object' ? v : null; } catch { return null; } }
const claudeJson = () => json(path.join(process.env.CLAUDE_CONFIG_DIR || os.homedir(), '.claude.json'));
// the package behind `npx -y some-package`
function pack(s) {
  const a = Array.isArray(s?.args) ? s.args : [], at = /(^|[\\/])(npx|bunx|pnpx|uvx)(\.cmd|\.exe)?$/i.test(s?.command || '') ? 0 : a.findIndex(x => /^(npx|bunx|pnpx|uvx)$/.test(x)) + 1 || -1;
  const p = at < 0 ? '' : a.slice(at).find(x => typeof x === 'string' && !x.startsWith('-')) || '';
  return /^(@[\w.-]+\/)?[\w.-]+(@[\w.^~-]+)?$/.test(p) ? p.replace(/(.)@[^@/]*$/, '$1') : '';
}
const server = (scope, dir, can) => ([name, s]) => { const site = hostOf(s?.url); return { id: `mcp|${scope}|${fold(dir)}|${name}`, kind: 'mcp', name, scope, dir, can, site, pkg: pack(s), note: `${site || 'รันในเครื่อง'}  ·  ${dir ? 'เฉพาะ ' + dir : 'ทุกโปรเจกต์'}` }; };

async function about(file) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(await text(file) || ''), d = m && /^description:[ \t]*([^\n]*(?:\r?\n[ \t]+[^\n]*)*)/m.exec(m[1]);
  return d ? d[1].replace(/^[>|][+-]?\s*/, '').replace(/\s+/g, ' ').trim().replace(/^(["'])(.*)\1$/, '$2').slice(0, 300) : '';
}
async function skillsIn(root, make, brief) {
  const names = await F.readdir(root).catch(() => []);
  return (await Promise.all(names.filter(n => !n.startsWith('.')).map(async n => {
    const file = path.join(root, n), md = path.join(file, 'SKILL.md');
    if (!await F.stat(md).then(s => s.isFile(), () => false)) return null;
    return { kind: 'skill', name: n, root: file, about: brief ? '' : await about(md), ...make(n, file, await F.lstat(file).then(s => s.isSymbolicLink(), () => false)) };
  }))).filter(Boolean);
}
const mySkill = (dir, shared) => (n, file, link) => ({ id: dir ? `skill|${fold(dir)}|${n}` : `skill|${n}`, file, link, dir, can: !shared, note: `${dir ? `เฉพาะ ${dir}  ·  ` : ''}${shared ? 'โฟลเดอร์นี้ใช้ร่วมกับที่อื่น' : link ? 'ลิงก์มาจากโฟลเดอร์อื่น  ·  ถอนเฉพาะลิงก์' : 'ถอนแล้วกู้คืนได้จากถังขยะ'}` });

// MCP servers and skills, for the user and for every project Claude Code has worked in; null when Claude is just writing its file
// On a Mac, looking into these folders makes the system ask the user for permission: only when the settings are open
const guarded = d => process.platform === 'darwin' && (/^\/Volumes\//.test(d) || ['Desktop', 'Documents', 'Downloads'].some(n => d.startsWith(path.join(os.homedir(), n))));
const real = f => F.realpath(f).catch(() => '');
async function local(brief) {
  const j = await claudeJson();
  if (!j) return null;
  const mcp = Object.entries(j.mcpServers || {}).map(server('user', '', true)), root = path.join(S.claudeDir(), 'skills'), skill = await skillsIn(root, mySkill(''), brief), dirs = [], projects = new Map(), home = new Set([os.homedir(), S.claudeDir(), path.join(S.claudeDir(), '..')].map(fold));
  for (const [dir, p] of Object.entries(j.projects || {})) { const k = fold(dir), was = projects.get(k); projects.set(k, { dir: was?.dir || dir, mcp: { ...was?.mcp, ...p?.mcpServers } }); }
  await Promise.all([...projects].map(async ([k, p]) => {
    const { dir } = p, off = brief && guarded(dir), here = !off && await isDir(dir);
    mcp.push(...Object.entries(p.mcp).map(server('local', dir, here)));
    if (!here || home.has(k)) return;
    const own = await json(path.join(dir, '.mcp.json')), at = path.join(dir, '.claude', 'skills'), to = await real(at);
    if (own) dirs.push(k); // one that cannot be read has not lost anything
    mcp.push(...Object.entries(own?.mcpServers || {}).map(server('project', dir, true)));
    if (to) skill.push(...await skillsIn(at, mySkill(dir, fold(to) !== fold(path.join(await real(dir), '.claude', 'skills'))), brief)); // a linked folder belongs to others too
  }));
  const order = (a, b) => !!a.dir - !!b.dir || (a.dir || '').localeCompare(b.dir || '') || (a.dir ? a.name.localeCompare(b.name) : 0);
  mcp.sort(order); skill.sort(order);
  if (j.cachedChromeExtensionInstalled) mcp.push({ id: 'chrome', kind: 'mcp', name: 'Claude in Chrome', note: 'ส่วนขยายของ Chrome  ·  ถอนที่หน้าส่วนขยาย', web: 'chrome' });
  const synced = path.join(root, 'synced'), got = new Map();
  for (const a of await F.readdir(synced).catch(() => [])) if (!a.startsWith('.')) for (const x of await skillsIn(path.join(synced, a), n => ({ id: `synced|${n}`, web: 'skills', note: 'มาจากบัญชี claude.ai' }), brief)) got.set(x.id, x);
  return { mcp, skill: [...skill, ...got.values()], dirs, found: Object.keys(j).length > 0 };
}
const pluginId = (scope, dir, id) => `plugin|${scope}|${scope === 'user' ? '' : fold(dir)}|${id}`;
async function plugins(out) {
  let all;
  try { all = JSON.parse(out); } catch { return null; }
  if (!Array.isArray(all)) return null;
  return Promise.all(all.filter(p => typeof p?.id === 'string' && !p.id.endsWith('@builtin')).map(async p => {
    const [name, from] = p.id.split('@'), can = ['user', 'project', 'local'].includes(p.scope), dir = p.scope === 'user' ? '' : p.projectPath || '', mcp = Object.keys(p.mcpServers || {}), root = typeof p.installPath === 'string' ? p.installPath : '';
    return { id: pluginId(p.scope, dir, p.id), kind: 'plugin', name, key: p.id, scope: p.scope, dir, root, about: String((root && await json(path.join(root, '.claude-plugin', 'plugin.json')))?.description || '').slice(0, 300), can: can && (p.scope === 'user' || await isDir(dir)), web: p.scope === 'synced' ? 'skills' : undefined, note: [p.scope === 'synced' ? 'มาจากบัญชี claude.ai' : from, p.enabled ? '' : 'ปิดอยู่', mcp.length ? `มี MCP: ${mcp.join(', ')}` : ''].filter(Boolean).join('  ·  ') };
  }));
}
const seenFile = () => path.join(S.home(), 'addons.json');
// null for a part that could not be read
async function list() {
  const [l, plugin] = await Promise.all([local(), read(claude(), ['plugin', 'list', '--json'], { timeout: 20000 }).then(plugins)]), { seen = {} } = S.readJson(seenFile());
  const out = { mcp: l && l.mcp, plugin, skill: l && l.skill };
  for (const x of Object.values(out).flatMap(a => a || [])) x.fresh = Date.now() - (seen[x.id] || 0) < 864e5;
  return out;
}

// What was installed since the last look, by whom and however it was done. The first look only takes note of what is there.
const missed = new Map(); // id -> looks in a row without it; only then it counts as removed
const forget = () => fs.rmSync(seenFile(), { force: true });
async function news() {
  const [l, p] = await Promise.all([local(true), json(path.join(S.claudeDir(), 'plugins', 'installed_plugins.json'))]);
  const old = S.readJson(seenFile(), null);
  if (!l || !p || (old && !l.found)) return null;
  const was = old?.seen || {}, dirs = new Set(old?.dirs || []);
  const now = [...l.mcp, ...l.skill].filter(x => !x.web), more = Object.entries(p.plugins || {}).flatMap(([id, a]) => (Array.isArray(a) ? a : []).map(x => ({ id: pluginId(x.scope, x.projectPath, id), kind: 'plugin', name: id.split('@')[0] })));
  const all = [...now, ...more], ids = new Set(all.map(x => x.id)), fresh = [];
  const seen = {};
  for (const x of all) {
    if (Object.hasOwn(was, x.id)) { seen[x.id] = was[x.id]; continue; }
    const came = !old || ((x.scope === 'project' || (x.kind === 'skill' && x.dir)) && !dirs.has(fold(x.dir))); // a project opened for the first time brings its own
    seen[x.id] = came ? 0 : Date.now();
    if (!came) fresh.push({ id: x.id, kind: x.kind, name: x.name });
  }
  // a project whose drive is away has not lost anything
  for (const id of ids) missed.delete(id);
  for (const id of Object.keys(was)) if (!ids.has(id)) {
    const dir = [...dirs].find(d => id.includes(`|${d}|`)), n = (missed.get(id) || 0) + 1;
    if (dir && !l.dirs.includes(dir)) { seen[id] = was[id]; continue; }
    if (n < 3) { missed.set(id, n); seen[id] = was[id]; } else missed.delete(id);
  }
  const next = { seen, dirs: [...new Set([...dirs, ...l.dirs])].sort() }, changed = !old || JSON.stringify(Object.keys(seen).sort()) !== JSON.stringify(Object.keys(was).sort());
  if (changed || next.dirs.length !== dirs.size) S.writeJson(seenFile(), next);
  return { fresh, changed };
}

// `claude mcp list` asks every server, which takes some seconds. It also names the connectors of the account.
function states(out) {
  const r = { connectors: [], state: {} };
  for (const l of String(out || '').split(/\r?\n/)) {
    const m = /^(.+?): (.*) - (\S) (.+)$/.exec(l);
    if (!m) continue;
    const st = m[3] === '✔' ? 'ok' : m[3] === '!' ? 'login' : /[✘✗×]/.test(m[3]) ? 'bad' : '', c = /^claude\.ai (.+)$/.exec(m[1]);
    if (c) r.connectors.push({ id: `connector|${c[1]}`, kind: 'mcp', name: c[1], site: hostOf(m[2].split(' ')[0]), note: 'Connector ของบัญชี claude.ai', web: 'connectors', st }); else r.state[m[1]] = st;
  }
  return r;
}
const check = async () => states(await read(claude(), ['mcp', 'list'], { timeout: 60000, cwd: os.tmpdir() }));

// true when it is really gone, read again afterwards
async function remove(id, trash) {
  const x = Object.values(await list()).flatMap(a => a || []).find(i => i.id === id);
  if (!x?.can) return false;
  if (x.kind === 'mcp') await read(claude(), ['mcp', 'remove', '--scope', x.scope, '--', x.name], { timeout: 30000, cwd: x.dir || os.tmpdir() });
  else if (x.kind === 'plugin') await read(claude(), ['plugin', 'uninstall', '--scope', x.scope, '--keep-data', '--', x.key], { timeout: 60000, cwd: x.dir || os.tmpdir() });
  else if (x.link) fs.unlinkSync(x.file); // the folder it points to belongs to others too
  else await trash(x.file);
  const left = (await list())[x.kind];
  return !!left && !left.some(i => i.id === id);
}
module.exports = { list, news, forget, check, states, plugins, pack, remove, WEB };
