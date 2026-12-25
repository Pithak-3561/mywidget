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
S.save('claude-d', { title: 'ทำสรุปเสร็จแล้ว', detail: 'ส่งคำตอบให้คุณแล้ว', status: 'done', kind: 'claude', project: 'shop', started: at - 3 });
S.save('render', { title: 'เรนเดอร์วิดีโอ', detail: 'เฟรม 1,205 จาก 4,820', status: 'run', kind: 'gen', done: 25, total: 100, started: at });
S.save('cmd-1', { title: 'npm run build', detail: 'กำลังรันคำสั่ง', status: 'run', kind: 'cmd', sort: 'build', project: 'shop', started: at + 380 });

fs.writeFileSync(path.join(box, 'sample.json'), JSON.stringify({
  added: [{ name: 'notion', kind: 'mcp' }, { name: 'x', kind: 'skill' }],
  web: [{ port: 8000, kind: 'php', project: 'shop', busy: '' }, { port: 5173, kind: 'vite', project: 'shop', busy: '' }, { port: 8081, kind: 'docker', project: 'phpmyadmin (Docker)', busy: '' }],
  sys: [30, 55, 42, 76].map(v => ({ cores: 16, cpu: v, ram: 52, ramUsed: 17e9, ramTotal: 34e9, gpu: v / 2, temp: 43, vUsed: 1334, vTotal: 8188, disk: v / 3, diskRead: 2e7, diskWrite: 3e6, down: 363000, up: 31000, drives: [{ n: 'C:', free: 56e9, total: 998e9 }, { n: 'D:', free: 250e9, total: 500e9 }], top: [{ n: 'Code', c: 26.1, m: 2.1e9, k: 20 }, { n: 'claude', c: 2.2, m: 1.6e9, k: 8 }] })),
  set: [{ version: '1.2.3', on: { fold: true, tuck: true, top: true, watch: true, checkUpdate: false } }],
  mcp: [{ tab: 'mcp', list: { mcp: [{ id: 'a', kind: 'mcp', name: 'magnific', note: 'mcp.magnific.com  ·  ทุกโปรเจกต์', can: true }, { id: 'b', kind: 'mcp', name: 'premiere-pro', note: 'รันในเครื่อง  ·  ทุกโปรเจกต์', can: true }, { id: 'c', kind: 'mcp', name: 'Claude in Chrome', note: 'ส่วนขยายของ Chrome  ·  ถอนที่หน้าส่วนขยาย', web: 'chrome' }], plugin: [], skill: [] }, found: { state: { magnific: 'ok' }, connectors: [...['Google Docs', 'Slack', 'fb-meta'].map(n => ({ id: n, kind: 'mcp', name: n, note: 'Connector ของบัญชี claude.ai', web: 'connectors', st: 'ok' })), { id: 'd', kind: 'mcp', name: 'Notion', note: 'Connector ของบัญชี claude.ai', web: 'connectors', st: 'login' }] }, ask: 'b' }],
  speed: [{ busy: true, last: null }, { busy: false, phase: 'done', ping: 4.1, down: 356.2, up: 107.4, used: 312e6, place: 'BKK' }],
  quota: [{ mg: true, cl: { at: '13:20', rows: [{ name: 'รอบ 5 ชั่วโมง', used: 28, note: 'เริ่มนับใหม่วันนี้ 16:40 น. (อีก 3 ชม. 16 นาที)' }, { name: 'รายสัปดาห์ (ทุกโมเดล)', used: 81, note: '' }] }, mgr: { at: '13:20', tag: 'แพ็กเกจ Premium', rows: [{ name: 'เครดิตคงเหลือ', used: 9, value: '218,591', note: 'ใช้ไป 21,409 จาก 240,000 (9%)' }] } }],
}));
S.mate("claude-c", "agent", "x2", { type: "Explore", name: "หา API", status: "done" }); S.mate("claude-c", "agent", "x3", { type: "Plan", name: "วางแผน" });
S.mate('claude-c', 'mcp', 'supabase', { type: 'supabase', name: 'Supabase', status: 'run' }, 3); S.mate('claude-c', 'mcp', 'magnific', { type: 'magnific', name: 'Magnific', status: 'idle' }, 1); S.mate('claude-c', 'cmd', 't1', { type: 'test', name: 'npm test', status: 'run' });

const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
const extra = process.platform === 'linux' ? ['--no-sandbox'] : [];
const one = ([name, ...flags]) => new Promise(ok => {
  const p = spawn(require('electron'), [...extra, path.join(__dirname, '..'), ...flags, '--shot', path.join(out, name + '.png')], { env, stdio: ['ignore', 'inherit', 'inherit'] });
  const t = setTimeout(() => p.kill(), 40000);
  p.on('close', c => { clearTimeout(t); console.log(name, c === 0 ? 'ok' : `failed (${c})`); ok(c === 0); });
});
Promise.all([['cards'], ['fold', '--fold'], ['bare', '--fold', '--bare'], ['update', '--update', '9.9.9'], ['sys', '--side', 'sys'], ['quota', '--side', 'quota'], ['speed', '--side', 'speed'], ['set', '--side', 'set'], ['set-mcp', '--side', 'mcp'], ['update-bare', '--fold', '--bare', '--update', '9.9.9']].map(one)).then(r => { fs.rmSync(box, { recursive: true, force: true }); process.exitCode = r.every(Boolean) ? 0 : 1; });
