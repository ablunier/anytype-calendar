import { join } from 'node:path'
import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import { app, BrowserWindow, clipboard, ipcMain, safeStorage, shell } from 'electron'
import icon from '../../resources/icon.png?asset'
import { registerCalendarIpc } from './calendar-ipc'
import { composeServices, restoreServices } from './composition'
import type { CalendarIpcRegistrar, CalendarPlatform } from './platform'
import { handleSquirrelEvent, squirrelAppUserModelId } from './squirrel-startup'
import { startUpdates } from './updates/auto-update'

const isSquirrelEvent = handleSquirrelEvent()

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    // macOS and Windows use the packaged app icon (build/icon.*) in dev too; only Linux
    // needs the window icon set explicitly.
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
    },
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

/** Read once the app is ready: safeStorage needs that. */
function electronPlatform(): CalendarPlatform {
  return {
    userDataPath: app.getPath('userData'),
    appVersion: app.getVersion(),
    os: process.platform,
    encryption: {
      isAvailable: () => safeStorage.isEncryptionAvailable(),
      selectedBackend: () => safeStorage.getSelectedStorageBackend(),
      encrypt: (plain) => safeStorage.encryptString(plain),
      decrypt: (sealed) => safeStorage.decryptString(sealed),
    },
  }
}

function electronIpcRegistrar(): CalendarIpcRegistrar {
  return {
    handle: (channel, handler) => ipcMain.handle(channel, handler),
    broadcast: (channel, payload) => {
      for (const window of BrowserWindow.getAllWindows()) window.webContents.send(channel, payload)
    },
    onWindowFocus: (listener) => app.on('browser-window-focus', listener),
  }
}

app.whenReady().then(async () => {
  // The app is only quitting once Update.exe has done its shortcuts.
  if (isSquirrelEvent) return

  electronApp.setAppUserModelId(squirrelAppUserModelId)

  const services = composeServices(electronPlatform())
  registerCalendarIpc(electronIpcRegistrar(), services, {
    writeClipboard: (text) => clipboard.writeText(text),
    openExternal: (url) => shell.openExternal(url),
  })
  // All settle before the first window asks, so it never draws a state about to change.
  await restoreServices(services)

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  createWindow()
  startUpdates(services.updates.checkForUpdate)
  void services.feeds.refreshFeeds.execute()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
