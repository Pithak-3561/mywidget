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
  c.team.hidden = !j.team.length;
  if (changed(c, 'team', j.team)) c.team.replaceChildren(...j.team.map(m => { const p = el('span', `pill ${m.status}`); p.append(art(el('span', 'who'), Icons.helper(m, 18)), el('span', '', m.name)); p.title = m.name; return p; }));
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
  m.git = el('span', 'badge'); m.crew = el('span', 'crew'); m.tag = el('span', 'tag'); m.ask = askButtons(id, false);
  m.go.append(m.who, m.git, m.crew, m.tag); m.root.append(m.go, m.ask);
  return m;
}
function drawMini(m, j) {
  const spin = j.st === 'run' && j.part === null, n = j.team.filter(t => t.status === 'run' && t.kind !== 'mcp');
  m.root.className = `bubble hit ${j.st} ${j.group}${spin ? ' spin' : ''}`;
  m.arc.style.strokeDashoffset = RING * (1 - (spin ? 0.28 : j.st === 'run' ? Math.max(0.01, j.part) : 1));
  const tag = j.ask ? '' : j.st === 'wait' ? 'รอตอบ' : j.st === 'done' ? 'เสร็จ' : j.st === 'fail' ? 'ไม่สำเร็จ' : j.part !== null ? `${Math.floor(j.part * 100 + 1e-6)}%` : '';
  set(m.tag, tag); m.tag.hidden = !tag;
  m.git.hidden = !j.git; if (j.git && changed(m, 'git', j.git)) art(m.git, Icons.git(j.git.kind, 21));
  m.crew.hidden = !n.length; if (changed(m, 'crew', n.map(x => x.id))) m.crew.replaceChildren(...n.slice(-3).map(x => art(el('span'), Icons.helper(x, 17))));
  if (changed(m, 'ask', j.ask)) { m.ask.hidden = !j.ask; for (const b of m.ask.children) b.title = `${b.getAttribute('aria-label')}: ${j.ask}`; }
  const tip = [j.title, j.detail, j.git && `ปลายทาง: ${j.git.host}/${j.git.path}`, ...n.map(x => `• ${x.name}`)].filter(Boolean).join('\n');
  m.go.title = tip; m.go.setAttribute('aria-label', `${j.label} ${j.title}`);
}

const news = button('', '', () => widget.update());
news.append(art(el('span', 'arrow'), '<svg viewBox="0 0 14 14" width="14" height="14"><path d="M7 1v8M3.500 5.800 7 9.300l3.500-3.500M1.500 12.800h11"/></svg>'), el('b'), el('span', 'more'));
$('news').append(news);
function drawNews(n) {
  $('news').hidden = !n;
  if (!n) return;
  $('news').className = `hit ${n.st}`;
  news.disabled = n.st === 'busy';
  set(news.children[1], n.st === 'busy' ? 'กำลังอัปเดต…' : n.st === 'fail' ? 'อัปเดตไม่สำเร็จ' : `มีรุ่นใหม่ ${n.version}`);
  set(news.children[2], n.st === 'busy' ? 'จะปิดแล้วเปิดใหม่เอง' : n.st === 'fail' ? 'กดเพื่อลองใหม่' : 'กดเพื่ออัปเดต');
  news.title = `${news.children[1].textContent} ${news.children[2].textContent}`; news.setAttribute('aria-label', news.title);
}

const gone = new Map(); // when a job seen in the row ended: its icon stays five more seconds
function draw(s) {
  document.body.className = `${s.mood} ${s.fold ? 'fold' : ''} ${s.fold && s.bare ? 'bare' : ''} ${s.platform}`;
  set($('sum'), s.sum); $('sum').title = s.sum;
  drawNews(s.news);
  const ids = new Set(s.jobs.map(j => j.id)), want = [], row = [];
  for (const [id, c] of cards) if (!ids.has(id)) { c.root.remove(); cards.delete(id); }
  for (const g of Object.keys(GROUPS)) {
    const jobs = s.jobs.filter(j => j.group === g);
    if (!jobs.length) continue;
    if (!heads[g]) { heads[g] = el('h3'); heads[g].append(art(el('span'), Icons.character(GROUPS[g][1], 24)), el('span')); }
    set(heads[g].lastChild, `${GROUPS[g][0]}  ${jobs.length}`); heads[g].className = g; want.push(heads[g]);
    for (const j of jobs) { if (!cards.has(j.id)) cards.set(j.id, newCard(j.id)); drawCard(cards.get(j.id), j); want.push(cards.get(j.id).root); }
  }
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
  if (row.length !== $('mini').children.length || row.some((e, i) => $('mini').children[i] !== e)) $('mini').replaceChildren(...row);
  requestAnimationFrame(() => widget.size($('box').getBoundingClientRect().height));
}

art($('bot'), Icons.character('bot', 27));
$('fold').addEventListener('click', () => widget.fold());
$('hide').addEventListener('click', () => widget.hide());
$('head').addEventListener('pointerdown', e => { if (e.button === 0 && !e.target.closest('button')) { $('head').setPointerCapture(e.pointerId); widget.drag(true); } });
for (const k of ['pointerup', 'pointercancel']) $('head').addEventListener(k, () => widget.drag(false));
let over = null;
const touch = on => { if (on !== over) { over = on; widget.hit(on); } };
document.addEventListener('mousemove', e => touch(!!document.elementFromPoint(e.clientX, e.clientY)?.closest('.hit')));
document.addEventListener('mouseleave', () => touch(false));
widget.onState(draw);
