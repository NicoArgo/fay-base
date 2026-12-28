const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('fay', {
  mac: process.argv.includes('--fay-mac'),
  pedir: (op, a) => ipcRenderer.invoke('fay:pedir', op, a),
  aoEvento: (f) => { const g = (_e, m) => f(m); ipcRenderer.on('fay:evento', g); return () => ipcRenderer.off('fay:evento', g); },
  caminhoDe: (arquivo) => webUtils.getPathForFile(arquivo),
});
