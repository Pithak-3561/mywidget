'use strict';
// Draws the window with made-up jobs into shots/*.png: node test/shots.js
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const box = fs.mkdtempSync(path.join(os.tmpdir(), 'mywidget-shots-')), out = path.join(__dirname, '..', 'shots');
process.env.MYWIDGET_HOME = box;
const S = require('../src/store');
fs.mkdirSync(out, { recursive: true });
const file = n => { const f = path.join(box, n); fs.writeFileSync(f, Buffer.alloc(1.4e6)); return f; };
const songs = [1, 2].map(i => file(`ตัวอย่างเพลง_แบบ${i}.mp4`)), q = 'ให้ผม commit hook.js กับ ui.js แล้ว push ขึ้น GitHub เลยไหมครับ?';
const at = S.now() - 400;
S.save('claude-a', { title: 'ปรับหน้าตา widget', detail: q, ask: q, status: 'wait', kind: 'claude', project: 'mywidget', started: at, git: { kind: 'github', name: 'GitHub', host: 'github.com', path: 'someone/mywidget' } });
S.save('claude-b', { title: 'แก้เพลงนะ ไม่ต้องแก้เนื้อหา', detail: 'เลือกแบบไหนดีครับ แล้วให้ผมเริ่มเรนเดอร์ v9 แบบ 4K ด้วยเพลงนั้นเลยไหม?', status: 'wait', kind: 'claude', project: '2026', started: at - 1, files: songs, file: songs[0] });
S.save('claude-c', { title: 'แก้ระบบอนุมัติ', detail: 'กำลังแก้ไฟล์ order.js', status: 'run', kind: 'claude', project: 'shop', started: at - 2, git: { kind: 'gitlab-own', name: 'บริษัท', host: 'git.example.com', path: 'team/shop' } });
S.mate('claude-c', 'agent', 'x1', { type: 'Explore', name: 'สำรวจโค้ด' }); S.mate('claude-c', 'watch', 'w1', { type: 'watch', name: 'เฝ้า build' }); S.mate('claude-c', 'mcp', 'chrome', { type: 'chrome', name: 'Chrome', status: 'idle' });
S.save('render', { title: 'เรนเดอร์วิดีโอ', detail: 'เฟรม 1,205 จาก 4,820', status: 'run', kind: 'gen', done: 25, total: 100, started: at });
S.save('cmd-1', { title: 'npm run build', detail: 'กำลังรันคำสั่ง', status: 'run', kind: 'cmd', sort: 'build', project: 'shop', started: at + 380 });

const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const extra = process.platform === 'linux' ? ['--no-sandbox'] : [];
const one = ([name, ...flags]) => new Promise(ok => {
  const p = spawn(require('electron'), [...extra, path.join(__dirname, '..'), ...flags, '--shot', path.join(out, name + '.png')], { env, stdio: ['ignore', 'inherit', 'inherit'] });
  const t = setTimeout(() => p.kill(), 40000);
  p.on('close', c => { clearTimeout(t); console.log(name, c === 0 ? 'ok' : `failed (${c})`); ok(c === 0); });
});
Promise.all([['cards'], ['fold', '--fold'], ['bare', '--fold', '--bare'], ['update', '--update', '9.9.9'], ['update-bare', '--fold', '--bare', '--update', '9.9.9']].map(one)).then(r => { fs.rmSync(box, { recursive: true, force: true }); process.exitCode = r.every(Boolean) ? 0 : 1; });
