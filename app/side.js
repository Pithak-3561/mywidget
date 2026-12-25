'use strict';
/* global Icons, widget */
window.addEventListener('error', e => { window.failed = String(e.error?.stack || e.message); });
const $ = id => document.getElementById(id), kind = location.hash === '#sys' ? 'sys' : 'quota';
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
function art(e, svg) { e.innerHTML = svg; return e; }
const pair = (a, b, cls = 'pair') => { const r = el('div', cls); r.append(a, b); return r; };
const heat = v => (v >= 90 ? 'hot' : v >= 75 ? 'warm' : '');
function bar(v, cls) { const t = el('div', `track ${cls} ${heat(v)}`), i = el('i'); i.style.width = `${Math.min(100, Math.max(0, v))}%`; t.append(i); return t; }
const size = b => (b >= 2 ** 40 ? `${(b / 2 ** 40).toFixed(1)} TB` : b >= 2 ** 30 ? `${(b / 2 ** 30).toFixed(1)} GB` : b >= 2 ** 20 ? `${Math.round(b / 2 ** 20)} MB` : `${Math.round(b / 1024)} KB`);
const title = (icon, text, cls) => { const h = el('h3', cls); h.append(art(el('span'), Icons.character(icon, 22)), el('span', '', text)); return h; };
const fit = () => widget.size($('box').getBoundingClientRect().height);

function machine() {
  const old = {}, tiles = el('div', 'gauges');
  for (const [k, name] of [['cpu', 'CPU'], ['ram', 'RAM'], ['gpu', 'การ์ดจอ'], ['disk', 'ดิสก์']]) {
    const t = { root: el('div', `box ${k}`), v: el('strong', '', '–'), g: el('div', 'graph'), s: el('small', '', ' '), past: [] };
    t.root.append(pair(title(k, name), t.v), t.g, t.s); tiles.append(t.root); old[k] = t;
  }
  const net = el('div', 'box net'), speed = el('small'), drives = el('div'), procs = el('div', 'box procs'), more = el('button', 'wide', widget.mac ? 'เปิด Activity Monitor' : 'เปิดตัวจัดการงาน');
  net.append(pair(title('net', 'อินเทอร์เน็ต'), speed), drives);
  more.addEventListener('click', () => widget.tasks());
  $('body').append(tiles, net, procs, more);
  const set = (k, v, text) => {
    const t = old[k], none = v === undefined || v === null;
    t.v.textContent = none ? '–' : `${Math.round(v)}%`; t.v.className = none ? '' : heat(v); t.s.textContent = text; t.s.title = text;
    if (none) return;
    t.past.push(Math.min(100, Math.max(0, v))); if (t.past.length > 30) t.past.shift();
    const p = t.past.map((y, i) => `${(146 - (t.past.length - 1 - i) * 146 / 29).toFixed(1)} ${(34 - y * 0.31).toFixed(1)}`);
    art(t.g, `<svg viewBox="0 0 146 36" preserveAspectRatio="none" height="36"><path class="fill" d="M${p.join('L')}L146 36L${p[0].split(' ')[0]} 36z"/><path class="line" d="M${p.join('L')}"/></svg>`);
  };
  widget.onState(d => {
    set('cpu', d.cpu, `${d.cores} เธรดประมวลผล`);
    set('ram', d.ram, `${(d.ramUsed / 2 ** 30).toFixed(1)} / ${Math.round(d.ramTotal / 2 ** 30)} GB`);
    set('gpu', d.gpu, d.gpu === undefined ? 'ไม่พบข้อมูลการ์ดจอ' : `${d.temp}°C · ${(d.vUsed / 1024).toFixed(1)} / ${Math.round(d.vTotal / 1024)} GB`);
    set('disk', d.disk, d.disk === undefined ? 'ไม่มีข้อมูล' : `อ่าน ${size(d.diskRead)} เขียน ${size(d.diskWrite)}`);
    speed.textContent = `ดาวน์โหลด ${size(d.down)}/s   อัปโหลด ${size(d.up)}/s`;
    drives.replaceChildren(...d.drives.flatMap(v => { const u = 100 * (1 - v.free / v.total); return [pair(el('span', '', `ไดรฟ์ ${v.n}`), el('small', '', `เหลือ ${size(v.free)} จาก ${size(v.total)}`)), bar(u, 'thin')]; }));
    const line = (...c) => { const r = el('div', 'proc'); r.append(...c); return r; };
    procs.replaceChildren(line(el('b', '', 'โปรแกรมที่ใช้ทรัพยากรมากที่สุด'), el('small', '', 'CPU'), el('small', '', 'RAM')), ...d.top.map(p => line(el('span', '', p.k > 1 ? `${p.n}  (${p.k})` : p.n), el('span', p.c >= 25 ? 'warm' : '', `${p.c.toFixed(1)}%`), el('small', '', size(p.m)))));
    fit();
  });
}

function quota() {
  const make = (cls, name, logo) => { const c = { root: el('div', `box ${cls}`), tag: el('small'), rows: el('div'), note: el('small', 'note', 'กำลังตรวจสอบ...') }, h = el('h3'); h.append(art(el('span'), logo), el('span', '', name)); c.root.append(pair(h, c.tag), c.rows, c.note); return c; };
  const cl = make('claude', 'Claude', Icons.character('claude', 24)), mg = make('magnific', 'Magnific', Icons.character('magnific', 24)), again = el('button', 'wide', 'ตรวจสอบอีกครั้ง');
  mg.root.hidden = true;
  again.addEventListener('click', () => widget.again());
  $('body').append(cl.root, mg.root, again);
  const show = (c, r, help) => {
    if (!r.rows.length) { c.note.textContent = c.ok ? 'ตรวจสอบไม่สำเร็จ ตัวเลขด้านบนเป็นค่าครั้งก่อน' : help; return; }
    c.ok = true; c.tag.textContent = r.tag || ''; c.note.textContent = `อัปเดตเมื่อ ${r.at} น.`;
    c.rows.replaceChildren(...r.rows.flatMap(x => [pair(el('span', '', x.name), el('strong', heat(x.used), x.value || `ใช้ไป ${Math.round(x.used)}%`)), bar(x.used, ''), ...(x.note ? [el('small', 'when', x.note)] : [])]));
  };
  widget.onState(d => {
    if (d.busy !== undefined) { again.disabled = d.busy; if (d.busy) for (const c of [cl, mg]) c.note.textContent = 'กำลังตรวจสอบ...'; }
    if (d.mg !== undefined) mg.root.hidden = !d.mg;
    if (d.cl) show(cl, d.cl, 'ตรวจสอบไม่สำเร็จ โปรดเข้าสู่ระบบ Claude Code แล้วลองอีกครั้ง');
    if (d.mgr) show(mg, d.mgr, 'ตรวจสอบไม่สำเร็จ โปรดเชื่อมต่อ Magnific ผ่านคำสั่ง /mcp ใน Claude Code แล้วลองอีกครั้ง');
    fit();
  });
}

art($('face'), Icons.character(kind === 'sys' ? 'pc' : 'quota', 27));
$('sum').textContent = kind === 'sys' ? 'สถานะเครื่อง' : 'โควตาและเครดิต';
$('shut').addEventListener('click', () => widget.closeSide());
$('head').addEventListener('pointerdown', e => { if (e.button === 0 && !e.target.closest('button')) { $('head').setPointerCapture(e.pointerId); widget.drag(true); } });
for (const k of ['pointerup', 'pointercancel']) $('head').addEventListener(k, () => widget.drag(false));
if (kind === 'sys') machine(); else quota();
fit();
