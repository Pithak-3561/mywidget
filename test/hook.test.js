'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const box = fs.mkdtempSync(path.join(os.tmpdir(), 'mywidget-'));
process.env.MYWIDGET_HOME = path.join(box, 'home');
process.env.CLAUDE_CONFIG_DIR = path.join(box, 'claude');
const S = require('../src/store');
const { handle } = require('../src/hook');
const { question, yesno, reply } = require('../src/question');
const git = require('../src/git');
const { view, clear, fileTiles } = require('../src/view');
const settings = require('../src/settings');
const { answer, session } = require('../src/answer');
const { commandSort } = require('../src/commands');
test.after(() => fs.rmSync(box, { recursive: true, force: true }));

let n = 0;
function job(...events) {
  const id = `s${++n}-aaaaaaaaaaaa`, key = 'claude-' + id.slice(0, 12);
  for (const [ev, more] of [['UserPromptSubmit', { prompt: 'งานทดสอบ' }], ...events]) handle({ session_id: id, cwd: box, hook_event_name: ev, ...more }, {});
  return { id, key, t: S.load(key) };
}
const stop = m => ['Stop', { last_assistant_message: m }];
const Q = { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'ใช้สีไหนดี?' }, { question: 'ขนาดเท่าไร?' }] } };
const B = { tool_name: 'Bash', tool_input: { command: 'ls' } };

test('an answer that ends with a question waits for the user', () => {
  for (const m of ['แนะนำแบบ 2\n\nเลือกแบบไหนดีครับ แล้วให้ผมเริ่มเลยไหม?', '**ใช้ภาพนี้ต่อเลยไหมครับ** ถ้าไม่แน่ใจ ผมจะข้าม', 'อยากได้แบบไหน?\n\n1. ฟ้า\n2. แดง\n3. เขียว', 'Which one?\n- A\n- B', 'มี 2 ทาง\n\nเลือก ก หรือ ข ได้เลยครับ', 'รบกวนส่งไฟล์มาก่อนครับ']) assert.equal(job(stop(m)).t.status, 'wait', m);
  for (const m of ['แก้เสร็จแล้วครับ', 'ทำไมถึงช้า? เพราะไฟล์ใหญ่\n\nย่อแล้ว\n\nเร็วขึ้น\n\nยังไม่ได้ commit', 'ดูที่ http://localhost:3000/a?b=1 และ `x ? y : z` ครับ', 'ถ้าอยากปรับสี บอกได้เลยครับ', '']) assert.equal(job(stop(m)).t.status, 'done', m);
});
test('file names inside a question are kept', () => assert.equal(question('ok\n\nให้ผม commit `a.js` แล้ว push เลยไหมครับ?'), 'ให้ผม commit a.js แล้ว push เลยไหมครับ?'));
test('only plain offers get yes/no buttons', () => {
  for (const q of ['ให้ผม push เลยไหมครับ?', 'ต้องการให้ผม commit ไหมครับ (ยังไม่ push)?', 'Want me to push it?']) assert.ok(yesno(q), q);
  for (const q of ['เลือกแบบไหนดี แล้วให้ผมเริ่มเลยไหม?', 'ให้ผมทำแบบ ก หรือ ข ดีไหมครับ?', 'เสียงทำใน Magnific จริงไหม', 'Should I use A or B?']) assert.ok(!yesno(q), q);
});
test('questions, plans and permissions', () => {
  assert.match(job(['PreToolUse', Q]).t.detail, /ใช้สีไหนดี\? \(และอีก 1 ข้อ\)/);
  assert.equal(job(['PreToolUse', Q], ['PostToolUse', Q]).t.status, 'run');
  assert.equal(job(['PreToolUse', { tool_name: 'ExitPlanMode', tool_input: {} }]).t.status, 'wait');
  assert.equal(job(['PreToolUse', B], ['Notification', { notification_type: 'permission_prompt' }]).t.detail, 'รอคุณอนุญาต: รันคำสั่ง');
  assert.equal(job(['PreToolUse', B], ['Notification', { notification_type: 'auth_success' }]).t.status, 'run');
});
test('a later step takes the buttons away, and a reply keeps the title', () => {
  const a = job(stop('ให้ผมทำเลยไหมครับ?'));
  assert.equal(a.t.ask, 'ให้ผมทำเลยไหมครับ?');
  handle({ session_id: a.id, cwd: box, hook_event_name: 'PreToolUse', ...B }, {});
  assert.equal(S.load(a.key).ask, '');
  handle({ session_id: a.id, cwd: box, hook_event_name: 'UserPromptSubmit', prompt: reply('yes', 'ให้ผมทำเลยไหมครับ?') }, {});
  assert.equal(S.load(a.key).title, 'งานทดสอบ');
});
test('every file named in the answer is offered', () => {
  const f = ['ตัวอย่าง_แบบ1.mp4', 'ตัวอย่าง_แบบ2.mp4'].map(x => path.join(box, x));
  f.forEach(x => fs.writeFileSync(x, 'x')); fs.utimesSync(f[1], 1, 1);
  const { t, key } = job(stop(`- \`${f[0]}\`\n- ${f[1]}\n- ${f[0]}\n\nเลือกแบบไหนดี?`));
  assert.deepEqual(t.files, f);
  assert.deepEqual(fileTiles(f).map(x => x.name), ['แบบ1', 'แบบ2']);
  assert.equal(view().jobs.find(j => j.id === key).files.length, 2);
  assert.equal(job(stop(`- ${f[0]}\n- ${f[1]}\n\nเสร็จแล้ว`)).t.files.length, 1); // the old one was not made by this job
});
test('agents keep a finished job open', () => {
  const { key } = job(['SubagentStart', { agent_id: 'x1', agent_type: 'Explore' }], stop('เสร็จแล้วครับ'));
  assert.equal(view().jobs.find(j => j.id === key).st, 'run');
});

function repo(name, url) {
  const d = path.join(box, name); fs.mkdirSync(path.join(d, '.git'), { recursive: true });
  fs.writeFileSync(path.join(d, '.git', 'config'), `[core]\n\tbare = false\n[remote "origin"]\n\turl = ${url}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n`);
  return d;
}
test('where a push goes', () => {
  const hub = repo('hub', 'https://someone:secret@github.com/a/b.git'), lab = repo('lab', 'git@gitlab.com:g/s/p.git'), own = repo('own', 'ssh://git@code.example.com:2222/t/p.git'), other = repo('other', 'https://git.other.org/x/y');
  S.saveConfig({ gitHosts: { 'code.example.com': { kind: 'gitlab-own', name: 'บริษัท' } } });
  assert.deepEqual(git.target('push เลยไหม', [hub]), { kind: 'github', name: 'GitHub', host: 'github.com', path: 'a/b' });
  assert.deepEqual(git.target('git push', [lab]), { kind: 'gitlab', name: 'GitLab', host: 'gitlab.com', path: 'g/s/p' });
  assert.deepEqual(git.target('push', [own]), { kind: 'gitlab-own', name: 'บริษัท', host: 'code.example.com', path: 't/p' });
  assert.equal(git.target('push', [other]).kind, 'git');
  assert.equal(git.target('push ขึ้น GitHub ไหม', [own, hub]).kind, 'github');
  assert.deepEqual(git.target('push ขึ้น GitHub ไหม', [own]), {});
  assert.equal(git.touched({ command: `cd "${hub}" && git status` }), hub);
  assert.equal(git.touched({ file_path: path.join(lab, 'a', 'b.js') }), lab);
  const { t } = job(['PreToolUse', { tool_name: 'Bash', tool_input: { command: `cd "${hub}" && git push origin main` } }]);
  assert.equal(t.git.path, 'a/b');
  assert.ok(!JSON.stringify(t).includes('"path":"someone'));
});

test('hooks are added once, and everything else in settings.json stays', () => {
  const f = settings.file(), py = { type: 'command', command: 'python "D:/app/widget/hook.py"' }, mine = { type: 'command', command: 'echo hi' };
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const before = { model: 'x', hooks: { Stop: [{ matcher: 'a', hooks: [mine, py] }], Other: [{ hooks: [mine] }] } };
  fs.writeFileSync(f, JSON.stringify(before));
  settings.install(); settings.install();
  let s = JSON.parse(fs.readFileSync(f, 'utf8'));
  assert.equal(s.model, 'x'); assert.equal(s.hooks.Stop.length, 2); assert.deepEqual(s.hooks.Stop[0], before.hooks.Stop[0]);
  assert.deepEqual(settings.status(), { installed: 10, of: 10, current: true, old: true });
  settings.install({ replaceOld: true });
  assert.equal(settings.status().old, false);
  settings.uninstall();
  s = JSON.parse(fs.readFileSync(f, 'utf8'));
  assert.deepEqual(s, { model: 'x', hooks: { Stop: [{ matcher: 'a', hooks: [mine] }], Other: [{ hooks: [mine] }] } });
  fs.writeFileSync(f, '{ broken');
  assert.throws(() => settings.install());
  assert.equal(fs.readFileSync(f, 'utf8'), '{ broken');
});
test('an answer needs a waiting question and an idle session', async () => {
  const a = job(stop('ให้ผมทำเลยไหมครับ?'));
  assert.equal(session(a.id), null);
  assert.equal(await answer(a.key, 'maybe'), false);
  assert.equal(await answer(a.key, 'yes'), false);
  assert.match(S.load(a.key).detail, /ส่งไม่ได้/);
  assert.equal(S.load(a.key).ask, '');
});
test('long commands are recognised', () => {
  assert.equal(commandSort('cd x && FOO=1 npm run build')[0], 'build');
  assert.equal(commandSort('python3 -m pytest -q')[0], 'test');
  assert.equal(commandSort('ls'), null);
});
test('clearing takes away what is over, and nothing else', () => {
  const file = path.join(box, 'clear.mp4'); fs.writeFileSync(file, 'x');
  const old = S.now() - 5000, ids = () => S.list(S.tasksDir()).map(f => path.basename(f, '.json')).filter(x => x.startsWith('z-')).sort();
  S.save('z-done', { status: 'done', file }); S.save('z-fail', { status: 'fail' }); S.save('z-run', { status: 'run', kind: 'claude' }); S.save('z-wait', { status: 'wait', kind: 'claude' }); S.save('z-stale', { status: 'run', kind: 'claude' });
  S.writeJson(S.taskFile('z-stale'), { ...S.load('z-stale'), updated: old });
  S.mate('z-stale', 'mcp', 'chrome', { type: 'chrome', name: 'Chrome' });
  clear();
  assert.deepEqual(ids(), ['z-run', 'z-wait']); assert.ok(fs.existsSync(file)); assert.ok(!S.list(S.teamDir()).some(f => path.basename(f).startsWith('z-stale-')));
});
