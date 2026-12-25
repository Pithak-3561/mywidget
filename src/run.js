'use strict';
// Run any command and show it in the widget. The % is a guess from how long the same command took last time in this folder.
const { spawn } = require('child_process');
const path = require('path');
const S = require('./store');
const { commandSort } = require('./commands');
const { short } = require('./question');

function run(args) {
  const quote = a => (process.platform === 'win32' ? (/[\s&|<>^()"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a) : /^[\w@%+=:,./-]+$/.test(a) ? a : `'${a.replace(/'/g, `'\\''`)}'`);
  const cmd = args.length === 1 ? args[0] : args.map(quote).join(' ');
  const file = path.join(S.home(), 'runs.json'), key = `${process.cwd()}|${cmd}`, last = S.readJson(file)[key], t0 = Date.now(), id = `cmd-${t0}-${process.pid}`;
  const base = { title: short(cmd, 90), kind: 'cmd', sort: (commandSort(cmd) || ['run'])[0], project: path.basename(process.cwd()) };
  const show = kw => { try { S.save(id, { ...base, ...kw }); } catch { /* the widget must never break the command itself */ } };
  const tick = () => {
    const s = (Date.now() - t0) / 1000;
    show({ status: 'run', detail: 'กำลังรันคำสั่ง', ...(last >= 3 ? { done: Math.min(s, last * 0.95), total: last, eta: Math.max(0, last - s), detail: s < last ? 'กำลังรัน ประมาณเวลาจากครั้งก่อน' : 'ใช้เวลานานกว่าครั้งก่อน' } : {}) });
  };
  tick();
  const timer = setInterval(tick, 2000);
  let stopped = false;
  process.on('SIGINT', () => { stopped = true; }); // Ctrl+C reaches the command too; wait for it to end
  const p = spawn(cmd, { shell: true, stdio: 'inherit' });
  return new Promise(ok => {
    p.on('error', () => {});
    p.on('close', code => {
      clearInterval(timer);
      const s = (Date.now() - t0) / 1000;
      if (code === 0 && !stopped) {
        const h = S.readJson(file); delete h[key]; h[key] = Math.round(s * 10) / 10;
        try { S.writeJson(file, Object.fromEntries(Object.entries(h).slice(-200))); } catch { /* only a guess is lost */ }
        show({ status: 'done', detail: 'รันสำเร็จ', eta: 0, ...(last ? { done: last, total: last } : {}) });
      } else show({ status: 'fail', eta: 0, detail: stopped ? 'ยกเลิกแล้ว' : `ไม่สำเร็จ (รหัส ${code}) ดูข้อความในหน้าต่างคำสั่ง` });
      ok(code ?? (stopped ? 130 : 1));
    });
  });
}
module.exports = { run };
