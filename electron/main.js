// SRK Charts — Windows 11 desktop app (Electron)
const { app, BrowserWindow, ipcMain, net, dialog, shell, Menu } = require("electron");
const path = require("path"), fs = require("fs");

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 420, backgroundColor: "#0b1220", title: "SRK Charts",
    icon: path.join(__dirname, "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true },
  });
  Menu.setApplicationMenu(null);
  win.maximize();
  win.loadFile(path.join(__dirname, "www", "index.html"));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("before-input-event", (e, input) => { if (input.key === "F11" && input.type === "keyDown") win.setFullScreen(!win.isFullScreen()); });
}

// Market data requests run here in the main process so Yahoo / Angel One aren't blocked by CORS.
const ALLOWED = [/^https:\/\/query[12]\.finance\.yahoo\.com\//, /^https:\/\/apiconnect\.angelone\.in\//];
ipcMain.handle("srk:request", async (_e, { url, method = "GET", headers = {}, body }) => {
  if (!ALLOWED.some((r) => r.test(url))) return { status: 403, text: "blocked host" };
  try {
    const r = await net.fetch(url, { method, headers, body });
    return { status: r.status, text: await r.text() };
  } catch (e) { return { status: 599, text: String(e.message || e) }; }
});
ipcMain.handle("srk:saveImage", async (e, { name, dataUrl }) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath("pictures"), name), filters: [{ name: "PNG image", extensions: ["png"] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, Buffer.from(dataUrl.split(",")[1], "base64"));
  return r.filePath;
});

app.setAppUserModelId("com.shazverse.srkcharts"); // lets Windows show alert notifications
app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());
