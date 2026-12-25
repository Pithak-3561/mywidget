'use strict';
const { app, BrowserWindow, Tray, Menu, nativeImage, screen, ipcMain, shell, net } = require('electron');
const fs = require('fs');
const path = require('path');
const S = require('../src/store');
const { view, openable } = require('../src/view');
const U = require('../src/update');

const flag = n => process.argv.includes('--' + n);
const value = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? '' : process.argv[i + 1]; };
const shot = value('shot'); // draws the window into a picture and leaves; used by the tests
const WIDTH = 404, mac = process.platform === 'darwin';
let win, tray, quitting = false, inside = false, dragging = null, away = 0, last = '';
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
  app.on('before-quit', () => { quitting = true; });
  app.whenReady().then(create);
}

function place() {
  const c = S.config(), area = screen.getPrimaryDisplay().workArea;
  const seen = Number.isFinite(c.x) && screen.getAllDisplays().some(({ workArea: a }) => c.x + WIDTH > a.x + 60 && c.x < a.x + a.width - 60 && c.y >= a.y - 20 && c.y < a.y + a.height - 40);
  return seen ? { x: c.x, y: c.y } : { x: area.x + area.width - WIDTH, y: area.y };
}

function create() {
  win = new BrowserWindow({
    ...place(), width: WIDTH, height: 200, show: false, frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false, hasShadow: false, skipTaskbar: true, alwaysOnTop: true, title: 'AI Task Widget', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.setAlwaysOnTop(true, 'floating');
  if (mac) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.on('close', e => { if (!quitting) { e.preventDefault(); show(false); } });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.once('did-finish-load', () => {
    push(true);
    if (shot) return picture();
    if (!S.config().hide || !flag('quiet')) show(true);
    win.setIgnoreMouseEvents(true, { forward: true });
    setInterval(push, 1000);
    setInterval(pointer, 120);
    watch();
    look();
    setInterval(look, 3600e3);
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

// net.fetch follows the proxy settings of the computer
async function look() {
  if (news?.st === 'busy' || S.config().checkUpdate === false) return;
  try {
    const version = await U.check((url, o) => net.fetch(url, o));
    if (news?.st === 'busy') return;
    news = version ? { version, st: U.failed() ? 'fail' : 'new' } : null;
    push();
  } catch { /* offline: it looks again in an hour */ }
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
  const state = { ...v, news, fold: flag('fold') || (!shot && !!S.config().fold), bare: flag('bare') || (!shot && !inside), platform: process.platform };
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
  if (dragging) { win.setBounds({ x: p.x - dragging.x, y: p.y - dragging.y, width: WIDTH, height: b.height }); return; }
  const over = p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;
  if (over && hit) { away = 0; if (!inside) { inside = true; push(); } }
  else if (inside && !over && ++away > 5) { inside = false; away = 0; push(); }
}
let hit = false;

function show(on) {
  if (on) { win.showInactive(); win.setAlwaysOnTop(true, 'floating'); } else win.hide();
  S.saveConfig({ hide: !on });
}

function makeTray() {
  const img = nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: mac ? 18 : 32, height: mac ? 18 : 32 });
  tray = new Tray(img);
  const menu = Menu.buildFromTemplate([
    { label: 'แสดงหรือซ่อน widget', click: () => show(!win.isVisible()) },
    { label: 'ย้ายกลับมุมขวาบน', click: () => { S.saveConfig({ x: null, y: null }); win.setPosition(place().x, place().y); show(true); } },
    { type: 'separator' },
    { label: 'ปิดโปรแกรม', click: () => { quitting = true; app.quit(); } },
  ]);
  if (mac) tray.setContextMenu(menu);
  else { tray.on('click', () => show(!win.isVisible())); tray.on('right-click', () => tray.popUpContextMenu(menu)); }
}

const from = e => win && e.sender === win.webContents;
ipcMain.on('size', (e, h) => { if (from(e) && h > 20 && h < 2000) { const b = win.getBounds(); if (Math.abs(b.height - h) >= 1) win.setBounds({ ...b, width: WIDTH, height: Math.ceil(h) }); } });
ipcMain.on('hit', (e, on) => { if (from(e) && !shot) { hit = !!on; win.setIgnoreMouseEvents(!on, { forward: true }); } });
ipcMain.on('drag', (e, on) => {
  if (!from(e)) return;
  if (on) { const p = screen.getCursorScreenPoint(), b = win.getBounds(); dragging = { x: p.x - b.x, y: p.y - b.y }; } else if (dragging) { dragging = null; const [x, y] = win.getPosition(); S.saveConfig({ x, y }); }
});
ipcMain.on('fold', e => { if (from(e)) { S.saveConfig({ fold: !S.config().fold }); push(); } });
ipcMain.on('update', e => { if (from(e) && !shot) update(); });
ipcMain.on('hide', e => { if (from(e)) show(false); });
// the window names a job and a position; the path itself is always read again from the job file
const fileOf = (id, i) => { const j = view().jobs.find(x => x.id === id); return j?.files[i]?.path; };
ipcMain.on('open', (e, id, i) => { const f = from(e) && fileOf(id, i); if (openable(f)) shell.openPath(f); });
ipcMain.on('folder', (e, id) => { const f = from(e) && fileOf(id, 0); if (openable(f)) shell.showItemInFolder(f); });
ipcMain.on('remove', (e, id) => { if (from(e)) { S.remove(String(id)); push(); } });
ipcMain.on('answer', (e, id, say) => { if (from(e) && !shot) require('../src/answer').answer(String(id), say).then(push, push); });

async function picture() {
  win.showInactive();
  await new Promise(r => setTimeout(r, 1200));
  const err = await win.webContents.executeJavaScript('window.failed || ""');
  fs.writeFileSync(shot, (await win.webContents.capturePage()).toPNG());
  if (err) { console.error(err); app.exit(1); } else app.exit(0);
}
