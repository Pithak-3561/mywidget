'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const box = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mywidget-programs-')));
process.env.MYWIDGET_HOME = path.join(box, 'home');
const S = require('../src/store');
const P = require('../src/programs');
const { parsePs, parseLsof, watch } = require('../src/probe');
const { Web } = require('../src/web');
const Q = require('../src/quota');
const M = require('../src/machine');
test.after(() => fs.rmSync(box, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

const npm = '"C:\\Program Files\\nodejs\\node.exe" "C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js" ';
const list = (...a) => new Map(a.map(([pid, ppid, name, cmd, born = pid]) => [pid, { pid, ppid, name, cmd, born }]));

test('long commands get a name and an icon', () => {
  for (const [cmd, l, k] of [[npm + 'run build', 'npm run build', 'build'], [npm + 'test', 'npm test', 'test'], ['npm run build', 'npm run build', 'build'], [npm + 'ci', 'npm ci', 'install'], ['php artisan migrate --seed', 'php artisan migrate --seed', 'db'], ['node "D:\\a\\node_modules\\.bin\\..\\typescript\\bin\\tsc" -p .', 'tsc -p .', 'types'], ['docker compose -f x.yml build', 'docker compose -f x.yml build', 'build'], ['python -m pytest -q', 'pytest -q', 'test'], ['dotnet publish -c Release', 'dotnet publish -c Release', 'build']]) { assert.equal(P.label(cmd), l); assert.equal(P.sortOf(l), k, l); }
  for (const cmd of [npm + 'run dev', npm + 'run watch', npm + 'run build:watch'.replace('build:', ''), 'node server.js', 'node "D:\\a\\node_modules\\vite\\bin\\vite.js"', 'npm run dev', 'python app.py']) assert.equal(P.label(cmd), '', cmd);
});
test('what Claude or another command started has a card already', () => {
  const p = list([1, 0, 'claude', 'claude'], [2, 1, 'bash', 'bash -c "npm test"'], [3, 2, 'node', npm + 'test'], [4, 0, 'powershell', 'powershell'], [5, 4, 'node', npm + 'run build'], [6, 5, 'cmd', 'cmd /c vite build'], [7, 6, 'node', 'node "D:\\shop\\node_modules\\vite\\bin\\vite.js" build']);
  assert.ok(!P.own(p, p.get(3))); assert.ok(P.own(p, p.get(5))); assert.ok(!P.own(p, p.get(7)));
  assert.equal(P.folder(p, 5), path.normalize('D:\\shop'));
});
test('a card follows a command to its end, and the next run knows how long it takes', () => {
  const c = new P.Commands(), procs = list([50, 1, 'node', npm + 'run build', 1000]), card = () => S.list(S.tasksDir()).map(f => S.readJson(f)).find(t => t.title === 'npm run build');
  c.update({ procs, over: new Map() }, 1001); assert.equal(card(), undefined);
  c.update({ procs, over: new Map() }, 1004); assert.equal(card().status, 'run'); assert.equal(card().total, undefined);
  c.update({ procs: new Map(), over: new Map([[50, 0]]) }, 1020); assert.equal(card().status, 'done');
  const next = list([60, 1, 'node', npm + 'run build', 2000]);
  c.update({ procs: next, over: new Map() }, 2010); assert.equal(card().total, 20); assert.equal(card().done, 10); assert.equal(card().ended, undefined);
  c.update({ procs: new Map(), over: new Map([[60, 1]]) }, 2012); assert.equal(card().status, 'fail');
});
test('dev servers and containers that a browser can open', () => {
  const procs = list([1, 0, 'powershell', 'powershell'], [2, 1, 'node', npm + 'run dev'], [3, 2, 'cmd', 'cmd /c vite'], [4, 3, 'node', 'node "D:\\shop\\node_modules\\vite\\bin\\vite.js"'], [9, 0, 'node', 'node other.js']);
  const [s, ...rest] = P.servers({ procs, ports: [[5173, 4], [9229, 4], [60000, 4], [4000, 9]] });
  assert.equal(rest.length, 0); assert.deepEqual([s.port, s.kind, s.root, s.project], [5173, 'vite', 2, 'shop']);
  assert.deepEqual(P.containers('web|0.0.0.0:8081->80/tcp, [::]:8081->80/tcp\ndb|0.0.0.0:3306->3306/tcp\n').map(x => x.port), [8081]);
});
test('Mac and Linux lists', () => {
  const p = parsePs('  12     1 Thu Dec 25 13:00:01 2026     /usr/local/bin/node server.js\n  13    12 Thu Dec 25 13:00:02 2026     npm run build\n');
  assert.equal(p.get(12).name, 'node'); assert.equal(p.get(13).name, 'npm'); assert.equal(p.get(13).born - p.get(12).born, 1);
  assert.deepEqual(parseLsof('p12\nf20\nn*:3000\nn[::1]:3001\n'), [[12, '*:3000'], [12, '[::1]:3001']]);
  assert.equal(M.macMemory('page size of 16384 bytes\nPages active: 10.\nPages wired down: 5.\nPages occupied by compressor: 1.\n'), 16 * 16384);
  assert.deepEqual(M.top(' 50.0 100 node\n 50.0 100 node\n 1.0 5 x\n', 2)[0], { n: 'node', c: 50, m: 204800, k: 2 });
});
test('quota and credit', () => {
  const at = new Date(2026, 11, 25, 13, 0), u = Q.usage('Current session: 28% used · resets 4:40pm (Asia/Bangkok)\nCurrent week (all models): 5% used · resets Dec 28, 5pm (Asia/Bangkok)\nCurrent week (Opus only): 1% used\n', at);
  assert.deepEqual(u.map(x => x.used), [28, 5, 1]); assert.match(u[0].note, /วันนี้ 16:40 น\. \(อีก 3 ชม\. 40 นาที\)/); assert.match(u[1].note, /17:00 น\. \(อีก 3 วัน 4 ชม\.\)/);
  const c = Q.credit(JSON.stringify({ type: 'hook_response', stdout: JSON.stringify({ plan: { productName: 'Premium' }, credits: { available: 900, spent: 100, totalPlan: 1000 } }) }));
  assert.equal(c.rows[0].value, '900'); assert.equal(Math.round(c.rows[0].used), 10); assert.equal(Q.credit('nothing').rows.length, 0);
});

// real programs: a dev server is found, restarted and closed
test('a real dev server', { timeout: 60000 }, async () => {
  const dir = path.join(box, 'shop'), bin = path.join(dir, 'node_modules', 'vite', 'bin'), port = 41000 + process.pid % 5000;
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), '{"scripts":{"dev":"vite"}}');
  fs.writeFileSync(path.join(bin, 'vite.js'), `require('http').createServer((q, r) => r.end(String(process.pid))).listen(${port}, '127.0.0.1')`);
  const w = new Web(() => {}), end = watch(s => w.update(s)), p = spawn(process.execPath, [path.join(bin, 'vite.js')], { cwd: dir, stdio: 'ignore' });
  const until = async f => { for (let i = 0; i < 100; i++) { const v = await f(); if (v) return v; await new Promise(r => setTimeout(r, 200)); } throw new Error('too slow: ' + f); };
  const who = () => fetch(`http://127.0.0.1:${port}`, { headers: { connection: 'close' } }).then(r => r.text(), () => '');
  try {
    const s = await until(() => w.list().find(x => x.port === port));
    assert.deepEqual([s.kind, s.project], ['vite', 'shop']); assert.ok(w.can(port));
    const first = await who();
    await w.act(port, 'restart');
    const second = await until(who); assert.notEqual(second, first);
    await until(() => w.find(port));
    await w.act(port, 'close');
    assert.equal(await who(), '');
  } finally { end(); p.kill(); const s = w.find(port); if (s) await w.act(port, 'close'); }
});
