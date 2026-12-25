'use strict';
const { app, BrowserWindow, Tray, Menu, nativeImage, screen, ipcMain, shell, net } = require('electron');
const fs = require('fs');
const path = require('path');
const S = require('../src/store');
const { view, clear, openable } = require('../src/view');
const U = require('../src/update');
const { Commands } = require('../src/programs');
const { Web } = require('../src/web');

// the windows beside the widget, in the order they stand
const SIDES = ['quota', 'sys', 'set'], sides = {}, STEP = 380;

const flag = n => process.argv.includes('--' + n);
const value = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? '' : process.argv[i + 1]; };
const shot = value('shot'); // draws the window into a picture and leaves; used by the tests
const WIDTH = 404, mac = process.platform === 'darwin';
let win, tray, quitting = false, inside = false, dragging = null, away = 0, last = '';
let web = null, commands = null, probe = null, ticking = null, sample = null;
let news = shot && value('update') ? { version: value('update'), st: 'new' } : null; // a newer version: new, busy or fail

if (shot) app.setPath('userData', path.join(app.getPath('temp'), 'mywidget-shot-' + process.pid));
if (!shot && !app.requestSingleInstanceLock()) app.quit();
else if (flag('quit')) app.quit();
else start();

function start() {
  if (mac) app.dock?.hide();
  app.on('second-instance', (_, argv) => {
    if (argv.includes('--quit')) { quitting = true; app.quit(); } else if (!argv.includes('--quiet')) show(true);
  });
  app.on('window-all-closed', () => {});
  app.on('before-quit', () => { quitting = true; probe?.(); for (const s of Object.values(sides)) s.end?.(); });
  app.whenReady().then(create);
}

function place() {
  const c = S.config(), area = screen.getPrimaryDisplay().workArea;
  const seen = Number.isFinite(c.x) && screen.getAllDisplays().some(({ workArea: a }) => c.x + WIDTH > a.x + 60 && c.x < a.x + a.width - 60 && c.y >= a.y - 20 && c.y < a.y + a.height - 40);
  return seen ? { x: c.x, y: c.y } : { x: area.x + area.width - WIDTH, y: area.y };
}

function create() {
  if (shot && value('side')) return sidePicture(value('side'));
  win = new BrowserWindow({
    ...place(), width: WIDTH, height: 200, show: false, frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, hasShadow: false, skipTaskbar: true, alwaysOnTop: true, title: 'AI Task Widget', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  float(win);
  if (mac) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.on('close', e => { if (!quitting) { e.preventDefault(); show(false); } });
  win.loadFile(path.join(__dirname, 'index.html'));
  if (shot) sample = S.readJson(path.join(S.home(), 'sample.json'));
  win.webContents.once('did-finish-load', () => {
    push(true);
    if (shot) return picture();
    if (!S.config().hide || !flag('quiet')) show(true);
    win.setIgnoreMouseEvents(true, { forward: true });
    setInterval(push, 1000);
    setInterval(pointer, 120);
    watch();
    programs();
    for (const k of SIDES) if (S.config()[k]) side(k, true);
    look();
    setInterval(() => look(), 3600e3);
  });
  if (!shot) makeTray();
}

// redraw as soon as a hook writes, instead of waiting for the next second
function watch() {
  let soon;
  for (const d of [S.tasksDir(), S.teamDir()]) {
    fs.mkdirSync(d, { recursive: true });
    try { fs.watch(d, () => { clearTimeout(soon); soon = setTimeout(push, 80); }).on('error', () => {}); } catch { /* the timer still redraws */ }
  }
}

// long commands and dev servers started in any terminal
function programs() {
  probe?.(); clearInterval(ticking); probe = web = commands = null;
  if (S.config().watch === false) return;
  commands = new Commands();
  const w = web = new Web(() => push());
  probe = require('../src/probe').watch(s => { if (web !== w) return; web.update(s); guard(() => commands.update(s)); web.look().then(push); });
  ticking = setInterval(() => guard(() => { commands.update({ procs: web.state.procs, over: new Map() }); web.look().then(push); }), 2000);
}
function guard(f) { try { f(); } catch (e) { fs.writeFileSync(path.join(S.home(), 'widget-error.log'), String(e.stack)); } }

function side(k, on) {
  S.saveConfig({ [k]: on });
  sides[k]?.end?.();
  if (!on) { sides[k]?.win.destroy(); delete sides[k]; row(); push(); return; }
  if (sides[k]) return;
  const w = new BrowserWindow({ width: WIDTH, height: 200, show: false, frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, hasShadow: false, skipTaskbar: true, alwaysOnTop: true, title: { sys: 'Machine Widget', quota: 'Quota Widget', set: 'Settings Widget' }[k], webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true } });
  const s = sides[k] = { win: w, tell: d => { if (!w.isDestroyed()) w.webContents.send('state', d); } };
  w.on('close', e => { if (!quitting) { e.preventDefault(); side(k, false); } });
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', e => e.preventDefault());
  w.loadFile(path.join(__dirname, 'side.html'), { hash: k });
  w.webContents.once('did-finish-load', () => {
    if (sides[k] !== s) return;
    row();
    if (!shot && win.isVisible()) { w.showInactive(); float(w); }
    if (shot) return;
    if (k === 'set') { settings(); addons(); } else if (k === 'sys') s.end = require('../src/machine').watch(s.tell);
    else { quota(); const t = setInterval(quota, 300e3); s.end = () => clearInterval(t); }
  });
  push();
}
// side windows stand in one row beside the widget: same top edge, equal gaps
function row() {
  if (!win) return;
  const open = SIDES.filter(k => sides[k]), b = win.getBounds(), a = screen.getDisplayMatching(b).workArea, dir = b.x - STEP * open.length >= a.x - 16 ? -1 : 1;
  open.forEach((k, i) => { const w = sides[k].win, h = w.getBounds().height; w.setBounds({ x: b.x + dir * STEP * (i + 1), y: b.y, width: WIDTH, height: h }); });
}
let asking = false;
async function quota() {
  if (asking || !sides.quota) return;
  asking = true;
  const Q = require('../src/quota'), tell = d => sides.quota?.tell(d), mg = Q.hasMagnific();
  tell({ busy: true, mg });
  const at = () => new Date().toTimeString().slice(0, 5);
  await Promise.all([Q.askClaude().then(r => tell({ cl: { ...r, at: at() } })), mg && Q.askMagnific().then(r => tell({ mg: true, mgr: { ...r, at: at() } }))]);
  asking = false;
  tell({ busy: false });
}

// the settings window: switches kept in config.json, and what is added to Claude Code
const float = w => w.setAlwaysOnTop(S.config().top !== false, 'floating');
const SWITCHES = { fold: false, tuck: true, top: true, watch: true, checkUpdate: true };
function settings(more) {
  const c = S.config();
  sides.set?.tell({ version: U.current, on: Object.fromEntries(Object.entries(SWITCHES).map(([k, d]) => [k, typeof c[k] === 'boolean' ? c[k] : d])), ...more });
}
function change(k, on) {
  S.saveConfig({ [k]: on });
  if (k === 'top') for (const w of [win, ...Object.values(sides).map(s => s.win)]) float(w);
  if (k === 'watch') programs();
  if (k === 'checkUpdate') { if (on) look(); else if (news?.st !== 'busy') news = null; }
  push(); settings();
}
let checking = false, removing = false;
async function addons() {
  const A = require('../src/addons');
  sides.set?.tell({ list: await A.list() });
  if (checking) return;
  checking = true;
  sides.set?.tell({ checking });
  const found = await A.check().finally(() => { checking = false; });
  sides.set?.tell({ checking, found });
}
async function takeOut(id) {
  if (removing) return;
  removing = true;
  const A = require('../src/addons');
  let ok = false;
  try { ok = await A.remove(id, f => shell.trashItem(f)); } catch { /* reported below */ }
  removing = false;
  sides.set?.tell({ list: await A.list(), gone: { id, ok } });
}

// net.fetch follows the proxy settings of the computer
async function look(asked) {
  if (news?.st === 'busy' || (!asked && S.config().checkUpdate === false)) return;
  try {
    const version = await U.check((url, o) => net.fetch(url, o));
    if (news?.st === 'busy') return;
    news = version ? { version, st: U.failed() ? 'fail' : 'new' } : null;
    push();
    return news ? 'new' : 'latest';
  } catch { return 'fail'; /* offline: it looks again in an hour */ }
}
function update() {
  if (!news || news.st === 'busy') return;
  const fail = () => { if (news) news.st = 'fail'; push(); };
  news.st = 'busy';
  push();
  // the updater closes this window; still being here when it ends means it did not work
  try { U.begin().on('error', fail).on('exit', fail); } catch { fail(); }
}

function push(force) {
  let v;
  try { v = view(); } catch (e) { fs.writeFileSync(path.join(S.home(), 'widget-error.log'), String(e.stack)); return; }
  const state = { ...v, news, web: sample?.web || web?.list() || [], open: SIDES.filter(k => sides[k]), tuck: S.config().tuck !== false, fold: flag('fold') || (!shot && !!S.config().fold), bare: flag('bare') || (!shot && !inside), platform: process.platform };
  const text = JSON.stringify(state);
  if (text === last && force !== true) return;
  last = text;
  win.webContents.send('state', state);
  tray?.setToolTip(`AI Task Widget\n${v.sum}`);
}

// While folded, only the icons float until the pointer comes back. The window is see-through to clicks except on what it draws.
function pointer() {
  if (!win.isVisible()) return;
  const p = screen.getCursorScreenPoint(), b = win.getBounds();
  if (dragging) {
    const w = dragging.win;
    if (w.isDestroyed()) dragging = null;
    else { w.setBounds({ x: p.x - dragging.x, y: p.y - dragging.y, width: WIDTH, height: w.getBounds().height }); if (w === win) row(); }
    return;
  }
  const over = p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
  if (over && hit) { away = 0; if (!inside) { inside = true; push(); } }
  else if (inside && !over && ++away > 5) { inside = false; away = 0; push(); }
}
let hit = false;

function show(on) {
  if (on) { win.showInactive(); float(win); } else win.hide();
  for (const s of Object.values(sides)) if (on) s.win.showInactive(); else s.win.hide();
  S.saveConfig({ hide: !on });
}

function corner() { S.saveConfig({ x: null, y: null }); win.setPosition(place().x, place().y); row(); show(true); }

function makeTray() {
  const img = nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: mac ? 18 : 32, height: mac ? 18 : 32 });
  tray = new Tray(img);
  const menu = Menu.buildFromTemplate([
    { label: 'แสดงหรือซ่อน widget', click: () => show(!win.isVisible()) },
    { label: 'ย้ายกลับมุมขวาบน', click: corner },
    { label: 'ตั้งค่า', click: () => { show(true); side('set', true); } },
    { type: 'separator' },
    { label: 'ปิดโปรแกรม', click: () => { quitting = true; app.quit(); } },
  ]);
  if (mac) tray.setContextMenu(menu);
  else { tray.on('click', () => show(!win.isVisible())); tray.on('right-click', () => tray.popUpContextMenu(menu)); }
}

const from = e => win && e.sender === win.webContents;
// the widget itself or one of the windows beside it
const owner = e => (from(e) ? win : Object.values(sides).find(s => s.win.webContents === e.sender)?.win);
ipcMain.on('size', (e, h) => { const w = owner(e); if (w && h > 20 && h < 2000) { const b = w.getBounds(); if (Math.abs(b.height - h) >= 1) w.setBounds({ ...b, width: WIDTH, height: Math.ceil(h) }); } });
ipcMain.on('side', (e, k) => { if (from(e) && SIDES.includes(k)) side(k, !sides[k]); });
ipcMain.on('close-side', e => { const k = SIDES.find(x => sides[x]?.win.webContents === e.sender); if (k) side(k, false); });
const fromSet = e => !!sides.set && e.sender === sides.set.win.webContents;
ipcMain.on('switch', (e, k, on) => { if (fromSet(e) && Object.hasOwn(SWITCHES, k)) change(k, !!on); });
ipcMain.on('addons', e => { if (fromSet(e)) addons(); });
ipcMain.on('take-out', (e, id) => { if (fromSet(e)) takeOut(String(id)); });
ipcMain.on('manage', (e, k) => { const W = require('../src/addons').WEB; if (fromSet(e) && Object.hasOwn(W, k)) shell.openExternal(W[k]); });
ipcMain.on('corner', e => { if (fromSet(e)) corner(); });
ipcMain.on('look', e => { if (fromSet(e)) look(true).then(look => settings({ look })); });
ipcMain.on('again', e => { if (owner(e)) quota(); });
ipcMain.on('tasks', e => { if (owner(e)) shell.openPath(mac ? '/System/Applications/Utilities/Activity Monitor.app' : path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'Taskmgr.exe')); });
ipcMain.on('shell', e => { if (from(e)) guard(() => require('../src/shell').open()); });
const served = port => web?.list().find(s => s.port === port && !s.busy);
ipcMain.on('web', (e, port) => { if (from(e) && served(port)) shell.openExternal(`http://localhost:${port}`); });
ipcMain.on('web-menu', (e, port) => {
  const s = from(e) && served(port);
  if (!s) return;
  const can = web.can(port), act = a => web.act(port, a).catch(() => {});
  Menu.buildFromTemplate([
    { label: `${s.project || 'localhost'}  :${port}`, enabled: false },
    { label: can ? 'Restart' : 'Restart (ไม่ทราบโฟลเดอร์ของคำสั่ง)', enabled: can, click: () => act('restart') },
    { label: 'Close', click: () => act('close') },
  ]).popup({ window: win });
});
ipcMain.on('hit', (e, on) => { if (from(e) && !shot) { hit = !!on; win.setIgnoreMouseEvents(!on, { forward: true }); } });
ipcMain.on('drag', (e, on) => {
  const w = owner(e);
  if (!w) return;
  if (on) { const p = screen.getCursorScreenPoint(), b = w.getBounds(); dragging = { win: w, x: p.x - b.x, y: p.y - b.y }; } else if (dragging) { dragging = null; if (w === win) { const [x, y] = win.getPosition(); S.saveConfig({ x, y }); row(); } }
});
ipcMain.on('fold', e => { if (from(e)) { S.saveConfig({ fold: !S.config().fold }); push(); settings(); } });
ipcMain.on('update', e => { if (from(e) && !shot) update(); });
ipcMain.on('hide', e => { if (from(e)) show(false); });
// the window names a job and a position; the path itself is always read again from the job file
const fileOf = (id, i) => { const j = view().jobs.find(x => x.id === id); return j?.files[i]?.path; };
ipcMain.on('open', (e, id, i) => { const f = from(e) && fileOf(id, i); if (openable(f)) shell.openPath(f); });
ipcMain.on('folder', (e, id) => { const f = from(e) && fileOf(id, 0); if (openable(f)) shell.showItemInFolder(f); });
ipcMain.on('remove', (e, id) => { if (from(e)) { S.remove(String(id)); push(); } });
ipcMain.on('clear', e => { if (from(e)) { guard(clear); push(); } });
ipcMain.on('answer', (e, id, say) => { if (from(e) && !shot) require('../src/answer').answer(String(id), say).then(push, push); });

function sidePicture(k) {
  win = new BrowserWindow({ width: WIDTH, height: 200, show: false, frame: false, transparent: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true } });
  win.loadFile(path.join(__dirname, 'side.html'), { hash: k === 'mcp' ? 'set' : k });
  win.webContents.once('did-finish-load', () => { for (const d of S.readJson(path.join(S.home(), 'sample.json'))[k]) win.webContents.send('state', d); picture(); });
}
async function picture() {
  win.showInactive();
  await new Promise(r => setTimeout(r, 1200));
  const err = await win.webContents.executeJavaScript('window.failed || ""');
  fs.writeFileSync(shot, (await win.webContents.capturePage()).toPNG());
  if (err) { console.error(err); app.exit(1); } else app.exit(0);
}
