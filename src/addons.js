'use strict';
// What is added to Claude Code (MCP servers, plugins, skills) and taking it out again. Claude's own commands do the removing.
// Commands, arguments and headers can hold keys, so only names and hosts leave this file.
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require('./store');
const { read } = require('./child');
const { claude } = require('./quota');

const WEB = { connectors: 'https://claude.ai/settings/connectors', skills: 'https://claude.ai/settings/capabilities', chrome: 'https://chromewebstore.google.com/detail/claude/fcoeoabgfenejglbffodgkkbkcdhcgfn' };
const isDir = d => { try { return fs.statSync(d).isDirectory(); } catch { return false; } };
const host = s => { try { return new URL(s.url).host; } catch { return 'รันในเครื่อง'; } };
const claudeJson = () => S.readJson([path.join(S.claudeDir(), '.claude.json'), path.join(os.homedir(), '.claude.json')].find(f => fs.existsSync(f)) || '');

function servers(j) {
  const row = (scope, dir) => ([name, s]) => ({ id: `mcp|${scope}|${dir}|${name}`, kind: 'mcp', name, scope, dir, note: `${host(s || {})}  ·  ${dir ? 'เฉพาะ ' + dir : 'ทุกโปรเจกต์'}`, can: !dir || isDir(dir) });
  return [
    ...Object.entries(j.mcpServers || {}).map(row('user', '')),
    ...Object.entries(j.projects || {}).flatMap(([dir, p]) => Object.entries(p?.mcpServers || {}).map(row('local', dir))),
    ...(j.cachedChromeExtensionInstalled ? [{ id: 'chrome', kind: 'mcp', name: 'Claude in Chrome', note: 'ส่วนขยายของ Chrome  ·  ถอนที่หน้าส่วนขยาย', web: 'chrome' }] : []),
  ];
}
function plugins(text) {
  let all;
  try { all = JSON.parse(text); } catch { return null; }
  if (!Array.isArray(all)) return null;
  return all.filter(p => typeof p?.id === 'string' && !p.id.endsWith('@builtin')).map(p => {
    const [name, from] = p.id.split('@'), can = ['user', 'project', 'local'].includes(p.scope), dir = p.scope === 'user' ? '' : p.projectPath || '', mcp = Object.keys(p.mcpServers || {});
    return { id: `plugin|${p.scope}|${dir}|${p.id}`, kind: 'plugin', name, key: p.id, scope: p.scope, dir, can: can && (p.scope === 'user' || isDir(dir)), web: p.scope === 'synced' ? 'skills' : undefined, note: [p.scope === 'synced' ? 'มาจากบัญชี claude.ai' : from, p.enabled ? '' : 'ปิดอยู่', mcp.length ? `มี MCP: ${mcp.join(', ')}` : ''].filter(Boolean).join('  ·  ') };
  });
}
function skills() {
  const root = path.join(S.claudeDir(), 'skills'), names = d => { try { return fs.readdirSync(d).filter(n => fs.existsSync(path.join(d, n, 'SKILL.md'))); } catch { return []; } };
  const link = f => { try { return fs.lstatSync(f).isSymbolicLink(); } catch { return false; } };
  const mine = names(root).map(n => { const file = path.join(root, n), l = link(file); return { id: `skill|${n}`, kind: 'skill', name: n, file, link: l, can: true, note: l ? 'ลิงก์มาจากโฟลเดอร์อื่น  ·  ถอนเฉพาะลิงก์' : 'ถอนแล้วกู้คืนได้จากถังขยะ' }; });
  let accounts = []; try { accounts = fs.readdirSync(path.join(root, 'synced')).filter(n => !n.startsWith('.')); } catch { /* none came from an account */ }
  return [...mine, ...[...new Set(accounts.flatMap(a => names(path.join(root, 'synced', a))))].map(n => ({ id: `synced|${n}`, kind: 'skill', name: n, web: 'skills', note: 'มาจากบัญชี claude.ai' }))];
}
// null for a part that could not be read
async function list() {
  return { mcp: servers(claudeJson()), plugin: plugins(await read(claude(), ['plugin', 'list', '--json'], { timeout: 20000 })), skill: skills() };
}

// `claude mcp list` asks every server, which takes some seconds. It also names the connectors of the account.
function states(text) {
  const out = { connectors: [], state: {} };
  for (const l of String(text || '').split(/\r?\n/)) {
    const m = /^(.+?): .* - (\S) (.+)$/.exec(l);
    if (!m) continue;
    const st = m[2] === '✔' ? 'ok' : m[2] === '!' ? 'login' : /[✘✗×]/.test(m[2]) ? 'bad' : '', c = /^claude\.ai (.+)$/.exec(m[1]);
    if (c) out.connectors.push({ id: `connector|${c[1]}`, kind: 'mcp', name: c[1], note: 'Connector ของบัญชี claude.ai', web: 'connectors', st }); else out.state[m[1]] = st;
  }
  return out;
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
module.exports = { list, check, states, plugins, remove, WEB };
