import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type * as ElectronModule from "electron";

import { createDesktopAutoUpdateService } from "./autoUpdate.js";
import type { DesktopAutoUpdateService } from "./autoUpdate.js";
import { createDevWatcher } from "./devWatcher.js";
import type { DevWatcher } from "./devWatcher.js";
import { createDevelopmentAutoUpdater } from "./mockAutoUpdater.js";
import { appHost, appScheme, createHandleAppProtocol } from "./protocol.js";
import { updateIpcChannels } from "./updateContract.js";
import type { DesktopUpdateState } from "./updateContract.js";

const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/consistent-type-assertions, @typescript-eslint/no-unsafe-type-assertion -- createRequire returns any; electron is CommonJS so this is the only way to get its types in ESM.
const { app, BrowserWindow, ipcMain, protocol, shell } = require("electron") as typeof ElectronModule;

const isDevelopment = process.env["COSMOS_DESKTOP_DEV"] === "1";

const currentDir = fileURLToPath(new URL(".", import.meta.url));
const packagedRendererDir = join(currentDir, "renderer");
const developmentRendererDir = resolve(currentDir, "..", "..", "game", "dist");
const rendererDir = isDevelopment ? developmentRendererDir : packagedRendererDir;

let autoUpdateService: DesktopAutoUpdateService | null = null;
let devWatcher: DevWatcher | null = null;

protocol.registerSchemesAsPrivileged([
    {
        scheme: appScheme,
        privileges: {
            standard: true,
            secure: true,
            supportFetchAPI: true,
        },
    },
]);

/**
 * Creates the fullscreen game window and attaches development reload watching.
 * @returns The game window.
 */
function createMainWindow(): ElectronModule.BrowserWindow {
    const window = new BrowserWindow({
        width: 1280,
        height: 720,
        autoHideMenuBar: true,
        backgroundColor: "#000000",
        fullscreen: true,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            preload: join(currentDir, "preload.cjs"),
        },
    });

    void window.loadURL(`${appScheme}://${appHost}/index.html`);
    devWatcher?.watch(window);

    return window;
}

void app.whenReady().then(() => {
    devWatcher = createDevWatcher(rendererDir);
    protocol.handle(appScheme, createHandleAppProtocol(rendererDir));
    registerAutoUpdateIpc();
    createMainWindow();
    const mockUpdater = createDevelopmentAutoUpdater(app, isDevelopment);
    if (mockUpdater !== null) {
        // Development build with the mock update flow enabled: use the mock updater.
        autoUpdateService = createDesktopAutoUpdateService(broadcastUpdateState, { updater: mockUpdater });
    } else if (app.isPackaged) {
        // Packaged build: use the real updater.
        autoUpdateService = createDesktopAutoUpdateService(broadcastUpdateState);
    }
    // In development without the mock flow, no update service is started.
    autoUpdateService?.start();

    app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createMainWindow();
        }
    });
});

/**
 * Sends the current update state to every open desktop window.
 * @param state - Desktop update state to broadcast.
 */
function broadcastUpdateState(state: DesktopUpdateState): void {
    for (const window of BrowserWindow.getAllWindows()) {
        window.webContents.send(updateIpcChannels.stateChanged, state);
    }
}

app.on("before-quit", () => {
    devWatcher?.close();
    devWatcher = null;
});

/**
 * Registers renderer requests for update state, download, installation, and release notes.
 */
function registerAutoUpdateIpc(): void {
    ipcMain.handle(updateIpcChannels.getState, () => autoUpdateService?.getState() ?? { type: "idle" });
    ipcMain.handle(updateIpcChannels.download, async () => autoUpdateService?.downloadUpdate());
    ipcMain.handle(updateIpcChannels.cancelDownload, async () => autoUpdateService?.cancelDownload());
    ipcMain.handle(updateIpcChannels.installOnQuit, () => autoUpdateService?.installOnQuit());
    ipcMain.handle(updateIpcChannels.installNow, () => autoUpdateService?.installNow());
    ipcMain.handle(updateIpcChannels.openReleasePage, async () => {
        const state = autoUpdateService?.getState() ?? { type: "idle" };
        if (state.type === "idle" || state.type === "installOnQuit") {
            return;
        }
        const releaseUrl = `https://github.com/BarthPaleologue/CosmosJourneyer/releases/tag/v${encodeURIComponent(state.version)}`;
        await shell.openExternal(releaseUrl);
    });
}

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
        app.quit();
    }
});
