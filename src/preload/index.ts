import { contextBridge, ipcRenderer } from "electron";
import {
  DependencyStatus,
  MigrationConfig,
  MigrationReport,
  RepositoryInspection,
} from "../shared/contracts";

export interface DesktopApi {
  detectDependencies(): Promise<DependencyStatus>;
  selectRepository(): Promise<string | null>;
  inspectLocal(path: string): Promise<RepositoryInspection>;
  inspectGithub(url: string): Promise<RepositoryInspection>;
  runMigration(config: MigrationConfig): Promise<MigrationReport>;
  cancelMigration(): Promise<void>;
  exportBundle(repositoryPath: string): Promise<{ outputPath: string }>;
  exportZip(repositoryPath: string): Promise<{ outputPath: string }>;
  pushGithub(repositoryPath: string, destinationUrl: string, force: boolean): Promise<void>;
  openExternal(url: string): Promise<void>;
}

contextBridge.exposeInMainWorld("desktop", {
  detectDependencies: () => ipcRenderer.invoke("dependencies.detect"),
  selectRepository: () => ipcRenderer.invoke("repository.select"),
  inspectLocal: (path: string) => ipcRenderer.invoke("repository.inspectLocal", { path }),
  inspectGithub: (url: string) => ipcRenderer.invoke("repository.inspectGithub", { url }),
  runMigration: (config: MigrationConfig) => ipcRenderer.invoke("migration.run", config),
  cancelMigration: () => ipcRenderer.invoke("migration.cancel"),
  exportBundle: (repositoryPath: string) =>
    ipcRenderer.invoke("export.bundle", { repositoryPath }),
  exportZip: (repositoryPath: string) =>
    ipcRenderer.invoke("export.zip", { repositoryPath }),
  pushGithub: (repositoryPath: string, destinationUrl: string, force: boolean) =>
    ipcRenderer.invoke("push.github", { repositoryPath, destinationUrl, force }),
  openExternal: (url: string) => ipcRenderer.invoke("app.openExternal", { url }),
} satisfies DesktopApi);
