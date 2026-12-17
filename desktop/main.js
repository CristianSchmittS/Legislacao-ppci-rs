// App de computador (Windows): mesma interface do app, em janela própria, com PDFs salvos para uso offline.
const { app, BrowserWindow, shell, Menu, ipcMain, net } = require("electron");
const path = require("path");
const fs = require("fs");

const pastaPdfs = () => { const p = path.join(app.getPath("userData"), "pdfs"); fs.mkdirSync(p, { recursive: true }); return p; };
const seguro = n => path.basename(String(n)).replace(/[<>:"/\\|?*]/g, "_");

ipcMain.handle("abrir", (e, url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });
ipcMain.handle("baixar", async (e, url, nome) => {
  const r = await net.fetch(url);
  if (!r.ok) throw new Error("HTTP " + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 100 || buf.slice(0, 4).toString() !== "%PDF") throw new Error("não é PDF");
  fs.writeFileSync(path.join(pastaPdfs(), seguro(nome)), buf);
  return buf.length;
});
ipcMain.handle("abrirLocal", async (e, nome) => {
  const f = path.join(pastaPdfs(), seguro(nome));
  if (!fs.existsSync(f)) throw new Error("não encontrado");
  const err = await shell.openPath(f);
  if (err) throw new Error(err);
  return true;
});
ipcMain.handle("listar", () => fs.readdirSync(pastaPdfs()).filter(f => f.toLowerCase().endsWith(".pdf")));
ipcMain.handle("apagar", (e, nome) => { fs.rmSync(path.join(pastaPdfs(), seguro(nome)), { force: true }); return true; });
ipcMain.handle("apagarTudo", () => { fs.rmSync(pastaPdfs(), { recursive: true, force: true }); return true; });

function criar() {
  const win = new BrowserWindow({
    width: 1100, height: 800, minWidth: 380, minHeight: 500,
    title: "Legislação PPCI RS", backgroundColor: "#0e0e11",
    icon: path.join(__dirname, "web", "icon-512.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true }
  });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("file:")) { e.preventDefault(); shell.openExternal(url); } });
  win.loadFile(path.join(__dirname, "web", "index.html"));
}
app.whenReady().then(criar);
app.on("window-all-closed", () => app.quit());
