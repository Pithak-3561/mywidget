'use strict';
// Recognises long commands and dev servers started in any terminal, from the list of running programs.
const fs = require('fs');
const path = require('path');
const S = require('./store');
const { short } = require('./question');

const TOOLS = new Set(['node', 'dotnet', 'docker', 'java', 'cargo', 'go', 'bun', 'php', 'python', 'python3', 'Python', 'pytest', 'pip', 'npm', 'pnpm', 'yarn', 'npx', 'uvicorn', 'flask', 'streamlit', 'deno', 'gunicorn', 'hypercorn']);
const THROUGH = new Set([...TOOLS, 'cmd', 'sh']);
const re = s => new RegExp(s, 'i');
const STAY = '(?!(?:\\S*:)?(?:dev|start|serve|watch|preview|storybook)\\b)';
const NPM = '(?:npm-cli\\.js|^npm)"?\\s+'; // npm names its process "npm run build" on a Mac
const RULES = [
  ['npm', NPM + `((?:run(?:-script)?\\s+${STAY}\\S|(?:test|t|ci|install|i|update)\\b).*)$`],
  ['pnpm', `pnpm(?:\\.[cm]?js)"?\\s+((?:run\\s+${STAY}\\S|(?:build|test|install|i|lint)\\b).*)$`],
  ['yarn', `yarn(?:\\.[cm]?js)?"?\\s+((?:run\\s+${STAY}\\S|(?:build|test|install|lint)\\b).*)$`],
  ['', '[\\\\/](?<t>vite|next|nuxt|nuxi|astro|ng|webpack|vue-cli-service)(?:\\.[cm]?js)?"?\\s+(build.*)$'],
  ['playwright', 'playwright(?:[\\\\/]test)?[\\\\/]cli\\.js"?\\s+(test(?:\\s.*)?)$'],
  ['', '[\\\\/](?<t>vitest|jest|eslint|tsc|prettier)(?:\\.[cm]?js)?"?((?:\\s+(?!--watch|-w\\b)\\S+)*)$'],
  ['php artisan', '\\bartisan"?\\s+((?:test|migrate|db:seed)\\b.*)$'],
  ['', '[\\\\/](?<t>pest|phpunit|paratest|pint|phpstan)(?:\\.phar)?"?((?:\\s.*)?)$'],
  ['composer', 'composer(?:\\.phar)?"?\\s+((?:install|update|require|test|(?:run(?:-script)?\\s+)?(?:lint|test|ci|build|types)\\S*)\\b.*)$'],
  ['', '-m\\s+(?<t>pytest|pip)((?:\\s+(?!list|show|--version)\\S+)*)$'],
  ['', '(?:^|[\\\\/"])(?<t>pytest)(?:\\.exe)?"?((?:\\s.*)?)$'],
  ['', '(?:^|[\\\\/"])(?<t>pip|dotnet|cargo|go|bun)(?:\\.exe)?"?\\s+((?:run\\s+)?(?:build|publish|test|restore|install|clippy)\\b.*)$'],
  ['docker', 'docker(?:\\.exe)?"?\\s+((?:buildx\\s+|compose\\s+(?:-\\S+\\s+\\S+\\s+)*)?build\\b.*)$'],
  ['gradle', 'GradleWrapperMain"?\\s+(.*\\b(?:build|assemble|bundle|test)\\w*.*)$'],
].map(([t, r]) => [t, re(r)]);
function label(cmd) {
  for (const [t, r] of RULES) { const m = r.exec(cmd); if (m) return `${t || m.groups.t} ${m.at(-1).trim()}`.trim(); }
  return '';
}
const SORTS = [['db', /migrate|db:seed/], ['install', /^(npm|pnpm|yarn|bun) (ci|install|i|update)\b|^composer (install|update|require)|^pip |restore|^cargo install/], ['types', /types?\b|^tsc/], ['lint', /lint|format|prettier|pint|phpstan|clippy/], ['test', /test|pest|phpunit|jest|playwright/], ['build', /build|publish|bundle|assemble/]];
const sortOf = l => { if (/^docker /.test(l)) return 'build'; const w = l.split(/\s+/).slice(0, 3).join(' '); return (SORTS.find(s => s[1].test(w)) || ['run'])[0]; };

const SERVE = [
  ['php', '\\bartisan"?\\s+serve\\b'], ['php', 'php(?:\\.exe)?"?\\s+(?:-\\S+\\s+)*-S\\s'],
  ['py', 'manage\\.py"?\\s+runserver|\\b(?:uvicorn|hypercorn|gunicorn|streamlit)\\b|\\bflask\\b.*\\brun\\b|-m\\s+http\\.server'],
  ['vite', '[\\\\/]vite(?:\\.js)?"?(?:\\s+(?!build|optimize)\\S+)*\\s*$'],
  ['node', '[\\\\/](?:next|nuxt|nuxi|astro|ng|webpack|webpack-dev-server|vue-cli-service|nodemon)(?:\\.[cm]?js)?"?\\s+(?:dev|start|serve|preview)\\b'],
  ['web', 'dotnet(?:\\.exe)?"?\\s+(?:run|watch)\\b|\\bgo(?:\\.exe)?"?\\s+run\\b|spring-boot:run|\\bbootRun\\b'],
  ['node', '(?:npm-cli|pnpm|yarn|^npm)(?:\\.[cm]?js)?"?\\s+(?:run(?:-script)?\\s+)?(?:\\S*:)?(?:dev|start|serve|preview|storybook)\\b'],
  ['node', '\\bbun(?:\\.exe)?"?\\s+(?:run\\s+)?(?:dev|start|serve)\\b'],
].map(([k, r]) => [k, re(r)]);
const serves = cmd => (SERVE.find(s => s[1].test(cmd)) || [''])[0];

// a program and those that started it, nearest first; a parent younger than its child is another program with the same number
function* line(procs, pid) {
  let p = procs.get(pid), born = Infinity;
  for (let n = 0; n < 15 && p && p.born <= born + 1; n++) { yield p; born = p.born; p = procs.get(p.ppid); }
}
const CLAUDE = /[\\/]claude-code[\\/]|^claude\b/;
// false for what Claude, `mywidget run` or another long command started: those have a card already
function own(procs, p) {
  return ![...line(procs, p.pid)].slice(1).some(q => q.name === 'claude' || CLAUDE.test(q.cmd) || /mywidget(\.js)?"?\s+run\s/.test(q.cmd) || (TOOLS.has(q.name) && label(q.cmd)));
}
// the project folder: known on a Mac, otherwise read from full paths in the command and in what it started
function folder(procs, pid) {
  const p = procs.get(pid);
  if (!p) return '';
  if (p.cwd) return p.cwd;
  const kids = id => [...procs.values()].filter(q => q.ppid === id), first = kids(pid);
  for (const q of [p, ...first, ...first.flatMap(k => kids(k.pid))]) {
    for (const [, f] of q.cmd.matchAll(/(?<!\w)([a-z]:[\\/](?:(?!\.exe)[^"<>|:*?])+?)[\\/]+(?:node_modules|vendor)[\\/]/gi)) if (!/nodejs|AppData[\\/]Roaming|_npx|Program Files|ProgramData|[\\/]\.$/i.test(f)) return path.normalize(f);
  }
  return '';
}

// what listens on each port and was started as a dev server; `root` is the topmost command, the one to stop or start again
function servers({ procs, ports }) {
  const out = new Map();
  for (const [port, pid] of ports) {
    if (port >= 49152 || port === 9229 || port === 9230 || out.has(port)) continue; // random and debugger ports
    let o = null;
    for (const p of line(procs, pid)) {
      if (p.pid !== pid && !THROUGH.has(p.name)) break;
      if (p.name === 'cmd' || p.name === 'sh') { if (o && /MYWIDGET=1/.test(p.cmd)) { o.root = p.pid; o.born = p.born; break; } continue; }
      const k = serves(p.cmd);
      if (k) { o ??= { kind: k }; o.root = p.pid; o.born = p.born; o.cmd = p.cmd; }
    }
    if (!o) continue;
    const dir = folder(procs, pid) || folder(procs, o.root);
    out.set(port, { ...o, port, dir, project: dir ? path.basename(dir) : '' });
  }
  return [...out.values()];
}
// the command that brings a server back, or '' when its folder or script is not certain
function again(o) {
  const has = f => fs.existsSync(path.join(o.dir, f));
  if (!o.dir) return '';
  const m = /(?:npm-cli\.js|^npm)"?\s+(?:run(?:-script)?\s+)?([\w:.-]+)/i.exec(o.cmd);
  if (m) return S.readJson(path.join(o.dir, 'package.json')).scripts?.[m[1]] ? o.cmd : '';
  if (o.kind === 'php') return !has('artisan') ? '' : /\bartisan"?\s+serve\b/i.test(o.cmd) ? o.cmd : /resources[\\/]server\.php/i.test(o.cmd) ? `php artisan serve --port=${o.port}` : '';
  return ['vite', 'node'].includes(o.kind) && /node_modules/.test(o.cmd) && has('package.json') ? o.cmd : '';
}

// web ports published by containers; databases, queues and mail are left out because a browser cannot open them
const NOT_WEB = new Set([21, 22, 25, 53, 110, 143, 465, 587, 993, 995, 1025, 1433, 1521, 2181, 3306, 3307, 33060, 5432, 5672, 6379, 6380, 9042, 9092, 11211, 27017, 50000]);
function containers(text) {
  const out = new Map();
  for (const l of String(text || '').split('\n')) {
    const [name, ports] = l.trim().split('|');
    for (const [, a, b] of String(ports || '').matchAll(/:(\d+)->(\d+)\/tcp/g)) if (!NOT_WEB.has(+b)) out.set(+a, { port: +a, kind: 'docker', name, project: `${name} (Docker)` });
  }
  return [...out.values()];
}

// Cards for long commands. Shorter than 3 seconds: never shown.
class Commands {
  constructor() { this.seen = new Set(); this.jobs = new Map(); }
  history() { return S.readJson(path.join(S.home(), 'runs.json')); }
  update({ procs, over }, now = S.now()) {
    for (const p of procs.values()) {
      const key = `${p.pid}/${p.born}`;
      if (this.seen.has(key) || !TOOLS.has(p.name)) continue;
      this.seen.add(key);
      const l = label(p.cmd);
      if (l && own(procs, p)) this.jobs.set(p.pid, { pid: p.pid, born: p.born, title: short(l, 90), sort: sortOf(l), dir: '', card: '', last: 0 });
    }
    for (const k of this.seen) if (!procs.has(+k.split('/')[0])) this.seen.delete(k);
    for (const j of this.jobs.values()) {
      const s = now - j.born, gone = over.has(j.pid) || procs.get(j.pid)?.born !== j.born;
      if (!j.dir && !gone) j.dir = folder(procs, j.pid);
      if (!j.card && s >= 3 && !gone) {
        j.last = Number(this.history()[`${j.dir}|${j.title}`]) || 0;
        const n = 'cmd-p-' + S.safe(`${j.dir}-${j.title}`.toLowerCase(), 200).slice(-90); // the same command again takes over its old card
        j.card = [...this.jobs.values()].some(x => x.card === n) ? `${n}-${j.pid}` : n;
        S.remove(j.card);
      }
      if (gone) this.jobs.delete(j.pid);
      if (!j.card) continue;
      if (!gone) this.save(j, { status: 'run', detail: j.last < 3 ? 'กำลังรันคำสั่ง' : s < j.last ? 'กำลังรัน ประมาณเวลาจากครั้งก่อน' : 'ใช้เวลานานกว่าครั้งก่อน', ...(j.last >= 3 ? { total: j.last, done: Math.min(s, j.last * 0.95), eta: Math.max(0, j.last - s) } : {}) });
      else this.end(j, s, over.get(j.pid));
    }
  }
  save(j, more) { S.save(j.card, { title: j.title, kind: 'cmd', sort: j.sort, project: j.dir ? path.basename(j.dir) : '', started: j.born, ...more }); }
  end(j, s, code) {
    const full = j.last >= 3 ? { total: j.last, done: j.last, eta: 0 } : {};
    if (code === 0) {
      const h = this.history(), k = `${j.dir}|${j.title}`;
      delete h[k]; h[k] = Math.round(s * 10) / 10;
      S.writeJson(path.join(S.home(), 'runs.json'), Object.fromEntries(Object.entries(h).slice(-200)));
      return this.save(j, { status: 'done', detail: 'รันสำเร็จ', ...full });
    }
    if (code === null || code === undefined) return this.save(j, { status: 'done', detail: 'คำสั่งจบแล้ว', ...full });
    this.save(j, { status: 'fail', eta: 0, detail: [-1073741510, 3221225786].includes(code) ? 'ยกเลิกแล้ว' : `ไม่สำเร็จ (รหัส ${code}) ดูข้อความในหน้าต่างคำสั่ง` });
  }
}
module.exports = { TOOLS, label, sortOf, serves, servers, containers, again, own, folder, line, Commands };
