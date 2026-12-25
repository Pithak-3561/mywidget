'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const box = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mywidget-addons-')));
process.env.CLAUDE_CONFIG_DIR = box; // before anything reads it: the real settings are never touched
const A = require('../src/addons');
test.after(() => fs.rmSync(box, { recursive: true, force: true }));
const skill = d => { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, 'SKILL.md'), '---\nname: x\n---\n'); };

test('the lists show names and hosts, never keys', async () => {
  fs.writeFileSync(path.join(box, '.claude.json'), JSON.stringify({ cachedChromeExtensionInstalled: true, mcpServers: { web: { type: 'http', url: 'https://mcp.example.com/x?key=SECRET', headers: { a: 'SECRET' } }, here: { command: 'npx', args: ['SECRET'], env: { K: 'SECRET' } } }, projects: { [box]: { mcpServers: { one: { command: 'x' } } }, '/no/such/dir': { mcpServers: { lost: { command: 'x' } } } } }));
  const l = await A.list();
  assert.deepEqual(l.mcp.map(x => [x.name, !!x.can]), [['web', true], ['here', true], ['one', true], ['lost', false], ['Claude in Chrome', false]]);
  assert.ok(!JSON.stringify(l).includes('SECRET')); assert.match(l.mcp[0].note, /mcp\.example\.com/);
});
test('plugins that cannot be removed have no button', () => {
  const p = A.plugins(JSON.stringify([{ id: 'a@shop', scope: 'user', enabled: true, mcpServers: { s: { headers: 'SECRET' } } }, { id: 'b@synced', scope: 'synced', enabled: true }, { id: 'c@builtin', scope: 'user' }, { id: 'd@shop', scope: 'local', projectPath: '/no/such/dir' }]));
  assert.deepEqual(p.map(x => [x.name, x.can]), [['a', true], ['b', false], ['d', false]]); assert.ok(!JSON.stringify(p).includes('SECRET'));
  assert.equal(A.plugins('oops'), null); assert.equal(A.plugins(null), null);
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
