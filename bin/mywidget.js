#!/usr/bin/env node
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');
const S = require('../src/store');
const settings = require('../src/settings');
const { open } = require('../src/launch');

const HELP = `mywidget: หน้าต่างเล็กที่แสดงงานของ Claude Code

  mywidget install            ใส่ hook ให้ Claude Code แล้วเปิด widget
                              (--replace-old  เอา hook ของ widget รุ่น Python ออกด้วย)
  mywidget uninstall          เอา hook ออกและปิด widget (--purge  ลบข้อมูลงานและค่าที่ตั้งไว้ด้วย)
  mywidget start | stop       เปิด | ปิด widget
  mywidget status             ดูว่าติดตั้งครบไหม
  mywidget update             โหลดรุ่นล่าสุดจาก GitHub
  mywidget run <คำสั่ง>         รันคำสั่งและแสดงใน widget เช่น mywidget run npm run build
  mywidget set <id> --title "..." [--detail "..."] [--done 30 --total 100] [--eta วินาที]
                    [--status run|wait|done|fail] [--file ผลงาน.mp4] [--kind gen|ai]
  mywidget remove <id>        ลบงานออกจาก widget
`;

function options(args) {
  const o = {}, names = ['title', 'detail', 'done', 'total', 'eta', 'status', 'file', 'kind'];
  for (let i = 0; i < args.length; i += 2) {
    const k = args[i].replace(/^--/, ''), v = args[i + 1];
    if (!args[i].startsWith('--') || !names.includes(k) || v === undefined) throw new Error(`ไม่รู้จัก ${args[i]}`);
    o[k] = ['done', 'total', 'eta'].includes(k) ? Number(v) : v;
    if (Number.isNaN(o[k])) throw new Error(`--${k} ต้องเป็นตัวเลข`);
  }
  if (o.status && !['run', 'wait', 'done', 'fail'].includes(o.status)) throw new Error('--status ต้องเป็น run, wait, done หรือ fail');
  if (o.file) o.file = path.resolve(o.file);
  if (o.kind) o.kind = o.kind === 'ai' ? 'claude' : 'gen';
  return o;
}

async function main([cmd, ...args]) {
  switch (cmd) {
    case 'install': {
      if (/[\\/]_npx[\\/]/.test(__dirname)) throw new Error('ติดตั้งให้อยู่ถาวรก่อน: npm install -g github:Pithak-3561/mywidget แล้วค่อยรัน mywidget install');
      require('electron'); // downloads the window engine the first time
      const backup = settings.install({ replaceOld: args.includes('--replace-old') });
      console.log(`ใส่ hook ใน ${settings.file()} แล้ว${backup ? `\nสำรองไฟล์เดิมไว้ที่ ${backup}` : ''}`);
      if (settings.status().old) console.log('พบ hook ของ widget รุ่น Python อยู่ด้วย ถ้าไม่ใช้แล้ว รัน: mywidget install --replace-old');
      if (!args.includes('--no-start')) open();
      console.log('เปิด Claude Code ใหม่ แล้วงานจะขึ้นใน widget เอง');
      return 0;
    }
    case 'uninstall': {
      const backup = settings.uninstall();
      open({ quit: true });
      if (args.includes('--purge')) require('fs').rmSync(S.home(), { recursive: true, force: true });
      console.log(`เอา hook ออกแล้ว${backup ? ` (สำรองไว้ที่ ${backup})` : ''}\nลบโปรแกรม: npm uninstall -g mywidget`);
      return 0;
    }
    case 'start': open(); return 0;
    case 'stop': open({ quit: true }); return 0;
    case 'status': {
      const s = settings.status();
      console.log(`รุ่น      ${require('../package.json').version}\nhook     ${s.installed}/${s.of}${s.installed && !s.current ? ' (ชี้ไปที่อื่น รัน mywidget install อีกครั้ง)' : ''}${s.old ? '\n         มี hook ของรุ่น Python อยู่ด้วย' : ''}\nข้อมูล    ${S.home()}\nงาน      ${S.list(S.tasksDir()).length} รายการ`);
      return s.installed === s.of && s.current ? 0 : 1;
    }
    case 'update': {
      open({ quit: true }); // Windows cannot replace a program that is running
      await new Promise(r => setTimeout(r, 2500));
      const r = spawnSync('npm', ['install', '-g', 'github:Pithak-3561/mywidget'], { stdio: 'inherit', shell: process.platform === 'win32' });
      if (r.status === 0) open();
      return r.status ?? 1;
    }
    case 'run': if (!args.length) break; return require('../src/run').run(args);
    case 'set': if (!args[0] || args[0].startsWith('--')) break; S.save(args[0], options(args.slice(1))); return 0;
    case 'remove': if (!args[0]) break; S.remove(args[0]); return 0;
    case undefined: case 'help': case '--help': case '-h': console.log(HELP); return 0;
    case '--version': case '-v': console.log(require('../package.json').version); return 0;
  }
  console.error(HELP);
  return 2;
}
main(process.argv.slice(2)).then(c => { process.exitCode = c; }, e => { console.error('ไม่สำเร็จ: ' + e.message); process.exitCode = 1; });
