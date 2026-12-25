'use strict';
/* global Icons, widget */
window.addEventListener('error', e => { window.failed = String(e.error?.stack || e.message); });
const $ = id => document.getElementById(id);
const GROUPS = { ai: ['งานที่ AI ดูแล', 'bot'], gen: ['งานสร้างสื่อ', 'gen'], cmd: ['คำสั่ง', 'cmd'] };
const cards = new Map(), minis = new Map(), heads = {};

// text always goes in as text; only the fixed drawings in icons.js are written as markup
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
function art(e, svg) { e.innerHTML = svg; return e; }
function button(cls, label, press) {
  const b = el('button', cls); b.title = label; b.setAttribute('aria-label', label);
  let since = 0;
  b.addEventListener('pointerenter', () => { since = performance.now(); });
  b.addEventListener('click', e => { e.stopPropagation(); if (e.detail && performance.now() - since < 250) return; press(); }); // the icon slid under the pointer
  return b;
}
const set = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const CHECK = '<svg viewBox="0 0 12 10" width="12" height="10"><path d="M1 5l3.6 3.6L11 1.4"/></svg>', CROSS = '<svg viewBox="0 0 9 9" width="9" height="9"><path d="M1 1l7 7M8 1L1 8"/></svg>';

function askButtons(id, big) {
  const box = el('div', 'ask'), make = (say, label, mark) => {
    const b = art(button(say, label, () => { box.hidden = true; widget.answer(id, say); }), mark);
    if (big) b.append(el('span', '', label));
    return b;
  };
  box.append(make('yes', 'ทำเลย', CHECK), make('no', 'ยังไม่ต้อง', CROSS));
  return box;
}

function mateTip(m) {
  const now = m.kind === 'mcp' ? `ใช้ไป ${m.count} ครั้ง${m.status === 'run' ? '  ·  กำลังใช้งาน' : ''}` : m.kind === 'watch' ? { run: 'กำลังเฝ้าอยู่ จะทำต่อเมื่อเสร็จ', done: 'เฝ้าเสร็จแล้ว' }[m.status] : { run: 'กำลังทำงาน', done: 'เสร็จแล้ว' }[m.status];
  return [m.name, m.step, now || 'ไม่สำเร็จ'].filter(Boolean).join('\n');
}

// One pill per kind of helper: agents by role with how many are done, Chrome, MCP servers, watches, commands
const ROLES = { Explore: 'สำรวจข้อมูล', 'general-purpose': 'ผู้ช่วยทั่วไป', claude: 'ผู้ช่วยทั่วไป', fork: 'ผู้ช่วยแยกร่าง', Plan: 'วางแผน', 'web-fetch': 'อ่านเว็บ', 'claude-code-guide': 'คู่มือ Claude' };
const CMDS = { build: 'build', test: 'ทดสอบ', lint: 'ตรวจโค้ด', types: 'ตรวจ type', db: 'ฐานข้อมูล', install: 'ติดตั้ง' };
function groupOf(m) {
  if (m.kind === 'agent') { const n = ROLES[m.type] || m.type || 'ผู้ช่วย'; return ['1' + n, n]; }
  if (m.kind === 'mcp') return m.type === 'chrome' ? ['2', 'Chrome'] : ['3', 'MCP'];
  if (m.kind === 'watch') return ['4', 'กำลังเฝ้า'];
  return ['5' + m.type, CMDS[m.type] || 'คำสั่ง'];
}
function drawTeam(c, team) {
  const groups = new Map();
  for (const m of team) { const [k, name] = groupOf(m); if (!groups.has(k)) groups.set(k, { name, all: [] }); groups.get(k).all.push(m); }
  c.pills ??= new Map();
  const want = [], live = new Set();
  for (const [k, g] of [...groups].sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
    const here = g.all.filter(m => !m.gone), done = g.all.filter(m => ['done', 'fail'].includes(m.status)).length;
    if (!here.length) continue;
    let p = c.pills.get(k);
    if (!p) { p = { root: el('span', 'pill'), who: el('span', 'crowd'), text: el('span'), kids: new Map() }; p.root.append(p.who, p.text); c.pills.set(k, p); }
    live.add(k); want.push(p.root);
    const ids = new Set(here.map(m => m.id));
    for (const [id, e] of p.kids) if (!ids.has(id)) { e.remove(); p.kids.delete(id); }
    for (const m of here) {
      let e = p.kids.get(m.id);
      if (!e) { e = art(el('span', 'who'), Icons.helper(m, 21)); e.append(el('i')); p.kids.set(m.id, e); p.who.append(e); }
      if (e.className !== `who ${m.status}`) { e.className = `who ${m.status}`; e.lastChild.className = `dot ${m.status}`; }
      const tip = mateTip(m); if (e.title !== tip) e.title = tip;
    }
    const n = g.all.length, left = n - done;
    set(p.text, k[0] === '1' ? `${g.name} ${done}/${n}` : k === '3' && n === 1 ? here[0].name : k === '4' ? (left > 1 ? `${g.name} ${left} งาน` : left ? g.name : 'เฝ้าเสร็จแล้ว') : k[0] === '5' && n > 1 ? `${g.name} ${done}/${n}` : g.name);
  }
  for (const k of c.pills.keys()) if (!live.has(k)) c.pills.delete(k);
  c.team.hidden = !want.length;
  if (want.length !== c.team.children.length || want.some((e, i) => c.team.children[i] !== e)) c.team.replaceChildren(...want);
}

// Helpers circle a job's icon: agents on one ring, everything else on the other. Those in front pass over the icon, those behind go under it.
const TILT = -0.27, orbits = new Set(), calm = matchMedia('(prefers-reduced-motion: reduce)');
function ringArt(rings) {
  const deg = TILT * 180 / Math.PI, half = (a, b, near, w, c, o) => `<path pathLength="1" d="M${-a} 0A${a} ${b} 0 0 ${near ? 0 : 1} ${a} 0" transform="rotate(${deg})" fill="none" stroke="${c}" stroke-width="${w}" opacity="${near ? o : o / 2}"/>`;
  const draw = near => '<svg viewBox="-68 -42 136 93" width="136" height="93">' + Object.entries(rings).map(([k, [a, b]]) => `<g class="arcs ${k}">` + [[0, 7, 0.18], [-3.6, 1, 0.65], [0, 1.1, 0.9], [3.6, 0.8, 0.45]].map(([d, w, o]) => half(a + d, b + d * 0.42, near, w, k === 'a' ? '#D29BF4' : '#7AD6F8', o)).join('') + '</g>').join('') + '</svg>';
  return [draw(false), draw(true)];
}
// up to ten on a ring, those at work first; a sign on the ring counts the others
function seats(list, ring) {
  if (list.length <= 10) return list;
  return [...list.filter(x => x.status === 'run'), ...list.filter(x => x.status !== 'run')].slice(0, 10).concat({ id: `more ${ring}`, more: list.length - 10 });
}
function drawOrbit(m, team) {
  team = team.filter(t => !t.gone);
  const a = seats(team.filter(t => t.kind === 'agent'), 'a'), t = seats(team.filter(x => x.kind !== 'agent'), 't'), form = (a.length ? 'a' : '') + (t.length ? 't' : '');
  m.kids ??= new Map();
  const had = m.rings || {};
  if (m.form !== form) {
    m.form = form;
    m.rings = { ...(a.length && { a: t.length ? [42, 14] : [50, 17] }), ...(t.length && { t: a.length ? [59, 22] : [50, 17] }) };
    m.back?.remove(); m.front?.remove(); m.back = m.front = null;
    if (form) { const [b, f] = ringArt(m.rings); m.back = art(el('span', 'rings back'), b); m.front = art(el('span', 'rings front'), f); m.go.prepend(m.back); m.go.append(m.front); }
  }
  m.fresh = [...(m.fresh || []), ...Object.keys(m.rings)].filter((k, i, all) => m.rings[k] && (!had[k] || m.fresh?.includes(k)) && all.indexOf(k) === i); // rings not drawn yet
  if (form) orbits.add(m); else orbits.delete(m);
  const keep = new Set();
  for (const [ring, list] of [['a', a], ['t', t]]) list.forEach((x, i) => {
    keep.add(x.id);
    let k = m.kids.get(x.id);
    if (!k) { const e = x.more ? el('span', `moon plus ${ring}`) : art(el('span', 'moon'), Icons.helper(x, 19)); if (!x.more) e.append(el('i', 'dot')); m.go.append(e); k = { e, wait: had[ring] ? 0 : 260 + 90 * i }; m.kids.set(x.id, k); }
    if (x.more) set(k.e, `+${x.more}`); else k.e.lastChild.className = `dot ${x.status}`;
    Object.assign(k, { ring, slot: 2 * Math.PI * i / list.length + (ring === 't' ? 0.8 : 0.4), size: x.more ? 1 : list.length > 10 ? 0.74 : list.length > 6 ? 0.8 : 1 });
  });
  for (const ring of Object.keys(m.rings)) for (let i = 0; i < 7; i++) { // dust between the lines of each ring
    const id = `dust ${ring}${i}`; keep.add(id);
    if (!m.kids.has(id)) { const e = el('span', 'dust'); e.style.width = e.style.height = `${1.6 + i % 3 * 0.5}px`; m.go.append(e); m.kids.set(id, { e, wait: 420 + 60 * i }); }
    Object.assign(m.kids.get(id), { ring, slot: i * 2.39, size: 1, off: (i * 37) % 7 - 3 });
  }
  for (const [id, k] of m.kids) if (!keep.has(id)) { k.e.remove(); m.kids.delete(id); }
  if (orbits.size && !turning) { turning = true; requestAnimationFrame(turn); }
  if (calm.matches) place(m, 0);
}
const turnBy = d => d - 2 * Math.PI * Math.round(d / (2 * Math.PI));
let turning = false, shown = 0;
function place(m, at) {
  for (const k of m.kids.values()) {
    const dust = k.off !== undefined, speed = k.ring === 'a' ? (dust ? 0.95 : 0.7) : dust ? 0.62 : 0.46;
    k.cur = k.cur === undefined ? k.slot : k.cur + turnBy(k.slot - k.cur) * 0.15; // slides to its new place when others come or go
    // it springs out of the middle to its ring, a little too far and back
    k.from ??= at * 1000 + k.wait;
    const p = calm.matches ? 1 : Math.min(1, Math.max(0, (at * 1000 - k.from) / 620)), grow = 1 + 2.3 * (p - 1) ** 3 + 1.3 * (p - 1) ** 2;
    k.r = k.r && !calm.matches ? k.r.map((v, i) => v + (m.rings[k.ring][i] - v) * 0.15) : m.rings[k.ring];
    const [a0, b0] = k.r.map(v => v * grow), a = a0 + (k.off || 0) * 1.1, b = b0 + (k.off || 0) * 0.46, w = k.cur + at * speed, x = a * Math.cos(w), y = b * Math.sin(w), near = Math.sin(w);
    k.e.style.transform = `translate(${x * Math.cos(TILT) - y * Math.sin(TILT)}px, ${x * Math.sin(TILT) + y * Math.cos(TILT)}px) scale(${k.size * Math.max(0.3, grow) * (0.91 + 0.17 * near)})`;
    k.e.style.zIndex = near > 0 ? 12 : 2; k.e.style.opacity = (0.8 + 0.2 * near) * (dust ? 0.75 : 1) * Math.min(1, p * 5); // hidden by opacity: a layer first drawn at scale 0 stays empty
  }
}
function turn(now) {
  for (const m of orbits) if (!m.root.isConnected) orbits.delete(m);
  if (!orbits.size) { turning = false; return; }
  if (now - shown > 30 && !calm.matches) { shown = now; for (const m of orbits) if (m.root.offsetParent) place(m, now / 1000); }
  requestAnimationFrame(turn);
}

// A new ring is drawn by a point of light: along the front, then back behind the icon, which hops as it closes.
function ringBorn(m, rings, wait, hop) {
  const half = (box, k, from, delay) => { for (const e of box.querySelectorAll(`.arcs.${k} path`)) e.animate([{ strokeDasharray: '1 1', strokeDashoffset: from }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], { duration: 340, delay, easing: from > 0 ? 'ease-in' : 'ease-out', fill: 'backwards' }); };
  rings.forEach((k, i) => { half(m.front, k, 1, wait + 140 * i); half(m.back, k, -1, wait + 140 * i + 340); });
  if (hop) m.who.animate([{ scale: 1 }, { scale: 0.78, offset: 0.25 }, { scale: 1.16, offset: 0.6 }, { scale: 1 }], { duration: 620, easing: 'ease-in-out' });
}

// Web pages served from this computer: one icon per port under the widget. After a few seconds they gather into a small stack; pointing at it spreads them.
const dots = new Map(); let spread = 0;
function drawWeb(list) {
  const nav = $('web'), keep = new Set();
  nav.hidden = !list.length;
  for (const s of list) {
    const k = `${s.port}/${s.kind}/${s.project}`; keep.add(k);
    let b = dots.get(k);
    if (!b) {
      b = art(button(`site ${s.kind}`, '', () => widget.web(s.port)), Icons.character(s.kind, 27)); b.append(el('small', '', String(s.port)));
      b.addEventListener('contextmenu', e => { e.preventDefault(); widget.webMenu(s.port); });
      dots.set(k, b); nav.classList.remove('tight'); clearTimeout(spread); spread = setTimeout(() => nav.classList.add('tight'), 6000);
    }
    b.classList.toggle('busy', !!s.busy);
    const tip = s.busy === 'restart' ? 'กำลัง restart' : s.busy ? 'กำลังปิด' : `${s.project ? s.project + '\n' : ''}คลิกเพื่อเปิด http://localhost:${s.port}\nคลิกขวาเพื่อ Restart หรือ Close`;
    if (b.title !== tip) { b.title = tip; b.setAttribute('aria-label', tip); }
  }
  for (const [k, b] of dots) if (!keep.has(k)) { b.remove(); dots.delete(k); }
  const want = list.map(s => dots.get(`${s.port}/${s.kind}/${s.project}`));
  if (want.length !== nav.children.length || want.some((e, i) => nav.children[i] !== e)) nav.replaceChildren(...want);
}

// Icons glide from where they are to their new places, also when they are still on their way.
const floating = () => new Map([...$('mini').children, ...$('web').children].map(b => [b, b.getBoundingClientRect()]).filter(x => x[1].width));
const SOFT = 'cubic-bezier(.22, 1, .36, 1)', SPRING = 'cubic-bezier(.34, 1.4, .64, 1)';
// A new icon: its disc settles in, a thin light leaves it, the character floats up into it, and the small signs follow. Several at once come one after another.
function born(b, wait) {
  const run = (e, frames, duration, delay, easing = SOFT) => e.animate(frames, { duration, delay: wait + delay, easing, fill: 'backwards' });
  const all = q => b.querySelectorAll(q), site = b.classList.contains('site');
  run(b, [{ opacity: 0 }, { opacity: 1 }], 220, 0, 'ease-out');
  const spot = b.style.transform; // growing on the spot: a separate `scale` would also shrink the way a tucked icon has moved
  run(b, [{ transform: `${spot} scale(.72)` }, { transform: spot || 'none' }], 520, 0);
  const light = el('span', 'light'); (b.querySelector('.planet') || b).append(light);
  run(light, [{ scale: 0.9, opacity: 0 }, { opacity: 0.55, offset: 0.25 }, { scale: 1.42, opacity: 0 }], 760, 90);
  setTimeout(() => light.remove(), wait + 900);
  for (const e of site ? all(':scope > svg') : all('.who')) { run(e, [{ translate: '0 9px', scale: 0.55 }, { translate: '0 0', scale: 1 }], 480, 110, SPRING); run(e, [{ opacity: 0 }, { opacity: 1 }], 180, 110, 'ease-out'); }
  const m = [...orbits].find(o => o.root === b);
  if (m) { ringBorn(m, Object.keys(m.rings), wait + 260); m.fresh = []; for (const k of m.kids.values()) { k.wait = Math.max(k.wait, 260); k.from = performance.now() + wait + 260 + k.wait; } }
  for (const e of all(`.badge, .tag, .ask${document.body.classList.contains('tuck') ? '' : ', small'}`)) run(e, [{ opacity: 0 }, { opacity: getComputedStyle(e).opacity }], 260, 300, 'ease-out');
}
function leave(b, at) {
  const g = b.cloneNode(true);
  for (const e of g.querySelectorAll('.light')) e.remove();
  g.classList.remove('low', 'hit'); g.classList.add('ghost'); g.inert = true;
  Object.assign(g.style, { left: `${at.x}px`, top: `${at.y}px`, transform: '' });
  document.body.append(g);
  g.animate([{ scale: 1, opacity: 1 }, { scale: 0.78, opacity: 0 }], { duration: 240, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' });
  setTimeout(() => g.remove(), 240);
}
function glide(was) {
  for (const b of was.keys()) b.glide?.cancel();
  if (calm.matches) return;
  let fresh = 0;
  for (const [b, to] of floating()) {
    const at = was.get(b);
    if (!at) { born(b, 55 * Math.min(fresh++, 6)); continue; }
    const x = at.x + at.width / 2 - to.x - to.width / 2, y = at.y + at.height / 2 - to.y - to.height / 2; // middles: they hold still while an icon grows
    if (Math.abs(x) + Math.abs(y) > 1) b.glide = b.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration: 460, easing: SOFT });
  }
  for (const [b, at] of was) if (!b.isConnected) leave(b, at);
  for (const m of orbits) if (m.fresh.length && m.root.offsetParent) { ringBorn(m, m.fresh, 0, true); m.fresh = []; }
}

// An icon with rings is taller: plain icons in the same line move down so that all circles are level.
function level(row) {
  for (const b of row) b.classList.remove('low');
  const tops = row.map(b => b.offsetTop), lines = new Set(tops.filter((_, i) => row[i].classList.contains('big')));
  row.forEach((b, i) => b.classList.toggle('low', lines.has(tops[i]) && !b.classList.contains('big')));
}

// The icons keep to one line. What does not fit is counted in a last icon, which opens the list; jobs that wait for an answer come first.
const LINE = 342, tucks = s => s.fold && s.bare && s.tuck && s.web.length > 0; // the width inside the window
function oneLine(row, s) {
  const wide = b => (b.classList.contains('big') ? 136 : 54), behind = b => (tucks(s) ? 7 * Math.min(5, s.web.length) + (b.classList.contains('big') ? 41 : 0) : 0);
  const fits = list => list.reduce((n, b) => n + wide(b) + 8, -8) + behind(list.at(-1)) <= LINE;
  if (!row.length || fits(row)) return row;
  const jobs = new Map(s.jobs.map(j => [minis.get(j.id)?.root, j]));
  row = row.filter(b => ['run', 'wait'].includes(jobs.get(b)?.st)); // icons of jobs that just ended give way first
  if (!row.length || fits(row)) return row;
  if (!heads.rest) { heads.rest = el('div', 'bubble hit rest'); heads.rest.append(button('planet', '', () => widget.fold())); heads.rest.firstChild.append(el('b')); }
  let n = row.length - 1;
  while (n > 1 && !fits([...row.slice(0, n), heads.rest])) n--;
  const left = row.slice(n).map(b => jobs.get(b)), go = heads.rest.firstChild;
  heads.rest.className = `bubble hit rest${left.some(j => j.st === 'wait') ? ' wait' : ''}`;
  set(go.firstChild, `+${left.length}`); go.title = left.map(j => `${j.label}: ${j.title}`).join('\n'); go.setAttribute('aria-label', `อีก ${left.length} งาน กดเพื่อดูทั้งหมด`);
  return [...row.slice(0, n), heads.rest];
}

// While only icons float, those of the web pages wait behind the last job icon: level with it, each 7 px further right, up to five.
// Behind an icon with rings they would tangle with the rings, so there they stand beside it. Offsets are used because moves in progress do not change them.
let room = 0;
function tuck(s, last) {
  const nav = $('web'), mini = $('mini'), sites = [...nav.children].reverse(), on = tucks(s) && !!last;
  document.body.classList.toggle('tuck', on);
  const n = Math.min(5, sites.length), big = on && last.classList.contains('big'), want = on ? 7 * n + (big ? 41 : 0) : 0;
  if (want !== room) { mini.style.paddingRight = want ? `${want}px` : ''; room = want; }
  if (!on) { for (const b of sites) b.style.transform = b.style.opacity = ''; return; }
  const x = big ? mini.offsetLeft + mini.offsetWidth - 30 - 7 * (n - 1) : mini.offsetLeft + last.offsetLeft + 27, y = mini.offsetTop + last.offsetTop + (big ? 50 : 33); // the middle of the icon's circle
  sites.forEach((b, i) => {
    b.style.transform = `translate(${x + 7 * Math.min(i + 1, n) - nav.offsetLeft - b.offsetLeft - 24}px, ${y - nav.offsetTop - b.offsetTop - 24}px) scale(.96)`;
    b.style.opacity = i < n ? '' : 0;
  });
}

function newCard(id) {
  const c = { root: el('article', 'card'), sig: {} }, top = el('div', 'top');
  c.title = el('h2'); c.pct = el('strong', 'pct'); c.orb = art(el('span', 'orb'), Icons.character('bot', 32));
  top.append(c.title, c.pct, c.orb);
  c.detail = el('p', 'detail'); c.track = el('div', 'track'); c.bar = el('i'); c.track.append(c.bar);
  const row = el('div', 'row'); c.state = el('span', 'state'); c.time = el('span', 'time'); row.append(c.state, c.time);
  c.team = el('div', 'team');
  c.files = el('div', 'files'); c.tiles = el('div', 'tiles');
  c.files.append(c.tiles, art(button('tool', 'เปิดโฟลเดอร์', () => widget.folder(id)), '<svg viewBox="0 0 16 15" width="16" height="15"><path d="M1 3v9q0 1.5 1.5 1.5h11q1.5 0 1.5-1.5V5.500q0-1.500-1.500-1.500H8L6.300 1.800H2.500Q1 1.800 1 3z"/></svg>'), art(button('tool', 'นำรายการนี้ออก (ไม่ลบไฟล์)', () => widget.remove(id)), '<svg viewBox="0 0 11 11" width="11" height="11"><path d="M1 1l9 9M10 1l-9 9"/></svg>'));
  c.git = el('div', 'git'); c.gitI = el('span'); c.gitN = el('b'); c.gitP = el('span', 'where'); c.git.append(c.gitI, c.gitN, c.gitP);
  c.ask = askButtons(id, true);
  c.root.append(top, c.detail, c.track, row, c.team, c.files, c.git, c.ask);
  return c;
}
// redraw a part only when what it shows has changed, so animations are not cut short
const changed = (c, k, v) => { v = JSON.stringify(v); if (c.sig[k] === v) return false; c.sig[k] = v; return true; };

function drawCard(c, j) {
  c.root.className = `card ${j.st} ${j.group}`;
  set(c.title, j.title); c.title.title = j.title;
  set(c.detail, j.detail); c.detail.title = j.detail; c.detail.classList.toggle('full', !!j.ask);
  set(c.state, j.label + (j.project ? `  ·  ${j.project}` : '')); set(c.time, j.time);
  c.pct.hidden = j.part === null; if (j.part !== null) set(c.pct, `${Math.floor(j.part * 100 + 1e-6)}%`);
  c.orb.hidden = !(j.group === 'ai' && j.st === 'run' && j.part === null);
  c.track.hidden = j.st === 'done' || (j.part === null && (j.st !== 'run' || j.group === 'ai'));
  c.track.classList.toggle('loop', j.part === null); c.bar.style.width = j.part === null ? '' : `${j.part * 100}%`;
  drawTeam(c, j.team);
  c.files.hidden = !j.files.length;
  if (changed(c, 'files', j.files)) c.tiles.replaceChildren(...j.files.map((f, i) => {
    const b = button('file', `เปิด ${f.path}`, () => widget.open(j.id, i)), t = el('span', 'names');
    t.append(el('b', '', f.name), el('small', '', f.info));
    b.append(art(el('span', 'chip'), `<svg viewBox="0 0 26 26" width="26" height="26">${Icons.file(f.type)}</svg>`), t);
    return b;
  }));
  c.tiles.classList.toggle('one', j.files.length === 1);
  c.git.hidden = !j.git;
  if (j.git && changed(c, 'git', j.git)) { art(c.gitI, Icons.git(j.git.kind, 22)); set(c.gitN, j.git.name); set(c.gitP, `${j.git.name === j.git.host ? '' : j.git.host + '/'}${j.git.path}`); c.git.title = `ปลายทาง: ${j.git.host}/${j.git.path}`; }
  if (changed(c, 'ask', j.ask)) c.ask.hidden = !j.ask;
}

const RING = 2 * Math.PI * 21.25;
function newMini(id, j) {
  const m = { root: el('div', 'bubble hit'), sig: {} };
  m.go = button('planet', '', () => widget.fold());
  m.go.innerHTML = '<span class="halo"></span><svg class="ring" viewBox="0 0 46 46" width="46" height="46"><circle cx="23" cy="23" r="21.25"/><circle class="arc" cx="23" cy="23" r="21.25"/></svg>';
  m.arc = m.go.querySelector('.arc'); m.arc.style.strokeDasharray = RING;
  m.who = art(el('span', 'who'), Icons.character(j.group === 'ai' ? 'bot' : j.group === 'gen' ? 'gen' : j.sort, 27));
  m.git = el('span', 'badge'); m.tag = el('span', 'tag'); m.ask = askButtons(id, false);
  m.go.append(m.who, m.git, m.tag); m.root.append(m.go, m.ask);
  return m;
}
function drawMini(m, j) {
  const spin = j.st === 'run' && j.part === null, agents = j.team.filter(t => t.kind === 'agent');
  drawOrbit(m, j.team);
  m.root.className = `bubble hit ${j.st} ${j.group}${spin ? ' spin' : ''}${m.form ? ' big' : ''}`;
  m.arc.style.strokeDashoffset = RING * (1 - (spin ? 0.28 : j.st === 'run' ? Math.max(0.01, j.part) : 1));
  const tag = j.ask ? '' : j.st === 'wait' ? 'รอตอบ' : j.st === 'done' ? 'เสร็จ' : j.st === 'fail' ? 'ไม่สำเร็จ' : j.part !== null ? `${Math.floor(j.part * 100 + 1e-6)}%` : agents.length ? `${agents.filter(t => t.status !== 'run').length}/${agents.length}` : '';
  set(m.tag, tag); m.tag.hidden = !tag;
  m.git.hidden = !j.git; if (j.git && changed(m, 'git', j.git)) art(m.git, Icons.git(j.git.kind, 21));
  if (changed(m, 'ask', j.ask)) { m.ask.hidden = !j.ask; for (const b of m.ask.children) b.title = `${b.getAttribute('aria-label')}: ${j.ask}`; }
  const tip = [j.title, j.detail, j.git && `ปลายทาง: ${j.git.host}/${j.git.path}`, ...j.team.map(x => `${x.status === 'run' || x.kind === 'mcp' ? '•' : '✓'} ${x.name}`)].filter(Boolean).join('\n');
  m.go.title = tip; m.go.setAttribute('aria-label', `${j.label} ${j.title}`);
}

const news = button('', '', () => widget.update());
news.append(art(el('span', 'arrow'), '<svg viewBox="0 0 14 14" width="14" height="14"><path d="M7 1v8M3.500 5.800 7 9.300l3.500-3.500M1.500 12.800h11"/></svg>'), el('b'), el('span', 'more'));
$('news').append(news);
// what was just installed in Claude Code; pressing it opens the list
const added = button('', '', () => widget.seeAdded());
added.append(art(el('span', 'arrow'), '<svg viewBox="0 0 14 14" width="14" height="14"><path d="M7 1.500v11M1.500 7h11"/></svg>'), el('b'), el('span', 'more', 'กดเพื่อดู'));
$('news').append(added);
function drawNews(n, a) {
  $('news').hidden = !n && !a.length;
  $('news').className = `hit ${n?.st || ''}`;
  news.hidden = !n; added.hidden = !a.length;
  if (a.length) { const t = `ติดตั้งใหม่: ${a[0].name}${a.length > 1 ? ` และอีก ${a.length - 1} รายการ` : ''}`; set(added.children[1], t); added.title = a.map(x => x.name).join('\n'); added.setAttribute('aria-label', t); }
  if (!n) return;
  news.disabled = n.st === 'busy';
  set(news.children[1], n.st === 'busy' ? 'กำลังอัปเดต…' : n.st === 'fail' ? 'อัปเดตไม่สำเร็จ' : `มีรุ่นใหม่ ${n.version}`);
  set(news.children[2], n.st === 'busy' ? 'จะปิดแล้วเปิดใหม่เอง' : n.st === 'fail' ? 'กดเพื่อลองใหม่' : 'กดเพื่ออัปเดต');
  news.title = `${news.children[1].textContent} ${news.children[2].textContent}`; news.setAttribute('aria-label', news.title);
}

const gone = new Map(); // when a job seen in the row ended: its icon stays five more seconds
function draw(s) {
  const was = floating();
  document.body.className = `${document.body.classList.contains('tuck') ? 'tuck ' : ''}${s.mood} ${s.fold ? 'fold' : ''} ${s.fold && s.bare ? 'bare' : ''} ${s.platform}`;
  set($('sum'), s.sum); $('sum').title = s.sum;
  drawNews(s.news, s.added);
  drawWeb(s.web);
  for (const k of ['quota', 'sys', 'set']) $(k).setAttribute('aria-pressed', s.open.includes(k));
  const ids = new Set(s.jobs.map(j => j.id)), want = [], row = [];
  for (const [id, c] of cards) if (!ids.has(id)) { c.root.remove(); cards.delete(id); }
  for (const g of Object.keys(GROUPS)) {
    const jobs = s.jobs.filter(j => j.group === g);
    if (!jobs.length) continue;
    if (!heads[g]) { heads[g] = el('h3'); heads[g].append(art(el('span'), Icons.character(GROUPS[g][1], 24)), el('span')); }
    set(heads[g].children[1], `${GROUPS[g][0]}  ${jobs.length}`); heads[g].className = g; want.push(heads[g]);
    for (const j of jobs) { if (!cards.has(j.id)) cards.set(j.id, newCard(j.id)); drawCard(cards.get(j.id), j); want.push(cards.get(j.id).root); }
  }
  const over = s.jobs.filter(j => ['done', 'fail', 'stale'].includes(j.st)).length;
  if (over) { // at the right of the first heading
    heads.clear ??= button('clear', 'นำรายการที่จบแล้วออกทั้งหมด (ไม่ลบไฟล์)', () => widget.clear());
    set(heads.clear, `ล้างที่จบแล้ว ${over}`);
    if (heads.clear.parentNode !== want[0]) want[0].append(heads.clear);
  } else heads.clear?.remove();
  if (!want.length) { heads.none ??= el('p', 'none', 'พร้อมรับงานใหม่ เมื่อคุณสั่งงาน AI รายการจะแสดงที่นี่'); want.push(heads.none); }
  if (want.length !== $('list').children.length || want.some((e, i) => $('list').children[i] !== e)) $('list').replaceChildren(...want);
  for (const j of s.jobs) {
    const live = j.st === 'run' || j.st === 'wait';
    if (live) gone.delete(j.id); else if (minis.has(j.id) && !gone.has(j.id)) gone.set(j.id, performance.now());
    if (!live && !(gone.has(j.id) && performance.now() - gone.get(j.id) < 5000)) continue;
    if (!minis.has(j.id)) minis.set(j.id, newMini(j.id, j));
    drawMini(minis.get(j.id), j); row.push(minis.get(j.id).root);
  }
  for (const [id, m] of minis) if (!row.includes(m.root)) { m.root.remove(); minis.delete(id); gone.delete(id); }
  if (!row.length && s.fold) { if (!heads.idle) { heads.idle = el('div', 'bubble hit idle'); const b = button('planet', 'ผู้ช่วย AI ว่างอยู่', () => widget.fold()); b.append(art(el('span', 'who'), Icons.character('bot', 34))); heads.idle.append(b); } row.push(heads.idle); }
  const line = oneLine(row, s);
  if (line.length !== $('mini').children.length || line.some((e, i) => $('mini').children[i] !== e)) $('mini').replaceChildren(...line);
  level(line);
  tuck(s, line.at(-1));
  glide(was);
  widget.size($('box').getBoundingClientRect().height + ($('web').hidden ? 0 : $('web').getBoundingClientRect().height));
}

art($('bot'), Icons.character('bot', 27));
$('fold').addEventListener('click', () => widget.fold());
art($('shell'), Icons.character('ps', 21)); art($('quota'), Icons.character('quota', 21)); art($('sys'), Icons.character('pc', 21)); art($('set'), Icons.character('gear', 21));
$('shell').addEventListener('click', () => widget.shell());
for (const k of ['quota', 'sys', 'set']) $(k).addEventListener('click', () => widget.side(k));
$('hide').addEventListener('click', () => widget.hide());
$('head').addEventListener('pointerdown', e => { if (e.button === 0 && !e.target.closest('button')) { $('head').setPointerCapture(e.pointerId); widget.drag(true); } });
for (const k of ['pointerup', 'pointercancel']) $('head').addEventListener(k, () => widget.drag(false));
let over = null;
// the answer buttons stay put under the pointer: they do not open the folded window
const touch = (on, still = false) => { if (`${on}${still}` !== over) { over = `${on}${still}`; widget.hit(on, still); } };
document.addEventListener('mousemove', e => { const t = document.elementFromPoint(e.clientX, e.clientY); touch(!!t?.closest('.hit'), !!t?.closest('.bubble .ask')); });
document.addEventListener('mouseleave', () => touch(false));
widget.onState(draw);
