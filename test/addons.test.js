'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const box = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mywidget-addons-')));
process.env.MYWIDGET_HOME = path.join(box, 'home');
process.env.CLAUDE_CONFIG_DIR = box; // before anything reads it: the real settings are never touched
const A = require('../src/addons');
test.after(() => fs.rmSync(box, { recursive: true, force: true }));
const skill = d => { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'SKILL.md'), '---\nname: x\n---\n'); };

test('the lists show names and hosts, never keys', async () => {
  fs.writeFileSync(path.join(box, '.claude.json'), JSON.stringify({ cachedChromeExtensionInstalled: true, mcpServers: { web: { type: 'http', url: 'https://mcp.example.com/x?key=SECRET', headers: { a: 'SECRET' } }, here: { command: 'npx', args: ['-y', 'some-pack', '--key=SECRET'], env: { K: 'SECRET' } } }, projects: { [box]: { mcpServers: { one: { command: 'x' } } }, [path.join(box, 'gone')]: { mcpServers: { lost: { command: 'x' } } } } }));
  const l = await A.list();
  assert.deepEqual(l.mcp.map(x => [x.name, !!x.can]), [['web', true], ['here', true], ['one', true], ['lost', false], ['Claude in Chrome', false]]);
  assert.ok(!JSON.stringify(l).includes('SECRET')); assert.match(l.mcp[0].note, /mcp\.example\.com/);
});
test('plugins that cannot be removed have no button', async () => {
  const p = await A.plugins(JSON.stringify([{ id: 'a@shop', scope: 'user', enabled: true, mcpServers: { s: { headers: 'SECRET' } } }, { id: 'b@synced', scope: 'synced', enabled: true }, { id: 'c@builtin', scope: 'user' }, { id: 'd@shop', scope: 'local', projectPath: '/no/such/dir' }]));
  assert.deepEqual(p.map(x => [x.name, x.can]), [['a', true], ['b', false], ['d', false]]); assert.ok(!JSON.stringify(p).includes('SECRET'));
  assert.equal(await A.plugins('oops'), null); assert.equal(await A.plugins(null), null);
});
test('what `claude mcp list` prints', () => {
  const s = A.states('Checking MCP server health…\n\nclaude.ai Google Docs: https://x.com/mcp/v1 - ✔ Connected\r\nclaude.ai Box: https://mcp.box.com - ! Needs authentication\nplugin:stripe:stripe: https://mcp.stripe.com (HTTP) - ! Needs authentication\nlocal: node C:\\a - b\\index.js - - Not checked (folder)\nbad: npx x - ✘ Failed to connect\n');
  assert.deepEqual(s.connectors.map(c => [c.name, c.st]), [['Google Docs', 'ok'], ['Box', 'login']]);
  assert.deepEqual(s.state, { 'plugin:stripe:stripe': 'login', local: '', bad: 'bad' });
  assert.deepEqual(A.states(null), { connectors: [], state: {} });
});
test('a linked skill loses only its link; a folder goes to the trash; one from the account stays', async () => {
  const root = path.join(box, 'skills'), far = path.join(box, 'far');
  skill(far); skill(path.join(root, 'mine')); skill(path.join(root, 'synced', 'acc', 'docs')); skill(path.join(root, '.trash', 'old', 'x'));
  fs.symlinkSync(far, path.join(root, 'linked'), 'junction');
  assert.deepEqual((await A.list()).skill.map(x => x.name).sort(), ['docs', 'linked', 'mine']);
  const trashed = [], trash = async f => { trashed.push(f); fs.rmSync(f, { recursive: true }); };
  assert.equal(await A.remove('skill|linked', trash), true); assert.ok(fs.existsSync(path.join(far, 'SKILL.md'))); assert.deepEqual(trashed, []);
  assert.equal(await A.remove('skill|mine', trash), true); assert.deepEqual(trashed, [path.join(root, 'mine')]);
  for (const id of ['synced|docs', 'skill|../far', 'nothing']) assert.equal(await A.remove(id, trash), false);
  assert.equal(trashed.length, 1);
});
test('logos are found by the names servers go by', () => {
  const L = require('../src/logos'), all = require('../src/logos.json');
  for (const [n, k] of [['premiere-pro', 'adobepremierepro'], ['aftereffects', 'adobeaftereffects'], ['Google Docs', 'googledocs'], ['Mermaid Chart', 'mermaid'], ['Zoom for Claude', 'zoom'], ['Microsoft 365', 'microsoft'], ['fb-meta', 'meta'], ['xlsx', 'microsoftexcel'], ['notion-mcp-server', 'notion'], ['@supabase/mcp-server', 'supabase'], ['postgres-mcp', 'postgresql'], ['command-line', ''], ['superpowers', ''], ['constructor', '']]) assert.equal(L.known(n), k, n);
  for (const [c, d] of Object.values(all)) { assert.match(c, /^#[0-9A-F]{6}$/); assert.match(d, /^[-\w., ]+$/); }
  assert.equal(A.pack({ command: 'npx', args: ['-y', '@a/b@1.2.3', '--key=SECRET'] }), '@a/b'); assert.equal(A.pack({ command: 'cmd', args: ['/c', 'npx', '-y', 'c'] }), 'c'); assert.equal(A.pack({ command: 'node', args: ['SECRET'] }), '');
});
test('icons are asked only from the public site of the service itself', async () => {
  const L = require('../src/logos'), asked = [];
  assert.deepEqual(L.sites('mcp.shop.co.th'), ['shop.co.th']); assert.deepEqual(L.sites('mcp.eu.shop.com'), ['eu.shop.com', 'shop.com']);
  for (const h of ['localhost', '127.0.0.1', '192.168.1.4', 'nas.local', 'me.workers.dev', '']) assert.deepEqual(L.sites(h), [], h);
  const page = { 'https://shop.com/': '<link href="https://10.0.0.1/a.png" rel="apple-touch-icon"><link href=/i.png rel="shortcut icon">', 'https://shop.com/i.png': 'PICTURE' };
  const load = async (u, { allowed }) => { asked.push(u); assert.ok(allowed(u)); assert.ok(!allowed('http://shop.com/') && !allowed('https://10.0.0.1/') && !allowed('https://shop.com:8443/')); return page[u] ? { b: Buffer.from(page[u]), url: u } : null; };
  assert.equal(await L.fromSite('mcp.shop.com', load, b => (String(b) === 'PICTURE' ? 'data:ok' : '')), 'data:ok');
  assert.deepEqual(asked, ['https://shop.com/', 'https://shop.com/i.png']);
});
test('what is installed later is noticed once', async () => {
  const f = path.join(box, '.claude.json'), j = { mcpServers: { a: {} }, projects: {} }, put = () => fs.writeFileSync(f, JSON.stringify(j)), names = async () => (await A.news()).fresh.map(x => `${x.kind} ${x.name}`);
  const plug = p => { fs.mkdirSync(path.join(box, 'plugins'), { recursive: true }); fs.writeFileSync(path.join(box, 'plugins', 'installed_plugins.json'), JSON.stringify({ version: 2, plugins: p })); };
  const proj = path.join(box, 'proj');
  put(); assert.deepEqual(await names(), []); assert.deepEqual(await names(), []);
  j.mcpServers.b = { url: 'https://x.com' }; put(); skill(path.join(box, 'skills', 'late')); plug({ 'p@shop': [{ scope: 'user' }] });
  assert.deepEqual(await names(), ['mcp b', 'skill late', 'plugin p']); assert.deepEqual(await names(), []);
  assert.equal((await A.list()).mcp.find(x => x.name === 'b').fresh, true); assert.equal((await A.list()).mcp.find(x => x.name === 'a').fresh, false);
  fs.writeFileSync(f, '{"half'); assert.equal(await A.news(), null); // Claude is just writing it
  put(); assert.deepEqual(await names(), []);
  skill(path.join(proj, '.claude', 'skills', 'old')); j.projects[proj] = {}; put(); assert.deepEqual(await names(), []); // it came with the project
  fs.writeFileSync(path.join(proj, '.mcp.json'), '{"mcpServers":{"c":{"command":"x"}}}'); assert.deepEqual(await names(), ['mcp c']);
  fs.renameSync(proj, proj + '-away'); assert.deepEqual(await names(), []); fs.renameSync(proj + '-away', proj); assert.deepEqual(await names(), []);
  fs.writeFileSync(f, ''); assert.equal(await A.news(), null); fs.rmSync(f); assert.equal(await A.news(), null); put(); assert.deepEqual(await names(), []);
  const mj = path.join(proj, '.mcp.json'), full = fs.readFileSync(mj); fs.writeFileSync(mj, '{"mc'); for (let i = 0; i < 4; i++) await A.news(); fs.writeFileSync(mj, full); assert.deepEqual(await names(), []);
  if (process.platform === 'win32') { j.projects[proj.replace(/\\/g, '/')] = {}; j.projects[proj.toUpperCase()] = {}; put(); for (let i = 0; i < 6; i++) assert.deepEqual(await names(), []); assert.equal((await A.list()).skill.filter(x => x.name === 'old').length, 1); }
  delete j.mcpServers.b; put(); await A.news(); j.mcpServers.b = {}; put(); assert.deepEqual(await names(), []); // gone for a moment
  delete j.mcpServers.b; put(); for (let i = 0; i < 3; i++) await A.news(); j.mcpServers.b = {}; put(); assert.deepEqual(await names(), ['mcp b']);
});
test('skills in a shared folder have no button', async () => {
  const proj = path.join(box, 'linker'), shared = path.join(box, 'shared');
  skill(path.join(shared, 'ours')); fs.mkdirSync(path.join(proj, '.claude'), { recursive: true }); fs.symlinkSync(shared, path.join(proj, '.claude', 'skills'), 'junction');
  fs.writeFileSync(path.join(box, '.claude.json'), JSON.stringify({ projects: { [proj]: {} } }));
  const x = (await A.list()).skill.find(i => i.name === 'ours');
  assert.equal(x.can, false); assert.equal(await A.remove(x.id, () => assert.fail('trashed')), false); assert.ok(fs.existsSync(path.join(shared, 'ours')));
});
