'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const send = name => (...a) => ipcRenderer.send(name, ...a);
contextBridge.exposeInMainWorld('widget', {
  onState: f => ipcRenderer.on('state', (_, s) => f(s)),
  size: send('size'), hit: send('hit'), drag: send('drag'), fold: send('fold'), hide: send('hide'), open: send('open'), folder: send('folder'), remove: send('remove'), answer: send('answer'), update: send('update'),
});
