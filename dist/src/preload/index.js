"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld("desktop", {
    detectDependencies: () => electron_1.ipcRenderer.invoke("dependencies.detect"),
    selectRepository: () => electron_1.ipcRenderer.invoke("repository.select"),
    inspectLocal: (path) => electron_1.ipcRenderer.invoke("repository.inspectLocal", { path }),
    inspectGithub: (url) => electron_1.ipcRenderer.invoke("repository.inspectGithub", { url }),
    runMigration: (config) => electron_1.ipcRenderer.invoke("migration.run", config),
    cancelMigration: () => electron_1.ipcRenderer.invoke("migration.cancel"),
    exportBundle: (repositoryPath) => electron_1.ipcRenderer.invoke("export.bundle", { repositoryPath }),
    exportZip: (repositoryPath) => electron_1.ipcRenderer.invoke("export.zip", { repositoryPath }),
    pushGithub: (repositoryPath, destinationUrl, force) => electron_1.ipcRenderer.invoke("push.github", { repositoryPath, destinationUrl, force }),
    openExternal: (url) => electron_1.ipcRenderer.invoke("app.openExternal", { url }),
});
