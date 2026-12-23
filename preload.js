const { contextBridge } = require("electron");

// Petit pont sécurisé : le renderer n'a pas besoin de Node,
// on expose juste quelques infos de contexte.
contextBridge.exposeInMainWorld("pn3d", {
  platform: process.platform,
  electron: process.versions.electron,
});
