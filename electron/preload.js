const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("srkNative", {
  request: (opt) => ipcRenderer.invoke("srk:request", opt),
  saveImage: (name, dataUrl) => ipcRenderer.invoke("srk:saveImage", { name, dataUrl }),
});
