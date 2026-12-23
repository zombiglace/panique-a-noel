const { app, BrowserWindow, protocol, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

let autoUpdater = null;
try {
  autoUpdater = require('electron-updater').autoUpdater;
} catch (err) {
  console.log('[UPDATER] electron-updater non installé, mises à jour désactivées');
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true, secure: true,
      supportFetchAPI: true, corsEnabled: true, stream: true
    }
  }
]);

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440, height: 900,
    minWidth: 1024, minHeight: 640,
    backgroundColor: '#05070d',
    show: false, autoHideMenuBar: true,
    title: 'Panique à Noël 3D',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false,
      devTools: true
    }
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.loadURL('app://bundle/index.html');
  mainWindow.webContents.openDevTools({ mode: 'detach' });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const isF12 = input.key === 'F12';
    const isCtrlShiftI = input.control && input.shift && input.key.toLowerCase() === 'i';
    if (isF12 || isCtrlShiftI) {
      event.preventDefault();
      mainWindow.webContents.toggleDevTools();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

/* ---------- AUTO UPDATER ---------- */
function setupAutoUpdater() {
  if (!autoUpdater) return;
  if (!app.isPackaged) {
    console.log('[UPDATER] Mode dev — pas de vérification');
    return;
  }

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => console.log('[UPDATER] Recherche...'));
  autoUpdater.on('update-available', (info) => {
    console.log('[UPDATER] Mise à jour disponible:', info.version);
    const result = dialog.showMessageBoxSync(mainWindow, {
      type: 'info',
      title: '🎁 Mise à jour disponible',
      message: `Une nouvelle version (${info.version}) est disponible.`,
      detail: 'Voulez-vous la télécharger maintenant ?',
      buttons: ['Télécharger', 'Plus tard'],
      defaultId: 0, cancelId: 1
    });
    if (result === 0) autoUpdater.downloadUpdate();
  });

  autoUpdater.on('update-not-available', () => console.log('[UPDATER] Aucune mise à jour'));

  autoUpdater.on('download-progress', (p) => {
    console.log(`[UPDATER] Téléchargement ${p.percent.toFixed(1)} %`);
  });

  autoUpdater.on('update-downloaded', (info) => {
    const result = dialog.showMessageBoxSync(mainWindow, {
      type: 'info',
      title: '✅ Mise à jour prête',
      message: `La version ${info.version} est prête à être installée.`,
      detail: "L'application va redémarrer pour l'installer.",
      buttons: ['Redémarrer maintenant', 'Plus tard'],
      defaultId: 0, cancelId: 1
    });
    if (result === 0) autoUpdater.quitAndInstall();
  });

  autoUpdater.on('error', (err) => {
    console.warn('[UPDATER] Erreur:', err.message);
  });

  autoUpdater.checkForUpdates().catch(err => {
    console.warn('[UPDATER] Impossible de vérifier:', err.message);
  });
}

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/' || pathname === '') pathname = '/index.html';

    const filePath = path.normalize(path.join(__dirname, pathname));
    if (!filePath.startsWith(__dirname)) {
      return new Response('403 Forbidden', { status: 403 });
    }
    try {
      const data = fs.readFileSync(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME[ext] || 'application/octet-stream';
      return new Response(data, {
        status: 200,
        headers: { 'Content-Type': contentType, 'Cache-Control': 'no-cache' }
      });
    } catch (err) {
      return new Response('404 Not Found: ' + pathname, { status: 404 });
    }
  });

  createWindow();
  setupAutoUpdater();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
