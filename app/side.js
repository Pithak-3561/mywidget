'use strict';
/* global Icons, widget */
window.addEventListener('error', e => { window.failed = String(e.error?.stack || e.message); });
const $ = id => document.getElementById(id), kind = { '#sys': 'sys', '#set': 'set', '#speed': 'speed' }[location.hash] || 'quota';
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
  const go = el('button', 'small', 'Speedtest'); go.title = 'วัดความเร็วอินเทอร์เน็ตในหน้าต่างใหม่'; go.addEventListener('click', () => widget.speed());
  net.append(pair(title('net', 'อินเทอร์เน็ต'), go), speed, drives);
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

function speed() {
  const dial = el('div', 'box dial'), tiles = el('div', 'trio'), note = el('p', 'hint'), go = el('button', 'wide'), t = {}, d = {};
  const ARC = Math.PI * 80, path = 'M20 100a80 80 0 0 1 160 0', far = v => Math.min(1, Math.log10(1 + Math.max(0, v)) / 3); // 1000 Mbps fills the dial
  dial.append(art(el('div', 'arc'), `<svg viewBox="0 0 200 112" width="230" height="129" aria-hidden="true"><path class="rail" d="${path}"/><path class="fill" d="${path}" stroke-dasharray="${ARC}" stroke-dashoffset="${ARC}"/></svg>`), el('strong', 'big', '–'), el('small', 'unit', 'Mbps'), el('div', 'phase'), bar(0, 'thin'));
  dial.querySelector('.phase').setAttribute('role', 'status');
  for (const [k, name, unit] of [['ping', 'Ping', 'ms'], ['down', 'ดาวน์โหลด', 'Mbps'], ['up', 'อัปโหลด', 'Mbps']]) { t[k] = el('strong', '', '–'); const b = el('div', `box ${k}`); b.append(el('small', '', name), t[k], el('small', '', unit)); tiles.append(b); }
  go.addEventListener('click', () => (d.busy ? widget.speedStop() : widget.speed()));
  $('body').append(dial, tiles, note, go);
  const show = v => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2));
  widget.onState(x => {
    if (x.busy) for (const k of ['ping', 'down', 'up', 'now', 'used', 'part']) d[k] = 0;
    if (x.phase && x.phase !== d.phase) d.now = 0;
    Object.assign(d, x);
    const v = d.phase === 'done' ? d.down : d.now || 0;
    dial.className = `box dial ${d.phase === 'up' ? 'up' : ''}`;
    dial.querySelector('.fill').style.strokeDashoffset = ARC * (1 - far(v));
    dial.querySelector('.big').textContent = v ? show(v) : '–';
    dial.querySelector('.phase').textContent = { ping: 'กำลังวัด ping...', down: 'กำลังวัดดาวน์โหลด...', up: 'กำลังวัดอัปโหลด...', done: 'ความเร็วดาวน์โหลด', stopped: 'หยุดแล้ว', fail: 'ทดสอบไม่สำเร็จ โปรดตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง' }[d.phase] || '';
    const track = dial.querySelector('.track'); track.style.visibility = d.busy ? '' : 'hidden'; track.firstChild.style.width = `${({ ping: 0, down: 5, up: 52.5 }[d.phase] || 0) + 47.5 * (d.part || 0)}%`;
    t.ping.textContent = d.ping ? String(Math.max(1, Math.round(d.ping))) : '–'; for (const k of ['down', 'up']) t[k].textContent = d[k] ? show(d[k]) : '–';
    const l = d.last;
    note.textContent = d.phase === 'done' ? `เซิร์ฟเวอร์ Cloudflare${d.place ? ` (${d.place})` : ''}  ·  ใช้เน็ตไป ${Math.round(d.used / 1e6)} MB` : l ? `ครั้งก่อน ${new Date(l.at).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} น.  ·  ดาวน์โหลด ${show(l.down)}  อัปโหลด ${show(l.up)} Mbps` : 'วัดกับเซิร์ฟเวอร์ของ Cloudflare ใช้เน็ตไม่เกิน 460 MB';
    go.textContent = d.busy ? 'หยุด' : 'ทดสอบอีกครั้ง';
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

function settings() {
  const TABS = { main: 'ทั่วไป', mcp: 'MCP', plugin: 'ปลั๊กอิน', skill: 'Skills' }, tabs = el('div', 'tabs'), page = el('div', 'page');
  const s = { tab: 'main', on: {}, list: null, found: null, checking: false, ask: '', going: '', msg: null, look: '' };
  tabs.setAttribute('role', 'tablist');
  for (const [k, name] of Object.entries(TABS)) {
    const b = el('button', '', name); b.setAttribute('role', 'tab'); b.dataset.k = k;
    b.addEventListener('click', () => { Object.assign(s, { tab: k, ask: '', msg: null }); page.scrollTop = 0; draw(); });
    tabs.append(b);
  }
  $('body').append(tabs, page);
  const press = (cls, text, f, off) => { const b = el('button', cls, text); b.disabled = !!off; b.addEventListener('click', f); return b; };
  const names = (a, b, st) => { const n = el('span', 'names'), t = el('b'); if (st !== undefined) { const i = el('i', `led ${st}`); i.title = { ok: 'เชื่อมต่อแล้ว', login: 'ยังไม่ได้เข้าสู่ระบบ', bad: 'เชื่อมต่อไม่ได้' }[st] || 'ยังไม่ได้ตรวจ'; t.append(i); } t.append(a); n.append(t, el('small', '', b)); return n; };
  const line = (...c) => { const r = el('div', 'opt'); r.append(...c); return r; };

  function main() {
    const flip = (k, a, b) => { const r = el('button', 'opt'); r.setAttribute('role', 'switch'); r.setAttribute('aria-checked', String(!!s.on[k])); r.append(names(a, b), el('span', 'knob')); r.addEventListener('click', () => widget.change(k, !s.on[k])); return r; };
    return [
      flip('fold', 'ย่อเป็นไอคอนลอย', 'ชี้เมาส์ที่ไอคอนแล้วหน้าต่างกลับมา'),
      flip('tuck', 'ย่อไอคอนเว็บและ Docker รวมกัน', 'ซ้อนไว้หลังไอคอนงาน ชี้เมาส์แล้วกางออก'),
      flip('top', 'อยู่เหนือหน้าต่างอื่นเสมอ', 'ปิดแล้วหน้าต่างอื่นบังได้'),
      flip('watch', 'จับคำสั่งและเว็บในเครื่อง', 'build, test, dev server และ Docker'),
      flip('notice', 'แจ้งเมื่อมีของติดตั้งใหม่', 'MCP, ปลั๊กอิน และ Skills ไม่ว่าติดตั้งทางไหน'),
      flip('logos', 'โหลดโลโก้จากเว็บของบริการ', 'เฉพาะตัวที่ไม่มีโลโก้ในโปรแกรม'),
      flip('checkUpdate', 'ตรวจรุ่นใหม่เอง', 'ทุก 1 ชั่วโมง'),
      line(names(`รุ่น ${s.version || ''}`, { busy: 'กำลังตรวจ...', latest: 'เป็นรุ่นล่าสุดแล้ว', new: 'มีรุ่นใหม่ กดอัปเดตได้ที่หน้าต่างหลัก', fail: 'ตรวจไม่สำเร็จ ลองใหม่อีกครั้ง' }[s.look] || 'mywidget'), press('small', 'ตรวจรุ่นใหม่', () => { s.look = 'busy'; draw(); widget.look(); }, s.look === 'busy')),
      line(names('ตำแหน่งหน้าต่าง', 'ย้ายกลับไปมุมขวาบนของจอหลัก'), press('small', 'ย้ายกลับ', () => widget.corner())),
    ];
  }
  // a known logo, one of the widget's own drawings, or the first letters of the name
  function logo(x) {
    const own = /chrome/i.test(x.name) ? 'chrome' : /magnific/i.test(x.name) ? 'magnific' : /^(claude|cowork|meetings$)/i.test(x.name) ? 'claude' : '';
    if (own) return art(el('span', 'logo'), Icons.character(own, 28));
    if (x.mark) return art(el('span', 'logo plate'), `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="${x.mark[0]}" d="${x.mark[1]}"/></svg>`); // from logos.json
    if (x.img) { const s = el('span', 'logo'), i = el('img'); i.alt = ''; i.src = x.img; s.append(i); return s; }
    return art(el('span', 'logo'), Icons.helper({ kind: 'mcp', type: '', name: x.name }, 28));
  }
  function item(x) {
    const r = plain(x);
    r.prepend(logo(x));
    if (x.about) r.title = x.about;
    if (x.fresh && s.ask !== x.id) r.querySelector('b').append(el('span', 'fresh', 'ใหม่'));
    return r;
  }
  function plain(x) {
    const st = x.kind === 'mcp' ? x.st ?? s.found?.state[x.name] ?? '' : undefined;
    if (s.going === x.id) return line(names(x.name, 'กำลังถอนออก...', st));
    if (s.ask === x.id) return line(names(`ถอน ${x.name} ออกไหม?`, x.note), press('small sure', 'ถอนออก', () => { Object.assign(s, { going: x.id, ask: '', msg: null }); draw(); widget.takeOut(x.id); }), press('small', 'ยกเลิก', () => { s.ask = ''; draw(); }));
    const act = x.web ? press('small', 'จัดการ', () => widget.manage(x.web)) : x.can ? press('small out', 'ถอนออก', () => { s.ask = x.id; s.msg = null; draw(); }, !!s.going) : null;
    if (act) act.setAttribute('aria-label', `${act.textContent} ${x.name}`);
    return line(...[names(x.name, x.can === false && !x.web ? `${x.note}  ·  ถอนจากที่นี่ไม่ได้` : x.note, st), act].filter(Boolean));
  }
  function added(k) {
    const own = s.list?.[k], all = [...(own || []), ...(k === 'mcp' ? s.found?.connectors || [] : [])], out = [];
    if (s.msg) out.push(el('p', `hint ${s.msg.ok ? '' : 'err'}`, s.msg.text));
    out.push(...all.map(item));
    if (!s.list) out.push(el('p', 'hint', 'กำลังอ่านรายการ...'));
    else if (!own) out.push(el('p', 'hint err', 'อ่านรายการไม่สำเร็จ โปรดตรวจว่าใช้คำสั่ง claude ได้ แล้วกดโหลดใหม่'));
    else if (!all.length) out.push(el('p', 'hint', 'ยังไม่มีรายการ'));
    if (k === 'mcp' && s.checking) out.push(el('p', 'hint', 'กำลังตรวจการเชื่อมต่อและ Connector ของบัญชี...'));
    out.push(press('wide', 'โหลดใหม่', () => { s.msg = null; widget.addons(); }, s.checking || !!s.going));
    return out;
  }
  function draw() {
    for (const b of tabs.children) { const k = b.dataset.k, n = k === 'main' || !s.list?.[k] ? 0 : s.list[k].length + (k === 'mcp' ? s.found?.connectors.length || 0 : 0); b.setAttribute('aria-selected', String(k === s.tab)); b.textContent = TABS[k] + (n ? ` ${n}` : ''); }
    const at = page.scrollTop;
    page.replaceChildren(...(s.tab === 'main' ? main() : added(s.tab)));
    page.scrollTop = at;
    fit();
  }
  widget.onState(d => {
    const { gone, ...rest } = d;
    if (gone) {
      const name = Object.values(s.list || {}).flatMap(a => a || []).find(x => x.id === gone.id)?.name || '';
      s.going = ''; s.msg = { ok: gone.ok, text: gone.ok ? `ถอน ${name} แล้ว มีผลเมื่อเปิด Claude Code ใหม่` : `ถอน ${name} ไม่สำเร็จ` };
    }
    Object.assign(s, rest); draw();
    if (gone) page.scrollTop = 0;
  });
  draw();
}

art($('face'), Icons.character({ sys: 'pc', set: 'gear', speed: 'speed', quota: 'quota' }[kind], 27));
$('sum').textContent = { sys: 'สถานะเครื่อง', set: 'ตั้งค่า', speed: 'Speedtest อินเทอร์เน็ต', quota: 'โควตาและเครดิต' }[kind];
$('shut').addEventListener('click', () => widget.closeSide());
$('head').addEventListener('pointerdown', e => { if (e.button === 0 && !e.target.closest('button')) { $('head').setPointerCapture(e.pointerId); widget.drag(true); } });
for (const k of ['pointerup', 'pointercancel']) $('head').addEventListener(k, () => widget.drag(false));
({ sys: machine, set: settings, speed, quota })[kind]();
fit();
